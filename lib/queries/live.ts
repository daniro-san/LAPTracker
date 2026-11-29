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
  killsSinceStart,
  nextReading,
  overdueSlot,
  serverPulse,
  standings,
  type BetweenSlices,
  type Busiest,
  type PulseSlot,
  type Reading,
  type Slice,
  type Standing,
} from "../live";
import { allianceSnapshots, events, snapshots } from "../schema";
import { eventAllianceIds } from "./alliance-list";
import { betweenPairs } from "./events";
import { publicEvent } from "./visibility";

export interface EventProgress {
  /** The Start is done and the End has not run, inside the window the page still waits for it. */
  live: boolean;
  /** Samples taken so far. */
  readings: number;
  /** The server time this was read at: the live refresh waits from it (`LiveRefresh`). */
  asOf: Date;
  /** The Start's time. */
  startAt: Date;
  /** The latest reading's time, a sample's or an After's between windows (D160); null before the first
   * sample. */
  latestAt: Date | null;
  /** Live only: the next reading and when the page should look again. */
  next: { at: Date; refreshAt: Date } | null;
  /** Live only: the slot whose sample is more than 3 minutes late. */
  overdue: Date | null;
  standings: Standing[];
  /** How many of the event's windows the standings cover (D160). */
  windows: number;
  /** Kills gained since Start at the latest reading, over the alliances with a change. */
  killsTotal: number;
  pulse: PulseSlot[];
  /** The alliances left out of the pulse, with no kills total in an event with several windows. */
  noTotal?: number[];
  /** The event is configured with several windows: no shares (D69), and the windows note. */
  several?: true;
  /** Null before 4 intervals are compared; its share is null unless `pulseOf` allows one (issue 963). */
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
  /** `Reading.gained` and `Reading.step` (D69 amendment, 2026-11-21); absent on an End's row and on a row
   * with no members. */
  gained?: number | null;
  step?: number | null;
  /** `Reading.sure` (issue 963); absent where `gained` is. */
  sure?: boolean;
  /** The row's event window, and whether it is a Before or After between windows (D160); absent: window 1,
   * not between. */
  window?: number;
  between?: boolean;
  /** The event is configured with several windows (`event_windows`); absent with one. */
  several?: boolean;
  /** On the first row of an event with several windows: its fixed alliance list (#951), for `noTotal`. */
  listed?: number[];
};

/** A Before or After between two windows (D160): not the event's Start or End. */
const isBetween = (r: Pick<ProgressRow, "between">) => r.between === true;

/** One alliance row as a `Reading`: its member figures only where the row has them. */
const readingOf = (r: ProgressRow): Reading => ({
  isFresh: r.isFresh === true,
  totalPower: r.totalPower,
  totalKills: r.totalKills,
  ...(r.gained !== undefined && { gained: r.gained }),
  ...(r.step !== undefined && { step: r.step }),
  ...(r.sure !== undefined && { sure: r.sure }),
});

/** The Start, the samples and the rows between windows (D160) by snapshot: their time and every alliance
 * read. A row between windows still running counts, as in the final figures (`betweenMembers`). */
function readSlices(rows: readonly ProgressRow[]) {
  const slices = new Map<number, Slice & { alliances: Map<number, Reading> }>();
  for (const r of rows) {
    if (r.unionId === null || (!isBetween(r) && (r.phase === "after" || r.status === "running")))
      continue;
    const at = new Date(r.slotAt ?? r.finishedAt ?? r.startedAt);
    const slice = slices.get(r.snapshotId) ?? { at, alliances: new Map(), window: r.window ?? 1 };
    slice.alliances.set(r.unionId, readingOf(r));
    slices.set(r.snapshotId, slice);
  }
  return slices;
}

/** The Start (undefined when it has no usable alliance) and the samples in time order: the readings every
 * per-slot figure is taken from (`serverPulse`, and the cross-event views of D86). For the change since
 * Start (`standings`): `readings`, the samples and each finished After between windows, after its window's
 * samples; `between`, the rows between windows up to the newest window (D160). */
export function readingsOf(rows: readonly ProgressRow[]): {
  start: Slice | undefined;
  samples: Slice[];
  readings: Slice[];
  between: BetweenSlices;
  /** The event is configured with several windows. */
  several: boolean;
  /** Its alliance list (`ProgressRow.listed`); empty with one window or before the list is set. */
  listed: number[];
} {
  const slices = readSlices(rows);
  const phaseOf = new Map(rows.filter((r) => !isBetween(r)).map((r) => [r.snapshotId, r.phase]));
  const start = [...slices].find(([id]) => phaseOf.get(id) === "before")?.[1];
  const samples = [...slices]
    .filter(([id]) => phaseOf.get(id) === "sample")
    .map(([, slice]) => slice)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const inner = new Map(rows.filter(isBetween).map((r) => [r.snapshotId, r]));
  const ids = [...inner.values()].map((r) => ({
    id: r.snapshotId,
    phase: r.phase,
    window: r.window ?? 1,
    between: true,
  }));
  // Up to the newest window of any row: a window whose rows between are missing still has its empty pair.
  const last = Math.max(1, ...rows.map((r) => r.window ?? 1));
  const sliceOf = (id: number | null) => (id === null ? undefined : slices.get(id));
  const between = betweenPairs(ids, 1, last + 1).map(
    ([after, before]) => [sliceOf(after), sliceOf(before)] as const,
  );
  const ends = [...inner.values()]
    .filter((r) => r.phase === "after" && r.status !== "running")
    .flatMap((r) => sliceOf(r.snapshotId) ?? []);
  const readings = [...samples, ...ends].sort((a, b) => (a.window ?? 1) - (b.window ?? 1));
  const { several = false, listed = [] } = rows[0] ?? {};
  return { start, samples, readings, between, several, listed };
}

/**
 * Whether a share of the total can be shown beside the bars (issue 963): one window, and the bars and the
 * total count the same people. Every alliance with kills in a bar is in the total, and each alliance that
 * adds kills to either is `sure` at the reading its change stops at. Otherwise the share is "—".
 */
function sameKillers(
  rank: readonly Standing[],
  all: readonly Slice[],
  pulse: readonly PulseSlot[],
) {
  const inBars = new Set(
    pulse.flatMap((s) => s.parts.flatMap((p) => (p.kills !== 0 ? [p.unionId] : []))),
  );
  const counted = new Map(
    rank.flatMap((s) => (s.change?.kills != null ? [[s.unionId, s] as const] : [])),
  );
  if ([...inBars].some((id) => !counted.has(id))) return false;
  return [...counted.values()].every(
    ({ unionId, at, change }) =>
      (change?.kills === 0 && !inBars.has(unionId)) ||
      all.find((s) => s.at.getTime() === at?.getTime())?.alliances.get(unionId)?.sure === true,
  );
}

/**
 * The standings, their kills total and the pulse, for the event page and the views across events (D86), so
 * a share means the same on all of them. `shares`: whether a share of the total may be shown (`sameKillers`). In an event with several windows the pulse has only the alliances
 * with a known kills change (D69, amendment of 2026-11-28): `noTotal` lists the others, whose kills are not
 * in the total either: of the event's alliance list, so also one no reading has, and of those read. It is
 * absent when there is none. No pulse when no alliance has one.
 */
export function pulseOf(
  start: Slice,
  { samples, readings, between, several, listed }: ReturnType<typeof readingsOf>,
  everyMin: number,
) {
  const rank = samples.length > 0 ? standings(start, readings, between) : [];
  const total = killsSinceStart(rank);
  const all = [start, ...samples];
  const counted = new Set(
    rank.flatMap((s) => (s.change && s.change.kills !== null ? [s.unionId] : [])),
  );
  const read = new Set([...listed, ...all.flatMap((s) => [...s.alliances.keys()])]);
  const noTotal = several && rank.length > 0 ? [...read].filter((id) => !counted.has(id)) : [];
  if (noTotal.length === 0) {
    const pulse = serverPulse(all, everyMin * 60_000);
    return { rank, total, pulse, shares: !several && sameKillers(rank, all, pulse) };
  }
  const kept = all.map((s) => ({
    ...s,
    alliances: new Map([...s.alliances].filter(([id]) => counted.has(id))),
  }));
  const pulse = counted.size > 0 ? serverPulse(kept, everyMin * 60_000) : [];
  return { rank, total, pulse, noTotal, shares: false };
}

/**
 * Per row of the Start, a sample or a reading between windows, its members' kills (D69 amendment,
 * 2026-11-21), in SQL so only two numbers per row leave the database, each within one event window (D160):
 * `gained`, each member's kills minus their kills at their first reading of the window in the alliance;
 * `step`, over the members also in the alliance's row of the reading just before. A null kills counts as 0
 * (D15, as #271's `killsTurnout`), but in an event configured with several windows (`several`) a member with
 * one at either reading has no known gain between them, and a row where nobody has one is null (D15,
 * amendment of 2026-11-28). `sure` (issue 963): nobody who left the alliance before this row took kills
 * that `step` counted, and nobody's kills went from known to unknown, back, or down at a row up to this one,
 * so the steps up to here count the same people as `gained`. Keyed `snapshotId:unionId`.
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
      select r.id, r.k, r.window_n, a.union_id, ms.uid, ms.kills
      from reads r
      join alliance_snapshots a on a.snapshot_id = r.id and a.error is null
      join member_snapshots ms on ms.alliance_snapshot_id = a.id
      where r.phase <> 'sample'
      union all
      select r.id, r.k, r.window_n, a.union_id, u.uid, u.kills
      from reads r
      join alliance_snapshots a on a.snapshot_id = r.id and a.error is null
      cross join lateral unnest(a.member_uids, a.member_kills) as u(uid, kills)
      where r.phase = 'sample'
    ),
    member_rows as (
      select id, k, window_n, union_id, uid, kills, lag(k) over w as pk, lag(kills) over w as pkills,
        lead(k) over w as nk, first_value(kills) over w as first, first_value(k) over w as fk
      from m
      window w as (partition by union_id, uid, window_n order by k)
    ),
    seq as (
      select *, sum(case when pk = k - 1 then coalesce(kills, 0) - coalesce(pkills, 0) else 0 end)
        over (partition by union_id, uid, window_n order by k) as carried
      from member_rows
    ),
    odd as (
      select id, k, window_n, union_id,
        count(*) filter (where pk is not null and ((kills is null) <> (pkills is null) or kills < pkills)) as n
      from seq group by id, k, window_n, union_id
    ),
    gone as (
      select o.id, o.union_id, sum(s.carried) as lost
      from odd o join seq s on s.union_id = o.union_id and s.window_n = o.window_n
        and s.k < o.k and (s.nk is null or s.nk > o.k)
      group by o.id, o.union_id
    ),
    sure as (
      select o.id, o.union_id,
        coalesce(g.lost, 0) = 0 and sum(o.n) over (partition by o.union_id, o.window_n order by o.k) = 0 as sure
      from odd o left join gone g on g.id = o.id and g.union_id = o.union_id
    )
    select several, id, union_id, bool_and(sure) as sure,
      case when several
        then sum(kills - first) filter (where fk < k)
        else coalesce(sum(coalesce(kills, 0) - coalesce(first, 0)), 0) end::float8 as gained,
      case when several
        then sum(kills - pkills) filter (where pk = k - 1)
        else coalesce(sum(coalesce(kills, 0) - coalesce(pkills, 0)) filter (where pk = k - 1), 0)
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
      afterAt: events.afterAt,
      window: snapshots.windowN,
      between: snapshots.betweenWindows,
      unionId: allianceSnapshots.unionId,
      isFresh: allianceSnapshots.isFresh,
      totalPower: allianceSnapshots.totalPower,
      totalKills: allianceSnapshots.totalKills,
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
  return rows.map((r, i) => {
    // With several windows a row with no members has no known gain; with one its totals are compared.
    const none = several && r.unionId !== null ? { gained: null, step: null } : {};
    return {
      ...r,
      slotAt: r.slotAt?.getTime() ?? null,
      startedAt: r.startedAt.getTime(),
      finishedAt: r.finishedAt?.getTime() ?? null,
      afterAt: r.afterAt.getTime(),
      ...(gains.get(`${r.snapshotId}:${r.unionId}`) ?? none),
      ...(several && { several }),
      ...(several && i === 0 && { listed }),
    };
  });
}

/**
 * The public event's progress from its rows (`progressRows`), as of `now`; null when it is not public, has
 * no usable Start, or has no sample and is not live (a live event with no sample yet still has progress:
 * the strip). `everyMin` is `SAMPLE_EVERY_MIN` (0 = off: nothing is live).
 */
export function eventProgressOf(
  rows: readonly ProgressRow[],
  { now, everyMin }: { now: Date; everyMin: number },
): EventProgress | null {
  const first = rows[0];
  if (!first) return null;
  const read = readingsOf(rows);
  const { start } = read;
  const latest = read.samples.at(-1);
  if (!start) return null;
  const startDone = rows.some(
    (r) => r.phase === "before" && !isBetween(r) && r.status !== "running",
  );
  const ended = rows.some((r) => r.phase === "after" && !isBetween(r));
  const afterAt = new Date(first.afterAt);
  const sinceAt = lastReadAt(rows, latest?.at ?? start.at);
  // D160: between two windows no reading is due, so nothing is waited for or late.
  const next =
    startDone && !ended && !betweenWindowsNow(rows)
      ? nextReading(now, everyMin, afterAt, sinceAt)
      : null;
  // Nothing to show before the first reading unless the event is live (the strip says when it comes).
  if (!latest && !next) return null;
  return progressOf(start, read, next, { now, everyMin, afterAt, sinceAt });
}

/** The newest reading: `readingAt` (the latest sample, else the Start), or a later window's Before when it
 * finished after that (D160), so window 2's first slot is not shown as late before its first sample. */
function lastReadAt(rows: readonly ProgressRow[], readingAt: Date): Date {
  const befores = rows
    .filter((r) => isBetween(r) && r.phase === "before" && r.status !== "running")
    .map((r) => r.finishedAt ?? r.startedAt);
  return new Date(Math.max(readingAt.getTime(), ...befores));
}

/** A window's After has a row and the next window's Before has none yet (D160). */
const betweenWindowsNow = (rows: readonly ProgressRow[]) =>
  rows.some(
    (r) =>
      isBetween(r) &&
      r.phase === "after" &&
      !rows.some((x) => isBetween(x) && x.phase === "before" && x.window === (r.window ?? 1) + 1),
  );

/** `eventProgressOf` over a fresh read of the rows. */
export async function eventProgress(
  db: Db,
  eventId: number,
  options: { now: Date; everyMin: number },
): Promise<EventProgress | null> {
  return eventProgressOf(await progressRows(db, eventId), options);
}

/** The figures of the readings so far; the pulse and the standings are empty before the first one. */
function progressOf(
  start: Slice,
  read: ReturnType<typeof readingsOf>,
  next: EventProgress["next"],
  {
    now,
    everyMin,
    afterAt,
    sinceAt,
  }: { now: Date; everyMin: number; afterAt: Date; sinceAt: Date },
): EventProgress {
  const { samples } = read;
  const latest = samples.length > 0 ? read.readings.at(-1) : undefined;
  const { rank, total: killsTotal, pulse, noTotal, shares } = pulseOf(start, read, everyMin);
  const compared = pulse.filter((s) => s.kills !== null).length;
  return {
    live: next !== null,
    readings: samples.length,
    asOf: now,
    startAt: start.at,
    latestAt: latest?.at ?? null,
    next,
    overdue: next ? overdueSlot(now, everyMin, sinceAt, afterAt) : null,
    standings: rank,
    windows: latest?.window ?? 1,
    killsTotal,
    pulse,
    ...(noTotal && { noTotal }),
    ...(read.several && { several: true }),
    busiest:
      compared >= BUSIEST_MIN_INTERVALS ? busiestSpan(pulse, shares ? killsTotal : null) : null,
    everyMin,
  };
}
