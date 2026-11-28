// When an open page of a running event asks for new readings and refreshes itself (issue 931). Plain logic
// with no React, so its timing is tested with a fake clock; LiveRefresh wires it to the page. One timer and
// one refresh on its way at a time, whatever asked for it.

/** How often a visible tab asks for the newest reading. With REFRESH_SPREAD_MS, a stored reading shows within
 * about a minute. */
export const POLL_MS = 45_000;
/** A refresh waits a random part of this, so the tabs that wait for one reading do not all ask at once. */
export const REFRESH_SPREAD_MS = 10_000;
/** The longest wait between polls after failures. */
export const POLL_MAX_MS = 5 * 60_000;

/** The wait after `failures` polls in a row with no answer: POLL_MS, doubled for each, up to POLL_MAX_MS. */
export const pollWait = (failures: number) => Math.min(POLL_MS * 2 ** failures, POLL_MAX_MS);

export interface LivePollOptions {
  /** The newest reading's key when the page was rendered; null when its figures came from different
   * readings, so the first answer refreshes it. */
  reading: string | null;
  /** In how long the page's words change though nothing is stored; null: they do not. */
  refreshInMs: number | null;
  /** In how long to start asking (between two event windows nothing can be stored); 0: now. */
  pollInMs: number;
  /** The newest reading's key; null when no answer came. */
  newest: () => Promise<string | null>;
  refresh: () => void;
  hidden: () => boolean;
  random?: () => number;
}

/** Starts the page's polling. `shown`: the tab is visible again. `stop`: the page goes or renders again. */
export function startLivePoll({
  reading,
  refreshInMs,
  pollInMs,
  newest,
  refresh,
  hidden,
  random = Math.random,
}: LivePollOptions) {
  const started = Date.now();
  const refreshAt = refreshInMs === null ? Infinity : started + refreshInMs;
  let pollAt = started + pollInMs + POLL_MS;
  let failures = 0;
  let stopped = false;
  let asking = false;
  let worded = false;
  let refreshedAt = -Infinity;
  let owed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: ReturnType<typeof setTimeout> | undefined;

  /** One refresh after a random wait; another asked for in the meantime is the same one. */
  const refreshSoon = () => {
    if (stopped || pending !== undefined) return;
    pollAt = Math.max(pollAt, Date.now() + POLL_MS);
    pending = setTimeout(() => {
      pending = undefined;
      if (stopped) return;
      // Hidden meanwhile: the refresh is still owed when the tab is shown again (`shown`).
      if (hidden()) {
        owed = true;
        return;
      }
      refreshedAt = Date.now();
      refresh();
    }, random() * REFRESH_SPREAD_MS);
  };
  const arm = () => {
    clearTimeout(timer);
    if (stopped || hidden()) return;
    const at = Math.min(pollAt, worded ? Infinity : refreshAt);
    timer = setTimeout(() => void run(), Math.max(0, at - Date.now()));
  };
  const ask = async () => {
    if (asking) return;
    asking = true;
    const askedAt = Date.now();
    const key = await newest();
    asking = false;
    if (stopped) return;
    failures = key === null ? failures + 1 : 0;
    pollAt = Date.now() + pollWait(failures);
    // A refresh since the question already shows what the answer names.
    if (key !== null && key !== reading && refreshedAt < askedAt) refreshSoon();
  };
  const run = async () => {
    if (Date.now() >= refreshAt && !worded) {
      // The refreshed page starts again with its own times; this one does not ask twice.
      worded = true;
      refreshSoon();
    } else if (Date.now() >= pollAt) await ask();
    arm();
  };
  arm();

  return {
    /** Back on a visible tab: one refresh when its words are old, else one poll, unless it waits for the next
     * window or for the end of a failure's wait. */
    shown() {
      if (hidden()) {
        clearTimeout(timer);
        return;
      }
      if (owed) {
        owed = false;
        refreshSoon();
      } else if (Date.now() < refreshAt && failures === 0 && Date.now() >= started + pollInMs)
        pollAt = Math.min(pollAt, Date.now());
      arm();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(pending);
    },
  };
}
