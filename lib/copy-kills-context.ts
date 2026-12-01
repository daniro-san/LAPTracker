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
};
