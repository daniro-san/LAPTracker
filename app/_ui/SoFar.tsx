// The words over every figure of an event with no End (issue 931): "So far, as of 13:15 server time · since
// Start (10:31) · next reading 13:30", then which alliances' figures are from an older reading, with its
// time, and which have none since the Start. One place, so every view says it the same way.
import type { Dictionary } from "@/lib/copy";
import { soFarOf } from "@/lib/live";
import type { EventProgress } from "@/lib/queries";
import { fill } from "@/lib/words";

import type { Clock } from "./format";
import { SoFarLine } from "./SoFarLine";

/** The line as text. `at`: the reading the view's figures are from (none yet: "No readings yet"); `from`:
 * the baseline, the Start by default. */
export function soFarText(
  progress: EventProgress,
  { at, from }: { at: Date | null; from?: string },
  clock: Clock,
  copy: Dictionary,
): string {
  const l = copy.ledger;
  const since = from ?? `${copy.status.start} (${clock.hhmm(progress.startAt)})`;
  const { next, overdue } = progress;
  return [
    ...(at
      ? [fill(l.soFar, { time: clock.time(at) }), fill(l.soFarFrom, { from: since })]
      : [l.liveNoReadings]),
    ...(overdue
      ? [fill(l.soFarDue, { time: clock.hhmm(overdue) })]
      : next
        ? [fill(l.soFarNext, { time: clock.hhmm(next.at) })]
        : []),
  ].join(" · ");
}

/** For a view of one alliance: its figures are older than the newest reading, which it is not in. */
export const notInNewest = (
  progress: EventProgress,
  at: Date | null,
  clock: Clock,
  copy: Dictionary,
): string | null => {
  const newest = soFarOf(progress.standings).at;
  return newest && (!at || at < newest)
    ? fill(copy.ledger.soFarNotIn, { time: clock.hhmm(newest) })
    : null;
};

/** Over figures of every alliance: the line, then the older and the missing alliances by tag. `note`: a
 * line of the view's own. */
export function SoFarAll({
  progress,
  tags,
  note = null,
  clock,
  copy,
}: {
  progress: EventProgress;
  tags: ReadonlyMap<number, string>;
  note?: string | null;
  clock: Clock;
  copy: Dictionary;
}) {
  const l = copy.ledger;
  const { at, older, missing } = soFarOf(progress.standings);
  const tagOf = (id: number) => tags.get(id) ?? String(id);
  const olderList = older.map((s) => `${tagOf(s.unionId)}\u00a0${clock.hhmm(s.at)}`).join(", ");
  return (
    <SoFarLine
      text={soFarText(progress, { at }, clock, copy)}
      notes={[
        older.length > 0 ? fill(l.soFarOlder, { list: olderList }) : null,
        missing.length > 0 ? fill(l.soFarMissing, { list: missing.map(tagOf).join(", ") }) : null,
        note,
      ]}
    />
  );
}
