// Players who recently left an alliance we read and are not seen in any alliance we read since (issue 1033), for
// the desk's Recruit page. Each leave is the joins-and-leaves diff of the public alliance pages (`movesIn`, issue
// 823) over every usable daily roster of the last LEFT_DAYS server days: a leave whose day places the player in
// no other read alliance, and whose uid no later usable roster lists. "Not seen" proves only that: they may be
// in an alliance we don't read. Fields read: each roster's day, union id, tag, tracker time, uids, member names
// and might. No raw_json, no blocked key.
import { sql } from "drizzle-orm";

import { addDays } from "../calendar-time";
import type { Db } from "../db";
import { dailyRosters } from "../schema";
import { movesIn, usableBetween, type MoveRow } from "./alliance-moves";
import { numbers } from "./history-readings";

/** The list reaches back this many server days. */
export const LEFT_DAYS = 14;

export interface LeftPlayer {
  uid: number;
  name: string;
  /** The alliance they left. */
  left: { unionId: number; tag: string | null };
  /** The server day of the roster that no longer lists them. */
  day: string;
  /** Tracker times: the last roster of that alliance that listed them, and the next one, which did not. */
  lastListedAt: Date | null;
  notListedAt: Date | null;
  /** Their might in the last roster that listed them; null when not known (never 0 in its place). */
  might: number | null;
}

export interface RecentlyLeft {
  players: LeftPlayer[];
  /** The newest tracker time of the rosters checked; null with none. */
  checkedTo: Date | null;
}

type Row = MoveRow & { power: (number | null)[] };

/** The leaves of `rows` whose player no other roster lists on that day or later, newest first, then by name. */
export function leftUnseen(rows: readonly Row[]): LeftPlayer[] {
  const lastDay = new Map<number, string>();
  for (const r of rows)
    for (const uid of r.uids) if ((lastDay.get(uid) ?? "") < r.day) lastDay.set(uid, r.day);
  const alliances = [...new Set(rows.map((r) => r.unionId))];
  const players = alliances.flatMap((unionId) =>
    movesIn(rows, unionId).flatMap(({ move, was, now }) => {
      const seenSince = (lastDay.get(move.uid) ?? "") >= move.day;
      if (move.kind !== "left" || move.other !== null || seenSince) return [];
      return [
        {
          uid: move.uid,
          name: move.name,
          left: { unionId, tag: was.tag },
          day: move.day,
          lastListedAt: was.at,
          notListedAt: now.at,
          might: was.power[was.uids.indexOf(move.uid)] ?? null,
        },
      ];
    }),
  );
  const time = (p: LeftPlayer) => p.notListedAt?.getTime() ?? 0;
  return players.sort(
    (a, b) => b.day.localeCompare(a.day) || time(b) - time(a) || a.name.localeCompare(b.name),
  );
}

/** Who left an alliance we read in the LEFT_DAYS server days up to `today` and is not seen since. One select. */
export async function recentlyLeft(db: Db, today: string): Promise<RecentlyLeft> {
  const rows = await db
    .select({
      day: dailyRosters.readDay,
      unionId: dailyRosters.unionId,
      tag: dailyRosters.tag,
      at: dailyRosters.sourceUpdatedAt,
      uids: dailyRosters.memberUids,
      names: dailyRosters.memberNames,
      // As text: a null might stays null (Drizzle would read it as 0).
      power: sql<(string | null)[]>`${dailyRosters.memberPower}::text[]`,
    })
    .from(dailyRosters)
    .where(usableBetween(addDays(today, -LEFT_DAYS), today));
  const ats = rows.flatMap((r) => (r.at ? [r.at.getTime()] : []));
  return {
    players: leftUnseen(rows.map((r) => ({ ...r, power: numbers(r.power) }))),
    checkedTo: ats.length > 0 ? new Date(Math.max(...ats)) : null,
  };
}
