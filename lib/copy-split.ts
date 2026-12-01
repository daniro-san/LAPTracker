// The tappable `*` beside a Might or Kills change that members who joined or left moved, and the short split
// it opens (D69 amendment, 2026-11-21; beside D173's kills gain, the split of Total kills' change). Public: lib/copy.ts puts it under `split`, translated like the rest
// (lib/i18n). The figures follow each label. Split out for lib/copy.ts's length.
export const splitCopy = {
  /** The mark's name for a screen reader, followed by the figure and the alliance. */
  open: "Includes member changes: show the split",
  total: "Total",
  /** {n}: how many members joined during the event. */
  joined: "Came in with {n} who joined",
  /** {n}: how many members left during the event. */
  left: "Went with {n} who left",
  without: "Without them",
  /** D173: beside a kills gain, the `*` explains Total kills' change. Its last line, the sum of the others. */
  killsTotal: "Change in Total kills",
  killsGained: "Gained by members in both readings",
  /** Members in both readings whose gain is unknown (a missing, falling or repeated value). */
  killsOther: "Members whose gain is unknown",
};
