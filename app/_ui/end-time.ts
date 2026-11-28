// When an event's End was read, as its pages say it (PR 945 review). An End run early from /admin and then run
// again keeps the rows it does not read again but moves the run's own times, so the time comes from the rows.
import { earliest, earlyReadAt } from "@/lib/compute";

interface EndRow {
  isFresh: boolean;
  failed: boolean;
  sourceUpdatedAt: Date | null;
}
interface Phase {
  phase: "before" | "after";
  startedAt: Date;
  finishedAt: Date | null;
}

/** The End's run with the time its figures were read: the rows' earliest when the End was run early, else
 * the run's own. */
export function endOf<P extends Pick<Phase, "startedAt" | "finishedAt">>(
  end: P,
  rows: readonly EndRow[],
  afterAt: Date,
): P {
  const usable = rows.filter((r) => r.isFresh && !r.failed);
  const readAt = earlyReadAt(afterAt, earliest(usable.map((r) => r.sourceUpdatedAt)));
  return readAt ? { ...end, startedAt: readAt, finishedAt: readAt } : end;
}

/** `endOf` the event page's End; undefined without one. */
export function endShown<P extends Phase & { alliances: readonly EndRow[] }>(detail: {
  afterAt: Date;
  snapshots: readonly P[];
}): P | undefined {
  const end = detail.snapshots.find((s) => s.phase === "after");
  return end && endOf(end, end.alliances, detail.afterAt);
}
