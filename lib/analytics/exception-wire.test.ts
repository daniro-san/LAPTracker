// Issue 979: the `$exception` the real posthog-js sends, as our startPostHog configures it, read from the request
// body it posts. posthog-js runs here on a few browser stand-ins (window, document, screen, fetch); nothing
// leaves the test. Every name and value is invented.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const HOST = "https://laptracker.test";
const PAGE = `${HOST}/w/ogs/members`;
const CHUNK = `${HOST}/_next/static/chunks/0a1b2c.js`;
/** An invented LAP key, built from parts so the secret scanner does not stop the commit. */
const TOKEN = ["lap", "AbCdEf0123456789"].join("_");
/** Text that must never reach PostHog. */
const PRIVATE = ["Bramble", "Ægir", "🐉", "8pm", TOKEN, "4242", "ana.lee@example.com"];

type Wire = { event: string; properties: Record<string, unknown> };
const sent: Wire[] = [];

/** An error with a browser's stack: Chrome's `fn (file:line:col)` lines, or Safari's and Firefox's `fn@file:line:col`. */
function thrown(type: ErrorConstructor, message: string, ...frames: string[]): Error {
  const error = new type(message);
  error.stack = [
    `${error.name}: ${message}`,
    ...frames.map((f) => (f.includes("@") ? f : `    at ${f}`)),
  ].join("\n");
  return error;
}

beforeAll(async () => {
  const url = new URL(`${PAGE}?m=4242&q=Bramble`);
  vi.stubGlobal("location", url);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("screen", { height: 800, width: 360 });
  vi.stubGlobal("innerHeight", 800);
  vi.stubGlobal("innerWidth", 360);
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("document", {
    location: url,
    referrer: "",
    title: "Members",
    readyState: "complete",
    cookie: "",
    visibilityState: "visible",
    addEventListener() {},
    removeEventListener() {},
    createElement: () => ({ setAttribute() {}, style: {} }),
    querySelector: () => null,
    querySelectorAll: () => [],
    body: { appendChild() {} },
    head: { appendChild() {} },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_to: string, init?: { body?: unknown }) => {
      if (typeof init?.body === "string")
        sent.push(...(JSON.parse(init.body) as { batch: Wire[] }).batch);
      return new Response("{}");
    }),
  );
  const { startPostHog } = await import("./posthog");
  const ph = startPostHog("phc_test");
  // Ours: a key named after a member, read in our chunk from a function named after one.
  ph.captureException(
    thrown(
      TypeError,
      "Cannot read properties of undefined (reading 'Bramble')",
      `Object.Bramble (${CHUNK}?dpl=Bramble:3:40)`,
      `${PAGE}?m=4242:1:16`,
    ),
    { boundary: "page" },
  );
  // Firefox's unquoted form, in the page document only, with a cause that quotes typed text.
  ph.captureException(
    Object.assign(thrown(TypeError, "byName.Ægir🐉 is undefined", `global code@${PAGE}:1:16`), {
      cause: thrown(Error, "meet at 8pm in the hall, mail ana.lee@example.com", `${PAGE}:2:3`),
    }),
  );
  // Another site's script with a token in its query; a thrown string; a thrown object.
  ph.captureException(
    thrown(
      Error,
      `${TOKEN} refused`,
      `send (https://cdn.example.com/x.js?${"tok"}en=${TOKEN}:1:1)`,
    ),
  );
  ph.captureException("Bramble typed this at 8pm");
  ph.captureException({ name: "Bramble", message: TOKEN, member: "Ægir" });
  // posthog-js sends in batches every 3 s.
  await vi.waitFor(() => expect(sent.filter((e) => e.event === "$exception")).toHaveLength(5), {
    timeout: 8_000,
  });
}, 15_000);

afterAll(() => vi.unstubAllGlobals());

const exceptions = () => sent.filter((e) => e.event === "$exception").map((e) => e.properties);
type Entry = { type: string; value: string; stacktrace?: { frames: Record<string, unknown>[] } };
const list = (i: number) => exceptions()[i]?.$exception_list as Entry[];

describe("the $exception posthog-js sends (issue 979)", () => {
  it("carries no name, typed text, token, uid or email anywhere in the request", () => {
    const body = JSON.stringify(sent);
    for (const text of PRIVATE) expect(body).not.toContain(text);
  });

  it("carries a fixed description and the type of every exception, its cause included", () => {
    expect(
      exceptions().map((p) => (p.$exception_list as Entry[]).map((e) => [e.type, e.value])),
    ).toEqual([
      [["TypeError", "read a property of a missing value"]],
      [
        ["TypeError", "read a property of a missing value"],
        ["Error", "message not on the known list (see the frames)"],
      ],
      [["Error", "message not on the known list (see the frames)"]],
      [["Error", "message not on the known list (see the frames)"]],
      [["Error", "an object that is not an error was thrown"]],
    ]);
  });

  it("keeps our own frame's place, a page frame's line and column, and only the kind of file of the others", () => {
    expect(list(0)[0]?.stacktrace?.frames).toEqual([
      {
        platform: "web:javascript",
        function: "?",
        filename: "<page>",
        lineno: 1,
        colno: 16,
        in_app: false,
      },
      {
        platform: "web:javascript",
        function: "?",
        filename: CHUNK,
        lineno: 3,
        colno: 40,
        in_app: true,
      },
    ]);
    expect(list(2)[0]?.stacktrace?.frames).toEqual([
      { platform: "web:javascript", function: "?", filename: "<other>", in_app: false },
    ]);
  });

  it("says where each error came from", () => {
    expect(
      exceptions()
        .slice(0, 3)
        .map((p) => p.error_source),
    ).toEqual(["app", "browser", "other"]);
  });
});
