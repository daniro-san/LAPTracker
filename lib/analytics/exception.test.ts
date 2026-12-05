// What an error says on its way to PostHog (D115, 2026-12-05 amendment, issue 979). Every name and value here
// is invented.
import { describe, expect, it } from "vitest";

import {
  cleanFrames,
  describeMessage,
  safeType,
  sourceOf,
  UNLISTED,
  type IsOwn,
  type RawFrame,
} from "./exception";

/** An invented LAP key. */
const TOKEN = ["lap", "AbCdEf0123456789"].join("_");

/** Names and values that look like code, keywords, browser objects, Unicode, tokens, URLs and typed text. */
const PRIVATE = [
  "Bramble",
  "handleClick",
  "constructor",
  "__proto__",
  "window",
  "document.cookie",
  "webkit.messageHandlers",
  "map",
  "Ægir_Łucja",
  "名前ドラゴン",
  "مرحبا‏كريم",
  "🐉Dragon🔥",
  `O'Brien "Q" \`x\``,
  TOKEN,
  // An invented token in a JWT's shape, built from parts so the secret scanner does not stop the commit.
  ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiI0MjQyIn0", "c2lnbmF0dXJl"].join("."),
  "ana.lee@example.com",
  "https://example.com/w/bramble-hold/members?q=Bramble&m=4242#top",
  "https://discord.com/api/webhooks/1234/AbCdEf",
  "x=512 y=384 last_online_at=2026-11-20T10:00:00Z",
  "meet at 8pm in the hall",
];

/** Each engine's message forms (Chrome, Firefox, Safari), Node's, React's and posthog-js's, around a name. */
const FORMS = [
  (n: string) => `Cannot read properties of undefined (reading '${n}')`,
  (n: string) => `Cannot set properties of null (setting '${n}')`,
  (n: string) => `undefined is not an object (evaluating 'byName.${n}')`,
  (n: string) => `can't access property "${n}", byName.x is undefined`,
  (n: string) => `byName.${n} is undefined`,
  (n: string) => `${n} is not a function`,
  (n: string) => `${n} is not a function. (In '${n}()', '${n}' is undefined)`,
  (n: string) => `${n} is not defined`,
  (n: string) => `Can't find variable: ${n}`,
  (n: string) => `${n} is not iterable`,
  (n: string) => `Unexpected token '${n}', "${n}" is not valid JSON`,
  (n: string) => `${n} is not a valid URL.`,
  (n: string) => `Loading chunk ${n} failed.`,
  (n: string) => `Minified React error #418; visit https://react.dev/errors/418?args[]=${n}`,
  (n: string) => `Non-Error promise rejection captured with value: ${n}`,
  (n: string) => `Primitive value captured as exception: ${n}`,
  (n: string) => `'${n}' captured as exception with message: '${n}'`,
  (n: string) => `Object captured as exception with keys: ${n}, x`,
  (n: string) => `connect ECONNREFUSED ${n}`,
  (n: string) => `Failed query: insert into notices values ($1)\nparams: ${n}`,
  (n: string) => `Database query failed: select ${n.toLowerCase()} (no code)`,
  (n: string) => n,
  (n: string) => `${n}: ${n}`,
];

describe("an exception's message (issue 979)", () => {
  it("becomes the same fixed description whatever name it quotes, so nothing of the name, nor a hash of it, is sent", () => {
    for (const form of FORMS) {
      const sent = new Set(PRIVATE.map((name) => describeMessage("TypeError", form(name))));
      // One description per form: the output does not depend on the name at all.
      expect(sent.size, form("NAME")).toBe(1);
      const [description = ""] = sent;
      for (const name of PRIVATE)
        for (const part of name.split(/[\s.=_"'`]+/).filter((p) => p.length > 3))
          expect(description.toLowerCase()).not.toContain(part.toLowerCase());
    }
  });

  it("says what failed for each browser's wording of it", () => {
    const missing = "read a property of a missing value";
    expect(
      [
        "Cannot read properties of undefined (reading 'x')",
        "undefined is not an object (evaluating 'a.b')",
        `can't access property "x", a is undefined`,
        "a.b is null",
      ].map((m) => describeMessage("TypeError", m)),
    ).toEqual([missing, missing, missing, missing]);
    expect(describeMessage("ReferenceError", "Can't find variable: a")).toBe(
      describeMessage("ReferenceError", "a is not defined"),
    );
    expect(describeMessage("TypeError", "Load failed")).toBe("network request failed");
    expect(
      describeMessage("DOMException", "QuotaExceededError: The quota has been exceeded."),
    ).toBe("DOMException QuotaExceededError");
    expect(describeMessage("Error", "Script error.")).toMatch(/^script error from another origin/);
    expect(describeMessage("Error", "connect ECONNRESET 10.0.0.1:5432")).toBe(
      "socket error ECONNRESET",
    );
    expect(describeMessage("Error", "")).toBe("no message");
    expect(describeMessage("Error", "Bramble broke the hall")).toBe(UNLISTED);
  });

  it("reads a very long message in bounded time", () => {
    const started = performance.now();
    for (const text of ["a.".repeat(50_000), `${"x ".repeat(50_000)}is undefined`])
      expect(describeMessage("TypeError", text)).toBeTypeOf("string");
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

describe("an exception's type (issue 979)", () => {
  it("stays when it is a built-in name or a class name in an error's shape, else becomes Error", () => {
    expect(["TypeError", "DOMException", "ChunkLoadError", "ZodError"].map(safeType)).toEqual([
      "TypeError",
      "DOMException",
      "ChunkLoadError",
      "ZodError",
    ]);
    expect(["Bramble", "🐉Error", "Bramble the Error", "", 42, undefined].map(safeType)).toEqual([
      "Error",
      "Error",
      "Error",
      "Error",
      "Error",
      "Error",
    ]);
  });
});

const HOST = "https://laptracker.test";
const PAGE = `${HOST}/w/bramble-hold/members`;
const own: IsOwn = (_f, file) => file.startsWith(`${HOST}/_next/static/`);
const frame = (filename: string, fn = "Object.Bramble"): RawFrame => ({
  platform: "web:javascript",
  filename,
  function: fn,
  lineno: 4,
  colno: 2,
  in_app: true,
});

describe("an exception's frames (issue 979)", () => {
  it("keep their place only in our own bundle or the page document, and only an engine-written function name", () => {
    const frames = cleanFrames(
      [
        { ...frame(`${HOST}/_next/static/chunks/a.js?dpl=Bramble`), chunk_id: "c-1" },
        frame(`${PAGE}?q=Bramble`, "global code"),
        frame("chrome-extension://abcdefgh/Bramble.js"),
        frame("webkit-masked-url://hidden/"),
        frame(`https://cdn.example.com/Bramble.js?${"tok"}en=${TOKEN}`),
        frame("[native code]", "Array.map"),
      ],
      PAGE,
      own,
    );
    expect(frames).toEqual([
      {
        platform: "web:javascript",
        function: "?",
        filename: `${HOST}/_next/static/chunks/a.js`,
        lineno: 4,
        colno: 2,
        chunk_id: "c-1",
        in_app: true,
      },
      {
        platform: "web:javascript",
        function: "global code",
        filename: "<page>",
        lineno: 4,
        colno: 2,
        in_app: false,
      },
      { platform: "web:javascript", function: "?", filename: "<extension>", in_app: false },
      { platform: "web:javascript", function: "?", filename: "<extension>", in_app: false },
      { platform: "web:javascript", function: "?", filename: "<other>", in_app: false },
      { platform: "web:javascript", function: "?", filename: "<native>", in_app: false },
    ]);
  });

  it("say where the error came from: our code, an extension, the browser, another script or no frame", () => {
    const source = (...files: string[]) =>
      sourceOf(
        cleanFrames(
          files.map((f) => frame(f)),
          PAGE,
          own,
        ),
      );
    expect([
      source(PAGE, `${HOST}/_next/static/chunks/a.js`, "chrome-extension://x/a.js"),
      source(PAGE, "moz-extension://x/a.js"),
      source(PAGE, "[native code]"),
      source(PAGE, "https://cdn.example.com/a.js"),
      source(),
    ]).toEqual(["app", "extension", "browser", "other", "none"]);
  });
});
