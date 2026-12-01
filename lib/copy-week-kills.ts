// "Where the week's kills came from" on the public player and alliance pages (issue 919): the public strings of
// `en.weekKills`, written in every language (D48). Split out of lib/copy.ts for its size. Neutral words (D75):
// a part claims no cause, and kills include kills made while defending (D173 point 9).
export const weekKillsCopy = {
  title: "Where the week's kills came from",
  /** {day} is the KvK's date. */
  lead: "Kills gained in the week of the KvK on {day}, in four parts, each between two stored readings. Kills include kills made while defending.",
  rest: "Rest of week",
  restSpan: "Last Saturday's daily read to Friday's",
  reset: "Reset night",
  resetSpan: "Friday's daily read to the KvK's Start",
  kvk: "KvK",
  kvkSpan: "The KvK's Start to its End",
  after: "After KvK",
  afterSpan: "The KvK's End to Saturday's daily read",
  /** A part without a usable reading, or with a value D173 cannot use, at one of its edges: never 0. */
  notKnown: "Not known: no usable value at one of its edges",
  /** {gain} is the signed sum of the four parts. */
  total: "The four parts add up to {gain}",
  noTotal: "Not added up: one part is not known",
};
