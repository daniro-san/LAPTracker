// The open KvK map's own requests, with no React: the check of the stored readings, and one member's
// timeline. Neither reloads Insights. A check asks for the list of readings (no member), which has each
// one's state, the row it came from included. Any difference loads the whole map again, whichever reading is
// open: an older one's kills bands and members use the later readings too. So the pickers, the map and the
// timeline never come from different data: if the map does not load, the old list stays with it. When the
// open reading is gone there is no map. An answer that was replaced by a newer question is dropped.
import type { PlaceItem, TimelineRow } from "@/lib/private/kvk-map-words";
import type { TrailPoint } from "@/lib/private/kvk-mud";

import type { CardModel, ListModel, MissingModel, OpenModel } from "./kvk-map-card-data";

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

/** Exactly the same KvK state and readings, in the same order: the map was made from all of them. */
const sameStates = (a: ListModel, b: ListModel) =>
  a.states.length === b.states.length && a.states.every((state, i) => state === b.states[i]);

/** The card after one check; null when the check failed. */
export async function checked(model: OpenModel, ask: AskPart): Promise<OpenModel | null> {
  const list = await ask("list");
  if (!list) return null;
  if (list === "gone") return goneOf(model);
  if (!list.found) return missingOf(model, list);
  if (model.kind === "map" && sameStates(model.list, list)) return { ...model, list };
  const card = await ask("card");
  return card === "gone" ? goneOf(model) : card;
}

/** The line under the plot: the map's data changed, and why the other alliances are not drawn any more: the
 * open reading is no longer the newest, or a reason that is not known here. */
export type Notice = "changed" | "notNewest" | "othersGone";

const isNewest = ({ list: { readings } }: CardModel) =>
  readings.chosen === readings.options.length - 1;

/** What the page says after a check gave the open reading's map other data; null when it is not the same
 * reading. A check with nothing new keeps what was said (`said`). That the other alliances are gone stays
 * until they are drawn again; its reason, only while it is true. */
export function noticeOf(before: OpenModel, after: OpenModel, said: Notice | null): Notice | null {
  if (before.kind !== "map" || after.kind !== "map") return null;
  if (before.scene.reading !== after.scene.reading) return null;
  if (before.scene === after.scene) return said;
  if (after.scene.clusters.length > 0) return "changed";
  if (before.scene.clusters.length > 0)
    return isNewest(before) && !isNewest(after) ? "notNewest" : "othersGone";
  return said === "notNewest" && isNewest(after) ? "othersGone" : (said ?? "changed");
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

/** A timeline's rows, the member's last known places, and their trail through the readings (issue 1044). */
export interface TimelineData {
  rows: TimelineRow[];
  places: PlaceItem[];
  trail: TrailPoint[];
}

/** A timeline; "changed" when the stored readings are not the card's any more, null when it failed. */
export type TimelineAnswer = TimelineData | "changed" | null;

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
    return res.ok ? ((await res.json()) as TimelineData) : null;
  };
  void ask()
    .catch(() => null)
    .then((answer) => {
      if (!stop.signal.aborted) done(answer);
    });
  return () => stop.abort();
}
