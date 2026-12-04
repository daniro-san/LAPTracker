// One PostHog issue per error in the page document itself, not one per page (issue 978, D115). PostHog groups
// an exception with no in-app resolved frame by its first frame, and a frame of an inline or `global code`
// script has the page's own URL as its file, so the same error on every page opened a new issue and alert.
// A `$exception_fingerprint` set on the event is used before any grouping rule or generated fingerprint
// (PostHog docs, error-tracking/fingerprints).
//
// It is set only for an unhandled error whose every frame's file is the page (`$current_url`; both without
// query string and hash, as `sanitiseEvent` leaves them). It is built from each exception's type, its message
// as `sanitiseEvent` scrubbed it (digits are `#`, quoted text `'…'`) with any URL or path also removed, and
// each frame's line, column and function. Never the page's URL or path. Every other error keeps PostHog's
// grouping.
import type { Captured } from "./sanitise";

/** A URL, or a path starting with `/`, inside a message: the page's path never reaches the fingerprint. */
const URL_OR_PATH = /[a-z][a-z\d+.-]*:\/\/[^\s"'<>]*|(?<![\w).])\/[\w.-][^\s"'<>]*/gi;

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

/** An unhandled exception whose frames, at least one, all have the page document as their file. */
const inPage = (entry: Entry, page: string) =>
  entry.mechanism?.handled === false &&
  Boolean(entry.stacktrace?.frames?.length) &&
  (entry.stacktrace?.frames ?? []).every((frame) => frame.filename === page);

const part = (entry: Entry) =>
  [
    String(entry.type),
    String(entry.value ?? "").replace(URL_OR_PATH, "<url>"),
    ...(entry.stacktrace?.frames ?? []).map(
      (f) => `${String(f.lineno)}:${String(f.colno)}:${String(f.function)}`,
    ),
  ].join("|");

/** The fingerprint of an error in the page document, or undefined for every other event. */
export function exceptionFingerprint(event: Captured): string | undefined {
  const list = event.properties.$exception_list;
  const page = event.properties.$current_url;
  if (event.event !== "$exception" || !Array.isArray(list) || !list.length) return undefined;
  if (typeof page !== "string" || !(list as Entry[]).every((entry) => inPage(entry, page))) {
    return undefined;
  }
  return `page-document|${(list as Entry[]).map(part).join("||")}`;
}
