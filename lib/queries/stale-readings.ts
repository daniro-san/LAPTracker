// Why a reading of Kills by time is not usable (issue 922): `rangeReads` says only whether it is. These are the
// readings that did reach the alliance (or, without one, any alliance) but got data older than 20 minutes. A
// reading that is neither usable nor here was not read. Serves snapshot ids only.
import { and, eq, isNull } from "drizzle-orm";

import type { Db } from "../db";
import { allianceSnapshots, events, snapshots } from "../schema";
import { publicEvent } from "./visibility";

export async function staleReadings(db: Db, eventId: number, unionId?: number): Promise<number[]> {
  const rows = await db
    .selectDistinct({ id: snapshots.id })
    .from(allianceSnapshots)
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(
      and(
        publicEvent,
        eq(events.id, eventId),
        eq(allianceSnapshots.isFresh, false),
        isNull(allianceSnapshots.error),
        unionId === undefined ? undefined : eq(allianceSnapshots.unionId, unionId),
      ),
    );
  return rows.map((r) => r.id);
}
