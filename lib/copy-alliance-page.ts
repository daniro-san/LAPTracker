// The public alliance page, /alliances/[unionId] (issue 822), `copy.alliancePage` in lib/copy.ts: its head's
// facts, the growth card (shared with the player page, issue 824) and the member list. Public: translated like
// the rest of the public pages (lib/i18n).
export const alliancePageCopy = {
  /** The head's line on the site's current event when it is a KvK that read this alliance (issue 904): the
   * alliance's kills gained, Start to End (D173). `{gain}`: the signed figure, `+1.2M`. */
  thisKvk: "This KvK: kills gained {gain}",
  /** The same while the KvK has no End yet: Start to the newest reading. */
  thisKvkSoFar: "This KvK so far: kills gained {gain}",
  /** The same when the gain is not known (no comparable reading, or the figures are paused): never 0. */
  thisKvkNotKnown: "This KvK: kills gained not known",
  /** The head's link to this alliance's page for the newest event that read it. `{event}`: the event's label. */
  inEvent: "In {event}",
  /** Under the alliance page's head, behind the `request-desk-link` flag (issue 1244): opens the request form
   * with this alliance picked. The Desk is explained in the link, for a reader who never heard of it. */
  requestDesk:
    "Leading this alliance? Request an Officers’ Desk, a free private page for its leadership",
  /** The event's alliance page head's link to the alliance's own page. */
  alliancePage: "Alliance page",
  /** A head fact: the game server's number (`325`). */
  server: "Server",
  /** A head fact: the alliance's place by might on the server's ranks board (`#2`). */
  serverRank: "Server rank",
  /** The growth card's heading. */
  growth: "Growth",
  /** The range links' group label. */
  range: "Range",
  /** A range link: `7d`, `30d`, `90d`. */
  days: "{n}d",
  /** Under a growth chart: `+258.8M over 7 days`, the change from the range's first reading to its last. */
  over: "{change} over {n} days",
  overOne: "{change} over 1 day",
  /** The same when nothing changed. */
  same: "No change over {n} days",
  sameOne: "No change over 1 day",
  /** The change line when the chart's newest reading is an event's, newer than the line's last daily update:
   * `+300K over 6 days, up to the last daily update`. */
  toDaily: "{line}, up to the last daily update",
  /** The tabs' group label. */
  sections: "Alliance sections",
  /** The member list's tab: `Members (97)`. */
  membersTab: "Members ({n})",
  historyTab: "History",
  /** The joins and leaves tab with the net change of the last 7 days (issue 904). `{n}`: how many more
   * left than joined, `Joins & leaves (2 net out)`; or joined than left. */
  movesTabOut: "Joins & leaves ({n} net out)",
  movesTabIn: "Joins & leaves ({n} net in)",
  /** As many joined as left, or nobody moved. */
  movesTabEven: "Joins & leaves",
  /** Its counts' headings. */
  week: "Last 7 days",
  month: "Last 30 days",
  /** A count: `+4` above it. */
  net: "net",
  /** The filters' group label, and the filters. */
  filters: "Show",
  all: "All",
  joinedFilter: "Joined",
  leftFilter: "Left",
  /** One person's line: `[TAG]` is the alliance they came from or went to. */
  joinedFrom: "Joined · from {tag}",
  leftTo: "Left · to {tag}",
  /** The other side is an alliance we do not read every day: never "no alliance now". */
  joinedUntracked: "Joined · was not in a tracked alliance",
  leftUntracked: "Left · not in a tracked alliance",
  /** Under the counts: how the other alliance is found. */
  movesNote: "From the daily updates: each day's members compared with the day before by player.",
  /** No change in the window, and fewer than two daily updates to compare. */
  movesNone: "No one joined or left in the last 30 days.",
  movesFirst: "Joins and leaves show from the second daily update.",
  /** Above the member list: the read the three per-member figures come from. */
  read: "As read on {date}: quest points since Monday, and that day's Alliance Help coins and tech donated.",
  /** A member's chips, beside their number. */
  active: "Quest points",
  coins: "Help coins",
  tech: "Tech donated",
} as const;
