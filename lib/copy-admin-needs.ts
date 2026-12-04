// /admin's "Needs you" (issue 585, F11), re-exported as `copy.admin.needs`: what waits on the owner, first on
// /admin. English only (D48).
export const needsAdminCopy = {
  title: "Needs you",
  none: "Nothing needs you now.",
  /** Read out before each row's state (PageIndex). */
  attention: "Needs you",
  tick: "Scheduler",
  late: "Late: last tick {at}",
  noTick: "No tick recorded yet",
  daily: "Daily read",
  retry: "Did not finish: Retry",
  windows: "Event windows",
  /** An event that lacks a window's Start or End (D160); `window` is "1" or "1, 2". */
  windowsMissing: "{event}: window {window} has no usable Start or End",
  /** The pages' sentence (copy.status.windowsPartial); `window` is one window. */
  windowsPartial:
    "{event}: A reading in window {window} is incomplete or was interrupted. Some figures can be blank or leave out part of the event.",
  /** The next KvK is within 24 h and the Start would read no opponent: none saved (issue 930), or its server
   * with no saved tags (issue 991). */
  kvk: "KvK opponent",
  kvkNone: "No opponent saved for {day}: the Start won't read one",
  kvkNoTags: "Server {server} has no saved tags for {day}: the Start won't read it",
  requests: "Access requests",
  waiting: "{n} waiting",
  errors: "App errors",
  errors24h: "{n} in the last 24 h",
  cleanup: "Daily clean-up",
  cleanupFailed: {
    workspaces: "A workspace deletion failed on {day}",
    players: "The 90-day clean-up failed on {day}",
    errors: "The 30-day error clean-up failed on {day}",
    feedback: "The 180-day feedback clean-up failed on {day}",
  },
  workspaces: "Workspaces",
  setup: "{n} to set up",
  key: "{n} with a key to fix",
  deletions: "Workspace deletions",
  asked: "{n} asked",
  quota: "API calls",
  low: "Low: {n} left this morning",
  todos: "Your to-dos",
  open: "{n} open",
};
