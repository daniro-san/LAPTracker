// The live event section's words (issue 307, D69) and the views across events (issue 284, D86), spread into `copy.ledger` by lib/copy.ts.
// Public: translated like the rest of `ledger` (lib/i18n), split out for lib/copy.ts's length.
export const liveCopy = {
  /** The live event section (issue 307): the strip while the event runs, then the section's words. */
  live: "Live",
  liveReadings: "{n} readings so far",
  liveStandings: "Standings so far",
  liveStandingsDone: "At the last reading",
  liveDuring: "During the event",
  liveStandingsHelp:
    "Change since Start, most kills gained first. Kills its members gained, not what members who joined brought in",
  livePulse: "Server pulse",
  livePulseHelp: "Kills gained by the members of {n} alliances in each {min} minutes",
  /** `{span}`: two reading intervals, in minutes (30 at the 15-minute cadence). */
  liveBusiest: "Busiest {span} minutes so far: {from}–{to} · {share} of the kills",
  liveBusiestDone: "Busiest {span} minutes: {from}–{to} · {share} of the kills",
  /** In an event with several windows: the alliances whose kills change is unknown or lacks a reading, so
   * they are in no bar, busiest span or total here. `{list}`: their names, or how many they are. */
  noTotal: "Alliances with missing or unknown figures, not counted here: {list}",
  liveNoUpdate: "No update from the game",
  liveNoReading: "No reading",
  liveInterval: "Interval",
  liveKillsGained: "Kills gained",
  liveNoReadings: "No readings yet",
  /** `{kills}`: the top three alliances with their gains, or the total until the busiest span is named. */
  liveKillsSoFar: "Kills so far: {kills}",
  /** Over every figure of an event with no End (issue 931), joined with " · ": `{time}` ends with the time
   * zone; `{from}` is the Start with its time or a reading's time. */
  soFar: "So far, as of {time}",
  soFarFrom: "since {from}",
  soFarNext: "next reading {time}",
  /** In place of `soFarNext` once the reading is more than 3 minutes late. */
  soFarDue: "reading due {time}",
  /** In place of `soFarNext` when the End should be there and is not: its run failed or never came. */
  endNotRead: "the End has not been read",
  /** After `endNotRead`, once the open page no longer asks by itself. */
  endReload: "reload the page to check again",
  /** Alliances whose figures are from an older reading: `OGs 13:00, NSE 12:45`. */
  soFarOlder: "Older readings: {list}",
  soFarMissing: "No reading since Start: {list}",
  /** Over a ranking or a total, before its first name, when alliances of the event are missing from it.
   * `{list}`: their tags. No reason is given: a reading can stop early for any alliance. */
  coverage:
    "Covers {n} of the event's {total} alliances, so this is not a full ranking. No usable reading: {list}",
  /** The same place, when the event's list of alliances cannot be used. */
  coverageUnknown:
    "The number of alliances in this event is not known, so this ranking may be incomplete.",
  /** A link in Kills by time, under `coverage`; `{from}` and `{to}` are readings. */
  coverageLatest: "Use {from} → {to}, the latest range with every alliance",
  /** On one alliance's or player's view, when its figures are from an older reading. */
  soFarNotIn: "Not in the {time} reading.",
  /** Over the page while it cannot ask for new readings; it goes away by itself. */
  liveStale: "No connection. This page may be out of date.",
  /** Where a change stands beside two figures it is not the plain difference of (an event with several
   * windows). */
  /** Over the ledger. */
  soFarRanks: "Ranks stay the Start's until the End.",
  /** The links to the results near the top of an event's pages (issue 939): their title on a KvK and on any
   * other event, and the same while it has no End; then the labels (War turnout and Server pulse keep their
   * sections' names, as does the KvK matchup's). */
  resultsKvk: "KvK results",
  resultsEvent: "Event results",
  resultsKvkSoFar: "KvK so far",
  resultsEventSoFar: "Event so far",
  resultsKills: "Kills by time",
  resultsChanges: "Biggest changes",
  resultsCarried: "Kill share",
  /** The link to Fighting in the mud (issue 977): a neutral name for an activity, never a judgement (D75). */
  resultsMud: "Mud fights",
  liveLast: "Last {min} min: {last} (peak {peak})",
  liveDone: "Change since Start at the {time} reading. The table above uses the End at {end}.",
  /** The server fight clock (issue 284, D86): events side by side on their samples, one row each. `{min}` is the cadence. */
  fightClock: "Server fight clock",
  fightClockLead:
    "The tracked alliances' kills in each {min} minutes, event by event, from the Start to the last update. Each event's columns are drawn against its own busiest {min} minutes, whose kills are written at the top.",
  /** One sentence per event: its busiest `{span}`, the kills in it and their share of the event's kills since Start. `{to}` ends with the time zone. */
  fightClockHeadline: "Most fighting: {from}–{to} · {kills} kills, {share} of the event's total.",
  /** The link from an event's "During the event" section. */
  fightClockLink: "Compare with other events on the server fight clock",
  /** The legend chip of the darker columns. */
  fightClockBusiestKey: "Busiest {span} minutes",
  fightClockNoBusiest: "Too few readings to name the busiest {span} minutes",
  /** A disabled row: an event with no readings, and why. `{date}` is the first event that has them. */
  fightClockOffSince:
    "No {min}-minute readings for this event (they start with the event of {date})",
  fightClockOffNext: "No {min}-minute readings for this event (they start with the next event)",
  fightClockOffMissed: "No usable {min}-minute readings were stored for this event.",
  fightClockOffWaiting: "The {min}-minute readings come in while this event runs",
  /** No event has readings yet. */
  fightClockNone:
    "Each event's {min}-minute readings will be drawn here, starting with the next event.",
  /** The compare page's server pulse (D57, D86): the section's help, and why it is off. */
  comparePulseHelp:
    "Kills gained in each {min} minutes, lined up on the server clock. Both events are drawn on one scale: the top line is the most kills either gained in {min} minutes. The busiest {span} minutes are the darker columns.",
  comparePulseOffA:
    "Event A ({when}) has no {min}-minute readings, so the two events' pulses cannot be compared",
  comparePulseOffB:
    "Event B ({when}) has no {min}-minute readings, so the two events' pulses cannot be compared",
  comparePulseOffBoth:
    "Neither event has {min}-minute readings, so their pulses cannot be compared",
};
