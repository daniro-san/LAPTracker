// The read model of an event's progress while it runs and after (issue 307, D69): whether it is live, its
// latest and next reading, each alliance's change since Start and the server's kills per interval. One
// select of alliance totals per reading (Start and samples: ≈ 20 alliances × ≤ 26 readings); the members'
// arrays are never read, so a page view moves kilobytes, not the ≈ 1.6 MB an `eventSamples` call would.
// It is its own reader, not `eventSamples(db, id, { rosters: false })`, because that returns neither the
// Start's finished time (the strip and the first interval start there), nor a Start still running, nor an
// End that exists but is running or failed (the page is not live then): it drops running snapshots and
// takes the Start's and End's times from the schedule. See the INVARIANT in lib/queries/visibility.ts.
import { and, asc, eq, isNull, ne, or, sql } from "drizzle-orm";

import type { Db } from "../db";
import {
  BUSIEST_MIN_INTERVALS,
  busiestSpan,
  dueReading,
  killsSinceStart,
  serverPulse,
  standings,
  type Busiest,
  type PulseSlot,
  type Reading,
  type Slice,
  type Standing,
} from "../live";
import { getEventWindows, type EventWindow } from "../repo/events";
import { allianceSnapshots, events, snapshots } from "../schema";
import { betweenPairs } from "./events";
import { publicEvent } from "./visibility";

export interface EventProgress {
  /** The page waits for a reading: the Start is done, the End has no row, and one can still come. */
  live: boolean;
  /** The End has a row: its figures replace the figures so far. */
  ended: boolean;
  /** Samples taken so far. */
  readings: number;
  /** The server time this was read at: the live refresh waits from it (`LiveRefresh`). */
  asOf: Date;
  /** The Start's time. */
  startAt: Date;
  /** The latest sample's time; null before the first reading. */
  latestAt: Date | null;
  /** Live only: the next reading and when the page should look again. */
  next: { at: Date; refreshAt: Date } | null;
  /** Live only: the time of a reading more than 3 minutes late. */
  overdue: Date | null;
  standings: Standing[];
  /** Kills gained since Start at the latest reading, over the alliances with a change. */
  killsTotal: number;
  pulse: PulseSlot[];
  /** Null before 4 intervals are compared. */
  busiest: Busiest | null;
  /** The interval between samples, in minutes. */
  everyMin: number;
}

/** One alliance row of a reading (or one bare row of an End), as the event cache keeps it (issue 327):
 * times are epoch milliseconds, so a row survives JSON. */
export type ProgressRow = {
  snapshotId: number;
  phase: "before" | "after" | "sample";
  status: string;
  slotAt: number | null;
  startedAt: number;
  finishedAt: number | null;
  afterAt: number;
  unionId: number | null;
  isFresh: boolean | null;
  totalPower: number | null;
  totalKills: number | null;
  memberCount?: number | null;
  /** `Reading.gained` and `Reading.step` (D69 amendment, 2026-11-21); absent on an End's row and on a row
   * with no members. */
  gained?: number;
  step?: number;
  /** The row's event window, and whether it is a Before or After between windows (D160); absent: window 1,
   * not between. */
  window?: number;
  between?: boolean;
};

/** A Before or After between two windows (D160): not a reading of the progress, and not its End. */
const isBetween = (r: Pick<ProgressRow, "between">) => r.between === true;

/** The readings of Start and samples by snapshot: their time and every alliance read. */
function readSlices(rows: readonly ProgressRow[]) {
  const slices = new Map<number, { at: Date; alliances: Map<number, Reading> }>();
  for (const r of rows) {
    if (r.phase === "after" || isBetween(r) || r.status === "running" || r.unionId === null)
      continue;
    const at = new Date(
      r.phase === "before" ? (r.finishedAt ?? r.startedAt) : (r.slotAt as number),
    );
    const slice = slices.get(r.snapshotId) ?? { at, alliances: new Map() };
    slice.alliances.set(r.unionId, {
      isFresh: r.isFresh === true,
      totalPower: r.totalPower,
      totalKills: r.totalKills,
      members: r.memberCount ?? null,
      ...(r.gained !== undefined && { gained: r.gained }),
      ...(r.step !== undefined && { step: r.step }),
    });
    slices.set(r.snapshotId, slice);
  }
  return slices;
}

/** For a window, the alliances' figures at each Before and After between windows before it (D160). */
function betweenSlices(rows: readonly ProgressRow[]) {
  const ids = rows.map((r) => ({
    id: r.snapshotId,
    phase: r.phase,
    window: r.window ?? 1,
    between: isBetween(r),
  }));
  const figures = (id: number | null) =>
    new Map(
      rows.flatMap((r) =>
        r.snapshotId === id && r.unionId !== null
          ? [[r.unionId, { ...r, isFresh: r.isFresh === true }] as const]
          : [],
      ),
    );
  return (window: number) => betweenPairs(ids, 1, window).flat().map(figures);
}

/** The Start (undefined when it has no usable alliance) and the samples in time order: the readings every
 * per-slot figure is taken from (`serverPulse`, `standings`, and the cross-event views of D86). */
export function readingsOf(rows: readonly ProgressRow[]): {
  start: Slice | undefined;
  samples: Slice[];
} {
  const slices = readSlices(rows);
  const phaseOf = new Map(rows.filter((r) => !isBetween(r)).map((r) => [r.snapshotId, r.phase]));
  const start = [...slices].find(([id]) => phaseOf.get(id) === "before")?.[1];
  const betweenAt = betweenSlices(rows);
  const samples = [...slices]
    .filter(([id]) => phaseOf.get(id) === "sample")
    .map(([id, slice]) => {
      const between = betweenAt(rows.find((r) => r.snapshotId === id)?.window ?? 1);
      return between.length > 0 ? { ...slice, between } : slice;
    })
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  return { start, samples };
}

/**
 * Per Start and sample row, its members' kills (D69 amendment, 2026-11-21), in SQL so only two numbers per
 * row leave the database: `gained`, each member's kills since their first reading of the event in the
 * alliance, added up window by window (D160: the Befores and Afters between windows end and start a window,
 * so what changed between two windows is never counted); `step`, over the members also in the alliance's row
 * of the reading just before, in the same window. A null kills counts as 0 (D15, as #271's `killsTurnout`).
 * Keyed `snapshotId:unionId`.
 */
async function memberGains(db: Db, eventId: number): Promise<Map<string, [number, number]>> {
  const result = await db.execute<{
    id: number;
    union_id: string;
    gained: number;
    step: number;
  }>(sql`
    with reads as (
      select id, phase, window_n, row_number() over (
        order by window_n, case phase when 'before' then 0 when 'sample' then 1 else 2 end, slot_at
      ) as k
      from snapshots
      where event_id = ${eventId} and status <> 'running'
        and (phase in ('before', 'sample') or between_windows)
    ),
    m as (
      select r.id, r.k, r.window_n, a.union_id, ms.uid, coalesce(ms.kills, 0) as kills
      from reads r
      join alliance_snapshots a on a.snapshot_id = r.id and a.error is null
      join member_snapshots ms on ms.alliance_snapshot_id = a.id
      where r.phase <> 'sample'
      union all
      select r.id, r.k, r.window_n, a.union_id, u.uid, coalesce(u.kills, 0)
      from reads r
      join alliance_snapshots a on a.snapshot_id = r.id and a.error is null
      cross join lateral unnest(a.member_uids, a.member_kills) as u(uid, kills)
      where r.phase = 'sample'
    ),
    seq as (
      select id, k, union_id, uid, lag(k) over w as pk,
        case when lag(window_n) over w = window_n then kills - lag(kills) over w else 0 end as change
      from m
      window w as (partition by union_id, uid order by k)
    ),
    sums as (
      select id, k, pk, union_id, change,
        sum(change) over (partition by union_id, uid order by k) as gained
      from seq
    )
    select id, union_id,
      coalesce(sum(gained), 0)::float8 as gained,
      coalesce(sum(change) filter (where pk = k - 1), 0)::float8 as step
    from sums group by id, union_id`);
  return new Map(
    result.rows.map((r) => [`${r.id}:${Number(r.union_id)}`, [Number(r.gained), Number(r.step)]]),
  );
}

/** The public event's Start and sample rows (alliance totals and `memberGains`), the totals of its rows
 * between windows (D160) and its End's bare row; none when it is not public. Nothing here depends on `now`, so the event cache can share it between requests. */
export async function progressRows(db: Db, eventId: number): Promise<ProgressRow[]> {
  const rows = await db
    .select({
      snapshotId: snapshots.id,
      phase: snapshots.phase,
      status: snapshots.status,
      slotAt: snapshots.slotAt,
      startedAt: snapshots.startedAt,
      finishedAt: snapshots.finishedAt,
      afterAt: events.afterAt,
      window: snapshots.windowN,
      between: snapshots.betweenWindows,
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
  const gains = rows.length > 0 ? await memberGains(db, eventId) : new Map();
  return rows.map((r) => {
    const g = gains.get(`${r.snapshotId}:${r.unionId}`);
    return {
      ...r,
      slotAt: r.slotAt?.getTime() ?? null,
      startedAt: r.startedAt.getTime(),
      finishedAt: r.finishedAt?.getTime() ?? null,
      afterAt: r.afterAt.getTime(),
      ...(g && { gained: g[0], step: g[1] }),
    };
  });
}

/**
 * The public event's progress from its rows (`progressRows`), as of `now`; null when it is not public, has
 * no usable Start, or has no sample and is not live (a live event with no sample yet still has progress:
 * the strip). `everyMin` is `SAMPLE_EVERY_MIN` (0 = off: nothing is live), `windowMin`
 * SNAPSHOT_WINDOW_MIN, `windows` the event's stored windows (`progressWindows`).
 */
export function eventProgressOf(
  rows: readonly ProgressRow[],
  { now, everyMin, windowMin, windows }: ProgressOptions & { windows: readonly EventWindow[] },
): EventProgress | null {
  const { start, samples } = readingsOf(rows);
  const latest = samples.at(-1);
  if (!start) return null;
  const startDone = rows.some(
    (r) => r.phase === "before" && !isBetween(r) && r.status !== "running",
  );
  const ended = rows.some((r) => r.phase === "after" && !isBetween(r));
  const sinceAt = lastReadAt(rows, latest?.at ?? start.at);
  const states = windows.map((w) => ({
    ...w,
    started: rows.some(
      (r) => r.phase === "before" && (r.window ?? 1) === w.n && r.status !== "running",
    ),
    ended: rows.some((r) => r.phase === "after" && (r.window ?? 1) === w.n),
  }));
  const next =
    startDone && !ended ? dueReading(now, everyMin, states, sinceAt, windowMin * 60_000) : null;
  // Nothing to show before the first reading unless the event is live (the strip says when it comes).
  if (!latest && !next) return null;
  return progressOf(start, samples, next, { now, everyMin, ended });
}

/** The newest reading: `readingAt` (the latest sample, else the Start), or a later window's Before when it
 * finished after that (D160), so window 2's first slot is not shown as late before its first sample. */
function lastReadAt(rows: readonly ProgressRow[], readingAt: Date): Date {
  const befores = rows
    .filter((r) => isBetween(r) && r.phase === "before" && r.status !== "running")
    .map((r) => r.finishedAt ?? r.startedAt);
  return new Date(Math.max(readingAt.getTime(), ...befores));
}

interface ProgressOptions {
  now: Date;
  everyMin: number;
  windowMin: number;
}

/** The public event's windows in order (D160); none when it is not public. */
export async function progressWindows(db: Db, eventId: number): Promise<EventWindow[]> {
  const [event] = await db
    .select({ id: events.id, beforeAt: events.beforeAt, afterAt: events.afterAt })
    .from(events)
    .where(and(eq(events.id, eventId), publicEvent));
  return event ? getEventWindows(db, event) : [];
}

/** `eventProgressOf` over a fresh read of the rows. */
export async function eventProgress(
  db: Db,
  eventId: number,
  options: ProgressOptions,
): Promise<EventProgress | null> {
  const windows = await progressWindows(db, eventId);
  return eventProgressOf(await progressRows(db, eventId), { ...options, windows });
}

/** The figures of the readings so far; the pulse and the standings are empty before the first one. */
function progressOf(
  start: Slice,
  samples: Slice[],
  next: ReturnType<typeof dueReading>,
  { now, everyMin, ended }: { now: Date; everyMin: number; ended: boolean },
): EventProgress {
  const latest = samples.at(-1);
  const pulse = serverPulse([start, ...samples], everyMin * 60_000);
  const rank = latest ? standings(start, samples) : [];
  const killsTotal = killsSinceStart(rank);
  const compared = pulse.filter((s) => s.kills !== null).length;
  return {
    live: next !== null,
    ended,
    readings: samples.length,
    asOf: now,
    startAt: start.at,
    latestAt: latest?.at ?? null,
    next: next && { at: next.at, refreshAt: next.refreshAt },
    overdue: next?.overdue ?? null,
    standings: rank,
    killsTotal,
    pulse,
    busiest: compared >= BUSIEST_MIN_INTERVALS ? busiestSpan(pulse, killsTotal) : null,
    everyMin,
  };
}
