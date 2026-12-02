// The lines that give an alliance's or a member's kills gain its context (issues 920 and 924): the public
// strings of `en.killsContext`, written in every language (D48). Split out of lib/copy.ts for its size.
// Neutral words (D75): a might change beside kills claims no cause.
export const killsContextCopy = {
  /** Under a member's kills gain: their might change over the same readings, `Might −5.2M`. */
  might: "Might {change}",
  /** Under a KvK's kills gain: the part from the KvK's own time to the same End, `+95K from 12:00, when the
   * KvK opened`. {gain} is the signed figure. */
  kvkFrom: "{gain} from {time}, when the KvK opened",
  /** The same line when the alliance has no reading at the KvK's own time: the figure above is the only one. */
  kvkNoReading: "No reading at {time}, when the KvK opened: total only",
  /** On a ledger row, after how many members gained kills (issue 900): the link to that alliance's members by
   * kills gained. An arrow follows it in the markup. */
  perMember: "Per-member kills",
  /** Above an alliance's kills gain when its Start was read after the event began (issue 960,
   * lib/late-start.ts): {start} the event's time, {time} the Start's tracker time with the zone word, {minutes}
   * the whole minutes between them. Kills in that gap are in the Start, so no figure counts them. */
  lateStart:
    "The event began at {start}; its Start data is from {time}, {minutes} min later. Kills from before then are not counted.",
  /** The same for a later window's Start (issue 1123): {n} the window, {start} when its fight began. */
  lateStartWindow:
    "Window {n} began at {start}; its Start data is from {time}, {minutes} min later. Kills from before then are not counted.",
};
