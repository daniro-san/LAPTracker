// Issue 978: one fingerprint per error in the page document, on the event as before_send sends it.
import { describe, expect, it } from "vitest";

import { exceptionFingerprint } from "./fingerprint";
import { sanitiseEvent } from "./sanitise";

const HOST = "https://laptracker-inky.vercel.app";

type Entry = Record<string, unknown>;

/** Safari's unhandled error in the page's `global code`, as posthog-js builds it; `change` edits it. */
function raw(page: string, change: (entry: Entry, frame: Entry) => void = () => {}) {
  const frame: Entry = {
    platform: "web:javascript",
    filename: page,
    function: "global code",
    in_app: true,
    lineno: 1,
    colno: 16,
  };
  const entry: Entry = {
    type: "TypeError",
    value: "undefined is not an object (evaluating 'window.webkit.messageHandlers')",
    mechanism: { handled: false, synthetic: false, type: "generic" },
    stacktrace: { type: "raw", frames: [frame] },
  };
  change(entry, frame);
  return {
    event: "$exception",
    properties: { $current_url: page, $pathname: new URL(page).pathname, $exception_list: [entry] },
  };
}

const sentFingerprint = (event: ReturnType<typeof raw>) =>
  exceptionFingerprint(sanitiseEvent(event, event.properties.$pathname));

describe("exception fingerprint (issue 978)", () => {
  it("gives the same page-document error one fingerprint on every page", () => {
    const pages = ["/", "/players?q=Ana#top", "/w/ogs/members?m=12345", "/events/67"];
    const prints = pages.map((path) => sentFingerprint(raw(`${HOST}${path}`)));
    expect(prints[0]).toBeDefined();
    expect(new Set(prints).size).toBe(1);
  });

  it("gives two different page-document errors two fingerprints", () => {
    const base = sentFingerprint(raw(`${HOST}/`));
    const message = sentFingerprint(raw(`${HOST}/`, (entry) => (entry.value = "a is not defined")));
    const fn = sentFingerprint(raw(`${HOST}/`, (_, frame) => (frame.function = "eval code")));
    expect(new Set([base, message, fn]).size).toBe(3);
  });

  it("gives two page-document errors of one type with unlisted messages two fingerprints, by their place (issue 979)", () => {
    const unlisted = (value: string, colno: number) =>
      sentFingerprint(
        raw(`${HOST}/`, (entry, frame) => {
          entry.value = value;
          frame.colno = colno;
        }),
      );
    const first = unlisted("Bramble went wrong", 16);
    // The same error with another name in its message stays one issue; one elsewhere is a new one.
    expect(unlisted("Oakheart went wrong", 16)).toBe(first);
    expect(unlisted("something else failed", 210)).not.toBe(first);
    expect(first).not.toMatch(/bramble|went|wrong/i);
  });

  it.each<[string, (entry: Entry, frame: Entry) => void]>([
    ["a frame in a script file", (_, f) => (f.filename = `${HOST}/_next/static/chunks/a1.js`)],
    [
      "one frame of two in a script file",
      (entry, f) =>
        (entry.stacktrace = {
          frames: [f, { ...f, filename: `${HOST}/_next/static/chunks/a1.js` }],
        }),
    ],
    ["another page's URL", (_, f) => (f.filename = `${HOST}/events/67`)],
    ["a handled error", (entry) => (entry.mechanism = { handled: true })],
    ["no stack", (entry) => delete entry.stacktrace],
  ])("leaves %s to PostHog's grouping", (_, change) => {
    expect(sentFingerprint(raw(`${HOST}/players`, change))).toBeUndefined();
  });

  it("puts no path, workspace, name or private value in the fingerprint", () => {
    const page = `${HOST}/w/bramble-hold/members?q=Bramble&x=512`;
    const print = sentFingerprint(
      raw(page, (entry) => {
        entry.value =
          `undefined is not an object (evaluating 'byName.Bramble.last_online_at') ` +
          `at ${HOST}/w/bramble-hold/members x: 512 /w/bramble-hold`;
      }),
    );
    expect(print).toBeDefined();
    expect(print).not.toMatch(/bramble|members|last_online|512|\/w\/|laptracker/i);
  });
});
