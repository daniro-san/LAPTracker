// The members of an event's Befores and Afters between its windows (D160), for the member-level readers
// that sum an event's windows' changes (movers, turnout). Fields: uid, power and kills only.
import { and, eq, inArray, sql } from "drizzle-orm";

import { windowedStart, type Measured } from "../compute";
import type { Db } from "../db";
import { allianceSnapshots, memberSnapshots } from "../schema";

/** One slot between windows: each member's figures by uid; a stale or failed alliance row is not fresh. */
export type BetweenMembers = Map<number, Measured>;

/** The members (only `uids`, when given) of each id from `betweenWindowIds` (in its order); an empty map for
 * a missing row. */
export async function betweenMembers(
  db: Db,
  ids: readonly (number | null)[],
  uids?: readonly number[],
): Promise<BetweenMembers[]> {
  const present = ids.filter((id) => id !== null);
  const rows = present.length
    ? await db
        .select({
          snapshotId: allianceSnapshots.snapshotId,
          isFresh: allianceSnapshots.isFresh,
          error: allianceSnapshots.error,
          uid: memberSnapshots.uid,
          power: memberSnapshots.power,
          kills: memberSnapshots.kills,
        })
        .from(memberSnapshots)
        .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
        .where(
          and(
            inArray(allianceSnapshots.snapshotId, present),
            uids && inArray(memberSnapshots.uid, [...uids]),
          ),
        )
    : [];
  return ids.map(
    (id) =>
      new Map(
        rows
          .filter((r) => r.snapshotId === id)
          .map((r) => [
            r.uid,
            { isFresh: r.isFresh && r.error === null, totalPower: r.power, totalKills: r.kills },
          ]),
      ),
  );
}

/**
 * Rows between an event's windows in the order `windowedStart` takes them (window 1's After, window 2's
 * Before, …, up to `endWindow`, the window of the event's End), with a missing row left undefined.
 */
export function betweenSlots<T>(
  rows: readonly { window: number; phase: string; value: T }[],
  endWindow: number,
): (T | undefined)[] {
  return Array.from({ length: Math.max(0, endWindow - 1) }, (_, i) => [
    rows.find((r) => r.window === i + 1 && r.phase === "after")?.value,
    rows.find((r) => r.window === i + 2 && r.phase === "before")?.value,
  ]).flat();
}

/** A member's Start as the sum of the windows' changes sees it (`windowedStart`). */
export const memberStart = <M extends Measured>(
  start: M,
  uid: number,
  between: readonly BetweenMembers[],
): M =>
  windowedStart(
    start,
    between.map((m) => m.get(uid)),
  );

/** A member's readings between the event's windows (D160): what their might changed by there, null when
 * unknown, and their kills at each of them in order, for `knownKills`. */
export interface MemberGap {
  power: number | null;
  kills: (number | null)[];
}

/** A member's gap, or null when a row between the windows lacks them or was not read fresh. */
export function memberGap(uid: number, between: readonly BetweenMembers[]): MemberGap | null {
  const sides = between.flatMap((m) => m.get(uid) ?? []);
  if (sides.length < between.length || sides.some((s) => !s.isFresh)) return null;
  const power = sides.reduce<number | null>(
    (sum, s, i) =>
      sum === null || s.totalPower === null ? null : sum + (i % 2 ? s.totalPower : -s.totalPower),
    0,
  );
  return { power, kills: sides.map((s) => s.totalKills) };
}

/**
 * For the totals of alliance rows between windows (D15, amendment of 2026-11-28): what to add to a row's
 * kills so that, in its window, a member listed in both the Before and the After with exactly one unknown
 * kills adds nothing to After − Before. A stored total counts that unknown as 0, so it would hold their
 * lifetime kills. Each window's correction is on its row between windows (an After, else the last window's
 * Before), whose total is used for changes only and never shown. Give it only events with rows between
 * windows. Keyed `snapshotId:unionId`.
 */
export async function unknownKills(
  db: Db,
  eventIds: readonly number[],
  unionId?: number,
): Promise<Map<string, number>> {
  if (eventIds.length === 0) return new Map();
  const result = await db.execute<{ id: number; union_id: string; fix: number }>(sql`
    select case when sa.between_windows then sa.id else sb.id end as id, b.union_id,
      sum(case when sa.between_windows then coalesce(bm.kills, -am.kills)
        else coalesce(am.kills, -bm.kills) end)::float8 as fix
    from snapshots sb
    join snapshots sa on sa.event_id = sb.event_id and sa.window_n = sb.window_n and sa.phase = 'after'
    join alliance_snapshots b on b.snapshot_id = sb.id and b.error is null
      and ${unionId === undefined ? sql`true` : sql`b.union_id = ${unionId}`}
    join alliance_snapshots a on a.snapshot_id = sa.id and a.union_id = b.union_id and a.error is null
    join member_snapshots bm on bm.alliance_snapshot_id = b.id
    join member_snapshots am on am.alliance_snapshot_id = a.id and am.uid = bm.uid
    where ${inArray(sql`sb.event_id`, [...eventIds])} and sb.phase = 'before'
      and (sa.between_windows or sb.between_windows)
      and (bm.kills is null) <> (am.kills is null)
    group by 1, 2`);
  return new Map(result.rows.map((r) => [`${r.id}:${Number(r.union_id)}`, Number(r.fix)]));
}

/** A row between windows with its kills corrected by `unknownKills`. */
export const withKnownKills = <R extends { totalKills: number | null }>(
  row: R,
  key: { snapshotId: number; unionId: number },
  fixes: ReadonlyMap<string, number>,
): R => ({
  ...row,
  totalKills:
    row.totalKills === null
      ? null
      : row.totalKills + (fixes.get(`${key.snapshotId}:${key.unionId}`) ?? 0),
});
