// One PostHog issue per error in the page document itself, not one per page (issue 978, D115). PostHog groups
// an exception with no in-app resolved frame by its first frame, and a frame of an inline or `global code`
// script has the page's own URL as its file, so the same error on every page opened a new issue and alert.
// A `$exception_fingerprint` set on the event is used before any grouping rule or generated fingerprint
// (PostHog docs, error-tracking/fingerprints).
//
// It is set only for an unhandled error whose every frame is in the page document: after `sanitiseEvent`, such
// a frame's file is PAGE_FILE (issue 979). It is built from each exception's type, its fixed description and
// each frame's line, column and engine-written function name: only what the event already carries, and no
// message text. The line and column keep two errors apart whose messages are both on no list.
// Every other error keeps PostHog's grouping.
import { PAGE_FILE } from "./exception";
import type { Captured } from "./sanitise";

interface Frame {
  filename?: unknown;
  function?: unknown;
  lineno?: unknown;
  colno?: unknown;
}

interface Entry {
  type?: unknown;
  value?: unknown;
  mechanism?: { handled?: unknown };
  stacktrace?: { frames?: Frame[] };
}

/** An unhandled exception whose frames, at least one, are all in the page document. */
const inPage = (entry: Entry) =>
  entry.mechanism?.handled === false &&
  Boolean(entry.stacktrace?.frames?.length) &&
  (entry.stacktrace?.frames ?? []).every((frame) => frame.filename === PAGE_FILE);

const part = (entry: Entry) =>
  [
    String(entry.type),
    String(entry.value ?? ""),
    ...(entry.stacktrace?.frames ?? []).map(
      (f) => `${String(f.lineno)}:${String(f.colno)}:${String(f.function)}`,
    ),
  ].join("|");

/** The fingerprint of an error in the page document, or undefined for every other event. */
export function exceptionFingerprint(event: Captured): string | undefined {
  const list = event.properties.$exception_list;
  if (event.event !== "$exception" || !Array.isArray(list) || !list.length) return undefined;
  if (!(list as Entry[]).every(inPage)) return undefined;
  return `page-document|${(list as Entry[]).map(part).join("||")}`;
}
