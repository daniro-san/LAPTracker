// One PostHog issue for one browser error that is not ours (issue 978, D115). PostHog groups an exception
// with no in-app frame by its first frame, and this error's only frame is the page's own URL, so every page
// opened a new issue and a new alert. A `$exception_fingerprint` set on the event is used before any
// grouping rule or generated fingerprint (PostHog docs, error-tracking/fingerprints).
//
// It is set only when every condition holds, on the event as `sanitiseEvent` leaves it (query strings cut,
// message scrubbed): one unhandled `TypeError`, its scrubbed message exactly the form below, one frame at
// line 1, column 16 whose file is the page itself (`$current_url`, not a script), named `global code` or
// with no name (the SDK writes `?`). The fingerprint is a fixed string: no path, name or value.
import type { Captured } from "./sanitise";

export const INJECTED_PAGE_ERROR = "browser-script-typeerror-page-1-16";

/** Safari's message after `scrubMessage`: the evaluated path is not a built-in one, so it is `'…'`. */
const MESSAGE = "undefined is not an object (evaluating '…')";
/** `global code` from Safari's stack line, or the SDK's `?` for an older line with no name. */
const FUNCTIONS = new Set(["global code", "?"]);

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

/** The event's one exception and its one frame, or undefined when it has more or fewer. */
function onlyFrame(event: Captured): { entry: Entry; frame: Frame } | undefined {
  const list = event.properties.$exception_list;
  if (event.event !== "$exception" || !Array.isArray(list) || list.length !== 1) return undefined;
  const entry = list[0] as Entry;
  const frames = entry.stacktrace?.frames;
  return frames?.length === 1 ? { entry, frame: frames[0] as Frame } : undefined;
}

/** The fingerprint for the error above, or undefined for every other event. */
export function exceptionFingerprint(event: Captured): string | undefined {
  const only = onlyFrame(event);
  if (!only) return undefined;
  const { entry, frame } = only;
  const page = event.properties.$current_url;
  const matches =
    entry.type === "TypeError" &&
    entry.value === MESSAGE &&
    entry.mechanism?.handled === false &&
    frame.lineno === 1 &&
    frame.colno === 16 &&
    FUNCTIONS.has(frame.function as string) &&
    typeof page === "string" &&
    frame.filename === page;
  return matches ? INJECTED_PAGE_ERROR : undefined;
}
