// The open KvK map's own requests, with no React: the check of the stored readings, and one member's
// timeline. Neither reloads Insights. A check asks for the list of readings (no member), which has each
// one's state, the row it came from included. It replaces only the list when nothing changed or, with an
// older reading open, when later readings were only added after the ones the map has. Anything else (a
// reading that changed or went, one stored in between, the KvK's end) loads the whole map again, so the
// pickers and the map never come from different data. When the open reading is gone there is no map. An
// answer that was replaced by a newer question is dropped.
import type { TimelineRow } from "@/lib/private/kvk-map-words";

import type { ListModel, MissingModel, OpenModel } from "./kvk-map-card-data";

/** The shortest wait before a check. */
const MIN_WAIT_MS = 15_000;
/** The wait after a check that failed; it doubles with each failure after it, up to the longest. */
const RETRY_MS = 60_000;
const MAX_RETRY_MS = 15 * 60_000;
/** The wait while the KvK has no reading to show. */
const GONE_MS = 5 * 60_000;

/** The wait before the next check after `failed` failures in a row; the usual one counts only with none. */
export const waitFor = (waitMs: number, failed: number) =>
  failed === 0
    ? Math.max(MIN_WAIT_MS, waitMs)
    : Math.min(MAX_RETRY_MS, RETRY_MS * 2 ** (failed - 1));

/** Asks the card's route for one part: "gone" when there is nothing to show, null when it did not answer. */
export type AskPart = {
  (part: "list"): Promise<ListModel | "gone" | null>;
  (part: "card"): Promise<OpenModel | "gone" | null>;
};

/** The card with its pickers and no map. */
const missingOf = ({ event, url, labels }: OpenModel, list: ListModel): MissingModel => ({
  kind: "missing",
  event,
  url,
  labels,
  list,
});

/** The same once the KvK has no reading left to show. */
const goneOf = (model: OpenModel): MissingModel => {
  const readings = { options: [], chosen: -1 };
  const waitMs = model.list.waitMs && GONE_MS;
  return missingOf(model, { ...model.list, readings, latest: null, found: false, waitMs });
};

/** The card after one check; null when the check failed. */
export async function checked(model: OpenModel, ask: AskPart): Promise<OpenModel | null> {
  const list = await ask("list");
  if (!list) return null;
  if (list === "gone") return goneOf(model);
  if (!list.found) return missingOf(model, list);
  const had = model.list.states;
  const kept = model.kind === "map" && had.every((state, i) => state === list.states[i]);
  if (kept && (!list.follows || had.length === list.states.length)) return { ...model, list };
  const card = await ask("card");
  return card === "gone" ? goneOf(model) : card;
}

/** Waits, then runs once; a hidden tab waits until it is seen. Returns the cleanup, which also stops the
 * run. */
export function whenDue(waitMs: number, run: (signal: AbortSignal) => void): () => void {
  const stop = new AbortController();
  const deadline = Date.now() + waitMs;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const start = () => {
    document.removeEventListener("visibilitychange", arm);
    run(stop.signal);
  };
  const arm = () => {
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(start, Math.max(0, deadline - Date.now()));
  };
  arm();
  document.addEventListener("visibilitychange", arm);
  return () => {
    clearTimeout(timer);
    stop.abort();
    document.removeEventListener("visibilitychange", arm);
  };
}

/** What a timeline is asked about: the route, the KvK and the version of the readings the card has. */
export interface TimelineOf {
  url: string;
  event: number;
  version: string;
}

/** A timeline's rows; "changed" when the stored readings are not the card's any more, null when it failed. */
export type TimelineAnswer = TimelineRow[] | "changed" | null;

/**
 * Asks for one member's timeline and hands over its answer. The returned function drops the question: its
 * answer, even a late one, is never handed over.
 */
export function askTimeline(
  { url, event, version }: TimelineOf,
  uid: number,
  done: (answer: TimelineAnswer) => void,
  send: typeof fetch = fetch,
): () => void {
  const stop = new AbortController();
  const ask = async () => {
    const res = await send(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event, uid, version }),
      signal: stop.signal,
    });
    if (res.status === 409) return "changed";
    return res.ok ? ((await res.json()) as { rows: TimelineRow[] }).rows : null;
  };
  void ask()
    .catch(() => null)
    .then((answer) => {
      if (!stop.signal.aborted) done(answer);
    });
  return () => stop.abort();
}
