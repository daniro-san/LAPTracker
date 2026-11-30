// The words over every figure of an event with no End (issue 931): "So far, as of 13:15 server time · since
// Start (10:31) · next reading 13:30", then which alliances' figures are from an older reading, with its
// time, and which have none since the Start. One place, so every view says it the same way.
import type { Dictionary } from "@/lib/copy";
import { soFarOf } from "@/lib/live";
import type { EventProgress } from "@/lib/queries";
import type { Coverage } from "@/lib/queries/coverage";
import { fill } from "@/lib/words";

import { CoverageNote, coverageText } from "./CoverageNote";
import type { Clock } from "./format";
import { SoFarLine } from "./SoFarLine";

/** The time of a reading that is due: more than 3 minutes late, or its time has passed. */
const dueOf = ({ next, overdue, asOf }: EventProgress) =>
  overdue ?? (next && next.at <= asOf ? next.at : null);

/** What the event waits for, in the same words on every page: "next reading 13:30", "reading due 16:15"
 * once that time has passed, "Updating now" while the End is read, "the End has not been read" when it is
 * missing (and to reload, once the page asks no more); null when no reading is promised. */
export function waitText(progress: EventProgress, clock: Clock, copy: Dictionary): string | null {
  const l = copy.ledger;
  if (progress.endRun === "running") return copy.status.running;
  if (progress.endMissing) return progress.poll ? l.endNotRead : `${l.endNotRead} · ${l.endReload}`;
  const due = dueOf(progress);
  if (due) return fill(l.soFarDue, { time: clock.hhmm(due) });
  return progress.next ? fill(l.soFarNext, { time: clock.hhmm(progress.next.at) }) : null;
}

/** The time of the next reading while it is still ahead. */
export const nextAhead = (progress: EventProgress): Date | null =>
  progress.endRun || dueOf(progress) ? null : (progress.next?.at ?? null);

/** The line as text. `at`: the reading the view's figures are from (none yet: "No readings yet"); `from`:
 * the baseline, the Start by default; null names none (the live strip). */
export function soFarText(
  progress: EventProgress,
  { at, from }: { at: Date | null; from?: string | null },
  clock: Clock,
  copy: Dictionary,
): string {
  const l = copy.ledger;
  const since =
    from === undefined ? `${copy.status.start} (${clock.hhmm(progress.startAt)})` : from;
  return [
    at ? fill(l.soFar, { time: clock.time(at) }) : l.liveNoReadings,
    at && since !== null ? fill(l.soFarFrom, { from: since }) : null,
    waitText(progress, clock, copy),
  ]
    .filter((part) => part !== null)
    .join(" · ");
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

/** Over figures of every alliance: the line, then which of the event's
 * alliances they lack and the older ones, by tag. `note`: a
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
  // The coverage names these and the ones with no row, unless the event's list cannot be used.
  const unread = progress.coverage?.expected == null ? missing : [];
  const tagOf = (id: number) => tags.get(id) ?? String(id);
  const olderList = older.map((s) => `${tagOf(s.unionId)}\u00a0${clock.hhmm(s.at)}`).join(", ");
  return (
    <SoFarLine
      text={soFarText(progress, { at }, clock, copy)}
      notes={[
        coverageText(progress.coverage, tags, copy),
        older.length > 0 ? fill(l.soFarOlder, { list: olderList }) : null,
        unread.length > 0 ? fill(l.soFarMissing, { list: unread.map(tagOf).join(", ") }) : null,
        note,
      ]}
    />
  );
}

/** Over each ranking of the event page, before its first name: what its figures are from, and the alliances
 * they lack. `soFar`: null once there is an End, whose figures `coverage` is about. */
export function Basis({
  soFar,
  coverage,
  tags,
  note = null,
  clock,
  copy,
}: {
  soFar: { progress: EventProgress } | null;
  coverage: Coverage | null;
  tags: ReadonlyMap<number, string>;
  note?: string | null;
  clock: Clock;
  copy: Dictionary;
}) {
  return soFar ? (
    <SoFarAll progress={soFar.progress} {...{ tags, note, clock, copy }} />
  ) : (
    <CoverageNote {...{ coverage, tags, copy }} />
  );
}
