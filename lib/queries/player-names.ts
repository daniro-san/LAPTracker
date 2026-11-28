// Every player's names, newest and earlier, for Discord's `/kills` and `/player` (issue 922, D169): one read
// that is matched in memory, so a key press reads nothing and what a person types never reaches the database.
// The players a player page exists for (`chainEvent`, as players.ts). Served member fields: uid and name,
// with the alliance's tag.
import { and, asc, desc, eq, sql } from "drizzle-orm";

import type { Db } from "../db";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { chainEvent, phaseSnapshot } from "./visibility";

/** The most players kept, the most recently seen: the list stays under the data cache's 2 MB. */
export const NAMES_LIMIT = 10_000;

export interface PlayerName {
  uid: number;
  /** The newest name, with the alliance's tag, in the Start or End below. */
  name: string;
  tag: string | null;
  /** The newest event with that name, and whether its End has it. */
  at: Date;
  end: boolean;
  /** The other names the player has had, newest first. */
  earlier: string[];
}

export interface PlayerNames {
  players: PlayerName[];
  /** False when players were left out (NAMES_LIMIT): a name may then be someone else's too. */
  complete: boolean;
}

/**
 * What the list is made from: the public events a player page counts and their Starts and Ends. It changes
 * when one of them is read, hidden or shown, and not with a sample, so it is the list's cache key.
 */
export async function playerNamesKey(db: Db): Promise<string> {
  const row = sql`concat_ws(':', ${events.id}, ${events.eventAtUtc}, ${snapshots.id}, ${snapshots.status}, ${snapshots.startedAt}, ${snapshots.finishedAt})`;
  const [found] = await db
    .select({
      key: sql<string>`md5(coalesce(string_agg(${row}, ',' order by ${snapshots.id}), ''))`,
    })
    .from(snapshots)
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(and(chainEvent, phaseSnapshot));
  return found?.key ?? "";
}

/** Each player once, the most recently seen first, under their name in their newest Start or End. */
export async function playerNames(db: Db, limit = NAMES_LIMIT): Promise<PlayerNames> {
  const rows = await db
    .selectDistinctOn([memberSnapshots.uid, memberSnapshots.name], {
      uid: memberSnapshots.uid,
      name: memberSnapshots.name,
      tag: allianceSnapshots.tag,
      at: events.eventAtUtc,
      end: sql<boolean>`${snapshots.phase} = 'after'`,
    })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(and(chainEvent, phaseSnapshot))
    // "after" sorts before "before": the End's row wins over the Start's.
    .orderBy(
      asc(memberSnapshots.uid),
      asc(memberSnapshots.name),
      desc(events.eventAtUtc),
      asc(snapshots.phase),
      desc(allianceSnapshots.id),
    );
  rows.sort(
    (a, b) => b.at.getTime() - a.at.getTime() || Number(b.end) - Number(a.end) || a.uid - b.uid,
  );
  const players = new Map<number, PlayerName>();
  for (const row of rows) {
    const known = players.get(row.uid);
    if (known) known.earlier.push(row.name);
    else players.set(row.uid, { ...row, earlier: [] });
  }
  return { players: [...players.values()].slice(0, limit), complete: players.size <= limit };
}
