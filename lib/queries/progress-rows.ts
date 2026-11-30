// An event's progress rows (issue 307, D69): one select of alliance totals per reading, with each row's member
// kills worked out in SQL (`memberGains`), so the members' arrays never leave the database. The event cache
// keeps them (issue 327); lib/queries/live.ts makes the page's figures from them.
import { and, asc, eq, isNull, ne, or, sql } from "drizzle-orm";

import type { Db } from "../db";
import { allianceSnapshots, events, snapshots } from "../schema";
import { eventAllianceIds } from "./alliance-list";
import { publicEvent, unfinishedEnd } from "./visibility";

/** One alliance row of a reading (or one bare row of an End), as the event cache keeps it (issue 327):
 * times are epoch milliseconds, so a row survives JSON. */
export type ProgressRow = {
  snapshotId: number;
  phase: "before" | "after" | "sample";
  status: string;
  slotAt: number | null;
  startedAt: number;
  finishedAt: number | null;
  unionId: number | null;
  isFresh: boolean | null;
  totalPower: number | null;
  totalKills: number | null;
  memberCount?: number | null;
  /** `Reading.gained` and `Reading.step` (D69 amendment, 2026-11-21); absent on an End's row and on a row
   * with no members. */
  gained?: number | null;
  step?: number | null;
  /** `Reading.sure` (issue 963); absent where `gained` is. */
  sure?: boolean;
  /** An End that has not finished once (`unfinishedEnd`): absent otherwise. */
  unfinished?: boolean;
  /** The row's event window, and whether it is a Before or After between windows (D160); absent: window 1,
   * not between. */
  window?: number;
  between?: boolean;
  /** The event is configured with several windows (`event_windows`); absent with one. */
  several?: boolean;
  /** On the first row of an event with several windows: its fixed alliance list (#951), for `noTotal`. */
  listed?: number[];
};

/**
 * Per row of the Start, a sample or a reading between windows, its members' kills (D69 amendment,
 * 2026-11-21), in SQL so only two numbers per row leave the database, each within one event window (D160):
 * `gained`, each member's kills minus their kills at their first reading of the window in the alliance;
 * `step`, over the members also in the alliance's row of the reading just before and in its latest fresh
 * row of the window, the people its total counts (issue 999, D69 amendment of 2026-11-29): one who leaves
 * takes their kills out of the bars as well. A null kills counts as 0
 * (D15, as #271's `killsTurnout`), but in an event configured with several windows (`several`) a member with
 * one at either reading has no known gain between them, and a row where nobody has one is null (D15,
 * amendment of 2026-11-28). `sure` (issue 963): no member `step` counts had kills that went from known to
 * unknown, back, or down at a row up to this one, so the steps count the same kills as `gained`. Keyed
 * `snapshotId:unionId`.
 */
async function memberGains(db: Db, eventId: number) {
  const result = await db.execute<{
    several: boolean;
    id: number;
    union_id: string;
    sure: boolean;
    gained: number | null;
    step: number | null;
  }>(sql`
    with config as (
      select count(*) > 1 as several from event_windows where event_id = ${eventId}
    ),
    reads as (
      select id, phase, window_n, row_number() over (
        order by window_n, phase <> 'before', phase = 'after', slot_at
      ) as k
      from snapshots
      where event_id = ${eventId}
        and (between_windows or (phase in ('before', 'sample') and status <> 'running'))
    ),
    m as (
      select r.id, r.k, r.window_n, a.union_id, a.is_fresh, ms.uid, ms.kills
      from reads r
      join alliance_snapshots a on a.snapshot_id = r.id and a.error is null
      join member_snapshots ms on ms.alliance_snapshot_id = a.id
      where r.phase <> 'sample'
      union all
      select r.id, r.k, r.window_n, a.union_id, a.is_fresh, u.uid, u.kills
      from reads r
      join alliance_snapshots a on a.snapshot_id = r.id and a.error is null
      cross join lateral unnest(a.member_uids, a.member_kills) as u(uid, kills)
      where r.phase = 'sample'
    ),
    member_rows as (
      select id, k, window_n, union_id, uid, kills, lag(k) over w as pk, lag(kills) over w as pkills,
        first_value(kills) over w as first, first_value(k) over w as fk,
        max(k) filter (where is_fresh) over (partition by union_id, window_n) as lk
      from m
      window w as (partition by union_id, uid, window_n order by k)
    ),
    seq as (
      select *, coalesce(bool_or(k = lk) over (partition by union_id, uid, window_n), false) as kept
      from member_rows
    ),
    odd as (
      select id, k, window_n, union_id,
        count(*) filter (where kept and pk is not null
          and ((kills is null) <> (pkills is null) or kills < pkills)) as n
      from seq group by id, k, window_n, union_id
    ),
    sure as (
      select id, union_id, sum(n) over (partition by union_id, window_n order by k) = 0 as sure from odd
    )
    select several, id, union_id, bool_and(sure) as sure,
      case when several
        then sum(kills - first) filter (where fk < k)
        else coalesce(sum(coalesce(kills, 0) - coalesce(first, 0)), 0) end::float8 as gained,
      case when several
        then sum(kills - pkills) filter (where pk = k - 1 and kept)
        else coalesce(sum(coalesce(kills, 0) - coalesce(pkills, 0)) filter (where pk = k - 1 and kept), 0)
        end::float8 as step
    from seq join sure using (id, union_id) cross join config group by several, id, union_id`);
  return {
    several: result.rows[0]?.several === true,
    gains: new Map(
      result.rows.map((r) => [
        `${r.id}:${Number(r.union_id)}`,
        { gained: numberOrNull(r.gained), step: numberOrNull(r.step), sure: r.sure },
      ]),
    ),
  };
}

const numberOrNull = (n: number | null) => (n === null ? null : Number(n));

/** The public event's Start and sample rows and its rows between windows (D160), each with its alliance
 * totals and `memberGains`, and its End's bare row; none when it is not public. Nothing here depends on `now`, so the event cache can share it between requests. */
export async function progressRows(db: Db, eventId: number): Promise<ProgressRow[]> {
  const rows = await db
    .select({
      snapshotId: snapshots.id,
      phase: snapshots.phase,
      status: snapshots.status,
      slotAt: snapshots.slotAt,
      startedAt: snapshots.startedAt,
      finishedAt: snapshots.finishedAt,
      window: snapshots.windowN,
      between: snapshots.betweenWindows,
      unfinished: unfinishedEnd,
      unionId: allianceSnapshots.unionId,
      isFresh: allianceSnapshots.isFresh,
      totalPower: allianceSnapshots.totalPower,
      totalKills: allianceSnapshots.totalKills,
      memberCount: allianceSnapshots.memberCount,
    })
    .from(events)
    .innerJoin(snapshots, eq(snapshots.eventId, events.id))
    // The End's alliance rows are not read: only its existence matters. A failed alliance row is left out.
    .leftJoin(
      allianceSnapshots,
      and(
        eq(allianceSnapshots.snapshotId, snapshots.id),
        isNull(allianceSnapshots.error),
        or(ne(snapshots.phase, "after"), eq(snapshots.betweenWindows, true)),
      ),
    )
    .where(and(eq(events.id, eventId), publicEvent))
    .orderBy(asc(snapshots.slotAt), asc(allianceSnapshots.unionId));
  if (rows.length === 0) return [];
  const { several, gains } = await memberGains(db, eventId);
  const listed = several ? await eventAllianceIds(db, eventId) : [];
  return rows.map(({ unfinished, ...r }, i) => {
    // With several windows a row with no members has no known gain; with one its totals are compared.
    const none = several && r.unionId !== null ? { gained: null, step: null } : {};
    return {
      ...r,
      slotAt: r.slotAt?.getTime() ?? null,
      startedAt: r.startedAt.getTime(),
      finishedAt: r.finishedAt?.getTime() ?? null,
      ...(unfinished && { unfinished }),
      ...(gains.get(`${r.snapshotId}:${r.unionId}`) ?? none),
      ...(several && { several }),
      ...(several && i === 0 && { listed }),
    };
  });
}
