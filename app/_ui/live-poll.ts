// When an open page of a running event asks for new readings and refreshes itself (issue 931). Plain logic
// with no React, so its timing is tested with a fake clock; LiveRefresh wires it to the page.
// INVARIANT live.answer-before-refresh: a refresh starts only in the step that got an answer. When Next cannot
// reach the server for a refresh it loads the whole page instead, which Chromium shows as its error page. So
// the random wait is before the question, never between the answer and the refresh. A connection that drops
// after the answer can still do it (Next has no stable option against that).

import { POLL_EVERY_MS } from "@/lib/live";

/** How often a visible tab asks for the newest reading, unless the page says less often. With
 * REFRESH_SPREAD_MS, a stored reading shows within about a minute. */
export const POLL_MS = POLL_EVERY_MS;
/** A timed question waits a random part of this, so the tabs that wait for one reading do not all ask, and
 * then refresh, at once. */
export const REFRESH_SPREAD_MS = 10_000;
/** The longest wait between polls after failures. */
export const POLL_MAX_MS = 5 * 60_000;

/** The wait after `failures` polls in a row with no answer: `everyMs`, doubled for each, up to POLL_MAX_MS. */
export const pollWait = (failures: number, everyMs = POLL_MS) =>
  Math.min(everyMs * 2 ** failures, POLL_MAX_MS);

/** While no answer comes, how often to look at what the browser says of the connection. It sends nothing. */
export const CONNECTED_CHECK_MS = 2_000;

export interface LivePollOptions {
  /** The newest reading's key when the page was rendered; null when its figures came from different
   * readings, so the first answer refreshes it. */
  reading: string | null;
  /** In how long the page's words change though nothing is stored; null: they do not. */
  refreshInMs: number | null;
  /** In how long to start asking (between two event windows nothing can be stored); 0: now. */
  pollInMs: number;
  /** How often to ask. */
  everyMs?: number;
  /** In how long to stop, whatever the answers; only a tab shown again or a connection that is back asks
   * after it. Null: never. */
  stopInMs?: number | null;
  /** The newest reading's key; null when no answer came. */
  newest: () => Promise<string | null>;
  refresh: () => void;
  hidden: () => boolean;
  /** Whether the browser has a connection. When it is back, one question; only an answer shows more. */
  connected: () => boolean;
  /** The answers stopped (true: the page may be out of date), or came back. */
  stale?: (stale: boolean) => void;
  random?: () => number;
}

/** Starts the page's polling. `shown`: the tab is visible again. `stop`:
 * the page goes or renders again. */
export function startLivePoll({
  reading,
  refreshInMs,
  pollInMs,
  everyMs = POLL_MS,
  stopInMs = null,
  newest,
  refresh,
  hidden,
  connected,
  stale = () => undefined,
  random = Math.random,
}: LivePollOptions) {
  const started = Date.now();
  const spread = () => random() * REFRESH_SPREAD_MS;
  const polling = started + pollInMs;
  // The refresh due at that time gets one retry's wait.
  const lastAt = stopInMs === null ? Infinity : started + stopInMs + POLL_MAX_MS;
  let wordsAt = refreshInMs === null ? Infinity : started + refreshInMs;
  let askAt = Math.min(polling + everyMs, wordsAt) + spread();
  let failures = 0;
  let stopped = false;
  let asking = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watch: ReturnType<typeof setInterval> | undefined;
  /** Watches the connection while no answer comes. */
  const watchConnection = () => {
    clearInterval(watch);
    if (failures === 0) return;
    let was = connected();
    watch = setInterval(() => {
      const now = connected();
      if (now && !was) askNow();
      was = now;
    }, CONNECTED_CHECK_MS);
  };

  const arm = () => {
    clearTimeout(timer);
    if (stopped || asking || hidden() || askAt > lastAt) return;
    timer = setTimeout(() => void ask(), Math.max(0, askAt - Date.now()));
  };
  const ask = async () => {
    asking = true;
    const key = await newest();
    asking = false;
    if (stopped) return;
    const now = Date.now();
    if ((key === null) !== failures > 0) stale(key === null);
    failures = key === null ? failures + 1 : 0;
    watchConnection();
    const due = key !== null && (key !== reading || now >= wordsAt);
    // Hidden meanwhile: what is due stays due, and the question `shown` asks finds it again.
    if (due && !hidden()) {
      wordsAt = Infinity;
      refresh();
    }
    // The refreshed page starts again with its own times; this one goes on in case no new page comes.
    const next = Math.max(now, polling) + pollWait(failures, everyMs);
    askAt = (key !== null && now < wordsAt ? Math.min(next, wordsAt) : next) + spread();
    arm();
  };
  const askNow = () => {
    clearTimeout(timer);
    if (!stopped && !asking && !hidden()) void ask();
  };
  arm();

  return {
    /** Back on a visible tab: one question at once, unless it waits for the next window or for the end of a
     * failure's wait. */
    shown() {
      const now = Date.now();
      if (failures === 0 && (now >= polling || now >= wordsAt)) askNow();
      else arm();
    },
    stop() {
      stopped = true;
      clearInterval(watch);
      clearTimeout(timer);
    },
  };
}
