// The open KvK map's own requests, with no React: the check for a new stored reading, and one member's
// timeline. Neither reloads Insights. A check asks for the list of readings (no member); only when it
// changed and the newest reading is followed does it ask for the map. With another reading open, only the
// list is replaced. An answer that was replaced by a newer question is dropped.
import type { TimelineRow } from "@/lib/private/kvk-map-words";

import type { CardModel, ListModel } from "./kvk-map-card-data";

/** The shortest wait before a check, and before another one after a check that failed. */
const MIN_WAIT_MS = 15_000;
const RETRY_MS = 60_000;

export const waitFor = (waitMs: number, failed: boolean) =>
  Math.max(failed ? RETRY_MS : MIN_WAIT_MS, waitMs);

/** Asks the card's route for one part; null when it did not answer with it. */
export type AskPart = {
  (part: "list"): Promise<ListModel | null>;
  (part: "card"): Promise<CardModel | null>;
};

/** The card after one check; null when the check failed. */
export async function checked(model: CardModel, ask: AskPart): Promise<CardModel | null> {
  const list = await ask("list");
  if (!list) return null;
  const same = list.signature === model.list.signature;
  return same || !list.follows ? { ...model, list } : ask("card");
}

/** Waits, then runs; a hidden tab waits until it is seen. Returns the cleanup, which also stops the run. */
export function whenDue(waitMs: number, run: (signal: AbortSignal) => void): () => void {
  const stop = new AbortController();
  const deadline = Date.now() + waitMs;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    if (!document.hidden)
      timer = setTimeout(() => run(stop.signal), Math.max(0, deadline - Date.now()));
  };
  arm();
  document.addEventListener("visibilitychange", arm);
  return () => {
    clearTimeout(timer);
    stop.abort();
    document.removeEventListener("visibilitychange", arm);
  };
}

/**
 * Asks for one member's timeline and hands over its rows (null when it failed). The returned function drops
 * the question: its answer, even a late one, is never handed over.
 */
export function askTimeline(
  { url, event, uid }: { url: string; event: number; uid: number },
  done: (rows: TimelineRow[] | null) => void,
  send: typeof fetch = fetch,
): () => void {
  const stop = new AbortController();
  const ask = async () => {
    const res = await send(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event, uid }),
      signal: stop.signal,
    });
    return res.ok ? ((await res.json()) as { rows: TimelineRow[] }).rows : null;
  };
  void ask()
    .catch(() => null)
    .then((rows) => {
      if (!stop.signal.aborted) done(rows);
    });
  return () => stop.abort();
}
