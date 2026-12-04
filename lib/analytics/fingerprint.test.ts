// Issue 978: one fingerprint for one browser error that is not ours, on the event as before_send sends it.
import { describe, expect, it } from "vitest";

import { exceptionFingerprint, INJECTED_PAGE_ERROR } from "./fingerprint";
import { sanitiseEvent } from "./sanitise";

const HOST = "https://laptracker-inky.vercel.app";

type Entry = Record<string, unknown>;

/** Safari's unhandled error at line 1, column 16 of the page, as posthog-js builds it; `change` edits it. */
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
  it("gives the same error one fingerprint on every page", () => {
    const pages = [
      `${HOST}/`,
      `${HOST}/players?q=Ana#top`,
      `${HOST}/w/ogs/members?m=12345`,
      `${HOST}/events/67`,
    ];
    expect(pages.map((page) => sentFingerprint(raw(page)))).toEqual(
      pages.map(() => INJECTED_PAGE_ERROR),
    );
    // The older form, with no function name in the stack line.
    expect(sentFingerprint(raw(`${HOST}/`, (_, frame) => (frame.function = "?")))).toBe(
      INJECTED_PAGE_ERROR,
    );
  });

  it("puts no path, name or private value in the fingerprint", () => {
    const event = raw(`${HOST}/w/bramble-hold/members?q=Bramble&x=512`, (entry) => {
      entry.value = "undefined is not an object (evaluating 'byName.Bramble.last_online_at')";
    });
    const sent = sanitiseEvent(event, event.properties.$pathname);
    expect(exceptionFingerprint(sent)).toBe(INJECTED_PAGE_ERROR);
    expect(INJECTED_PAGE_ERROR).not.toMatch(/bramble|members|last_online|512|\/w\//i);
  });

  it.each<[string, (entry: Entry, frame: Entry) => void]>([
    ["another type", (entry) => (entry.type = "ReferenceError")],
    ["another message", (entry) => (entry.value = "null is not an object (evaluating 'a.b')")],
    ["a handled error", (entry) => (entry.mechanism = { handled: true })],
    ["another line", (_, frame) => (frame.lineno = 2)],
    ["another column", (_, frame) => (frame.colno = 17)],
    ["a function of ours", (_, frame) => (frame.function = "renderMap")],
    ["a script file", (_, frame) => (frame.filename = `${HOST}/_next/static/chunks/a1.js`)],
    ["another page's URL", (_, frame) => (frame.filename = `${HOST}/events/67`)],
    ["two frames", (entry, frame) => (entry.stacktrace = { frames: [frame, { ...frame }] })],
    ["no stack", (entry) => delete entry.stacktrace],
    ["an empty stack", (entry) => (entry.stacktrace = { frames: [] })],
  ])("never matches %s", (_, change) => {
    expect(sentFingerprint(raw(`${HOST}/players`, change))).toBeUndefined();
  });

  it("never matches two errors in one event, or a non-exception", () => {
    const two = raw(`${HOST}/`);
    two.properties.$exception_list.push({ ...two.properties.$exception_list[0] });
    expect(sentFingerprint(two)).toBeUndefined();
    expect(sentFingerprint({ ...raw(`${HOST}/`), event: "$pageview" })).toBeUndefined();
  });
});
