// Each alliance's Start tracker time in an event's later windows (issue 1123): window 2's Before and on (D160),
// for lib/late-start.ts's line. Window 1's is the event's Start, which the pages already read. Fields: the
// window, the alliance and `source_updated_at` only.
import { and, eq, gt } from "drizzle-orm";

import type { Db } from "../db";
import { allianceSnapshots, snapshots } from "../schema";
import { finishedRun } from "./visibility";

export interface LaterStart {
  window: number;
  unionId: number;
  at: Date | null;
}

/** Empty for a one-window event. */
export const laterWindowStarts = (db: Db, eventId: number): Promise<LaterStart[]> =>
  db
    .select({
      window: snapshots.windowN,
      unionId: allianceSnapshots.unionId,
      at: allianceSnapshots.sourceUpdatedAt,
    })
    .from(allianceSnapshots)
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .where(
      and(
        eq(snapshots.eventId, eventId),
        eq(snapshots.phase, "before"),
        gt(snapshots.windowN, 1),
        finishedRun,
      ),
    );
