// Every player's newest name, for the completion of Discord's `/player` (issue 922, D169): one read that is
// matched in memory, so a key press reads nothing and what a person types never reaches the database. The
// players a player page exists for (`chainEvent`, as players.ts). Served member fields: uid and name, with
// the alliance's tag.
import { and, asc, desc, eq } from "drizzle-orm";

import type { Db } from "../db";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { chainEvent, phaseSnapshot } from "./visibility";

/** The most players kept, the most recently seen: the list stays well under the data cache's 2 MB. */
export const NAMES_LIMIT = 10_000;

export interface PlayerName {
  uid: number;
  name: string;
  tag: string | null;
}

/** Each player once, by their newest Start or End reading, the most recently seen first. */
export async function playerNames(db: Db): Promise<PlayerName[]> {
  const newest = db
    .selectDistinctOn([memberSnapshots.uid], {
      uid: memberSnapshots.uid,
      name: memberSnapshots.name,
      tag: allianceSnapshots.tag,
      at: events.eventAtUtc,
    })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(and(chainEvent, phaseSnapshot))
    // "after" sorts before "before": the End's name wins over the Start's.
    .orderBy(
      asc(memberSnapshots.uid),
      desc(events.eventAtUtc),
      asc(snapshots.phase),
      desc(allianceSnapshots.id),
    )
    .as("newest");
  return db
    .select({ uid: newest.uid, name: newest.name, tag: newest.tag })
    .from(newest)
    .orderBy(desc(newest.at), asc(newest.uid))
    .limit(NAMES_LIMIT);
}
