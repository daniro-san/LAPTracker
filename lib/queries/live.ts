// The read model of an event's progress while it runs and after (issue 307, D69): whether it is live, its
// latest and next reading, each alliance's change since Start and the server's kills per interval. One
// select of alliance totals per reading (Start and samples: ≈ 20 alliances × ≤ 26 readings); the members'
// arrays are never read, so a page view moves kilobytes, not the ≈ 1.6 MB an `eventSamples` call would.
// It is its own reader, not `eventSamples(db, id, { rosters: false })`, because that returns neither the
// Start's finished time (the strip and the first interval start there), nor a Start still running, nor an
// End that exists but is running or failed (the page is not live then): it drops running snapshots and
// takes the Start's and End's times from the schedule. See the INVARIANT in lib/queries/visibility.ts.
import { and, desc, eq, ne, sql } from "drizzle-orm";

import { RUN_STALE_AFTER_MS, runAbandoned } from "../compute";
import type { Db } from "../db";
import {
  BUSIEST_MIN_INTERVALS,
  busiestSpan,
  comparedIn,
  dueReading,
  killsSinceStart,
  pollPlan,
  serverPulse,
  standings,
  type BetweenSlices,
  type Busiest,
  type PollPlan,
  type PulseSlot,
  type Reading,
  type Slice,
  type Standing,
} from "../live";
import { getEventWindows, type EventWindow } from "../repo/events";
import { events, snapshots } from "../schema";
import { coverageOf, expectedAlliances, type Coverage } from "./coverage";
import { betweenPairs, endWaitMs } from "./events";
import { progressRows, type ProgressRow } from "./progress-rows";
import { publicEvent } from "./visibility";

export { progressRows, type ProgressRow } from "./progress-rows";

export interface EventProgress {
  /** The page waits for a reading: the Start is done, the End has no row, and one can still come. */
  live: boolean;
  /** The End has finished once: its figures replace the figures so far (`unfinishedEnd`). */
  ended: boolean;
  /** The End's first run: going now, or over without an End (it failed or was killed). Null when not begun,
   * and once the End is there. */
  endRun: "running" | "stopped" | null;
  /** The End's time is over, or its first run stopped, and there is no End. */
  endMissing: boolean;
  /** How an open page asks for new readings; null when it does not (`pollPlan`). */
  poll: PollPlan | null;
  /** Samples taken so far. */
  readings: number;
  /** The newest finished reading of these rows (`keyOfRows`). */
  key: string | null;
  /** The server time this was read at: the live refresh waits from it (`LiveRefresh`). */
  asOf: Date;
  /** The Start's time. */
  startAt: Date;
  /** The latest reading's time, a sample's or an After's between windows (D160); null before the first
   * sample. */
  latestAt: Date | null;
  /** Live only: the next reading. */
  next: { at: Date } | null;
  /** Live only: the time of a reading more than 3 minutes late. */
  overdue: Date | null;
  standings: Standing[];
  /** How many of the event's windows the standings cover (D160). */
  windows: number;
  /** The standings with a change against the event's alliances; null before the first reading. */
  coverage: Coverage | null;
  /** Kills gained since Start at the latest reading, over the alliances with a change; null when unknown
   * (D173's server total, `progressWithGains`). */
  killsTotal: number | null;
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
    slice.alliances.set(r.unionId, { ...readingOf(r), members: r.memberCount ?? null });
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
  const betweenAt = betweenSlices(rows);
  const samples = [...slices]
    .filter(([id]) => phaseOf.get(id) === "sample")
    .map(([id, slice]) => {
      const between = betweenAt(rows.find((r) => r.snapshotId === id)?.window ?? 1);
      return between.length > 0 ? { ...slice, between } : slice;
    })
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
 * total count the same people. The bars count only the members in each alliance's latest fresh row
 * (`memberGains`, issue 999). Every alliance with kills in a bar is in the total, and each alliance that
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
 * The public event's progress from its rows (`progressRows`), as of `now`; null when it is not public, has
 * no usable Start, or has no sample and is not live (a live event with no sample yet still has progress:
 * the strip). `everyMin` is `SAMPLE_EVERY_MIN` (0 = off: nothing is live), `windowMin`
 * SNAPSHOT_WINDOW_MIN, `windows` the event's stored windows (`progressWindows`). `manual`: a manual round
 * (D28), which the tick never reads, so no reading of it is due.
 */
export function eventProgressOf(
  rows: readonly ProgressRow[],
  { now, everyMin, windowMin, windows, manual, expected }: ProgressOptions & ProgressPlan,
): EventProgress | null {
  const read = readingsOf(rows);
  const { start } = read;
  const latest = read.samples.at(-1);
  if (!start) return null;
  const startDone = rows.some(
    (r) => r.phase === "before" && !isBetween(r) && r.status !== "running",
  );
  const end = rows.find((r) => r.phase === "after" && !isBetween(r));
  const ended = end !== undefined && !end.unfinished;
  const sinceAt = lastSlotAt(rows, start.at, now);
  const states = windows.map((w) => ({
    ...w,
    started: rows.some(
      (r) => r.phase === "before" && (r.window ?? 1) === w.n && r.status !== "running",
    ),
    ended: rows.some((r) => r.phase === "after" && (r.window ?? 1) === w.n),
  }));
  const next =
    startDone && !ended && !manual
      ? dueReading(now, everyMin, states, sinceAt, windowMin * 60_000)
      : null;
  const waits = { next, ...endWait(end, { now, windowMin, windows, manual, next }) };
  // Nothing to show before the first reading unless the event is live (the strip says when it comes) or its
  // End is missing, which the page says.
  if (!latest && !next && !waits.endRun && !waits.endMissing) return null;
  return {
    key: keyOfRows(rows),
    ...progressOf(start, read, waits, { now, everyMin, ended, expected }),
  };
}

/** The End's first run, whether the End is missing, and how an open page asks for it; `end`: the End's row,
 * finished or not. A manual round has no time for its End (D28), so one that nothing has run is not missing,
 * and its page asks only while its End is being read. */
function endWait(
  end: ProgressRow | undefined,
  {
    now,
    windowMin,
    windows,
    manual,
    next,
  }: {
    now: Date;
    windowMin: number;
    windows: readonly EventWindow[];
    manual: boolean;
    next: ReturnType<typeof dueReading>;
  },
): Pick<EventProgress, "endRun" | "endMissing" | "poll"> {
  const dueAt = windows.at(-1)?.afterAt;
  if (!dueAt || (end && !end.unfinished)) return { endRun: null, endMissing: false, poll: null };
  const endRun = firstRunOf(end, now);
  const over = !endRun && !manual && now.getTime() >= dueAt.getTime() + windowMin * 60_000;
  const endMissing = over || endRun === "stopped";
  const startedAt = endRun === "running" ? end?.startedAt : undefined;
  return {
    endRun,
    endMissing,
    poll: pollPlan(now, new Date(dueAt.getTime() + endWaitMs(windowMin)), {
      next,
      runOverAt: startedAt === undefined ? null : new Date(startedAt + RUN_STALE_AFTER_MS),
      endMissing: endMissing && !manual,
    }),
  };
}

/** `EventProgress.endRun` of an End that has not finished once. */
function firstRunOf(end: ProgressRow | undefined, now: Date): EventProgress["endRun"] {
  if (!end) return null;
  return isRunningNow(end, now) ? "running" : "stopped";
}

/** A run going now: one left running past RUN_STALE_AFTER_MS was killed (D43). */
const isRunningNow = (r: ProgressRow, now: Date) =>
  r.status === "running" && !runAbandoned({ ...r, startedAt: new Date(r.startedAt) }, now);

/**
 * For the schedule only: the latest slot that needs no more waiting. A slot's sample is tried once (INVARIANT
 * sample.once-per-slot), so one that failed or was killed is over as much as one that was read. Also the
 * Start's time (`startAt`), and a later window's Before (D160), so window 2's first slot is not late before
 * its first sample. What the figures are "as of" comes from usable readings only (`soFarOf`).
 */
function lastSlotAt(rows: readonly ProgressRow[], startAt: Date, now: Date): Date {
  const befores = rows
    .filter((r) => isBetween(r) && r.phase === "before" && r.status !== "running")
    .map((r) => r.finishedAt ?? r.startedAt);
  const slots = rows.flatMap((r) =>
    r.phase === "sample" && r.slotAt !== null && !isRunningNow(r, now) ? [r.slotAt] : [],
  );
  return new Date(Math.max(startAt.getTime(), ...befores, ...slots));
}

/**
 * Names the newest finished reading of the event, and changes with every run that finishes: a sample that
 * failed too (the next one is then due), an early End, an End run again. The same from the rows of one read
 * (here) and from its own query (`readingKey`).
 */
export function keyOfRows(rows: readonly ProgressRow[]): string | null {
  const done = rows
    .filter((r) => r.status !== "running")
    .map((r) => ({ at: r.finishedAt ?? r.startedAt, id: r.snapshotId }))
    .sort((a, b) => b.at - a.at || b.id - a.id)[0];
  return done ? `${done.id}-${done.at}` : null;
}

/** `keyOfRows` by itself, for a read that starts with it (item 7 of PR 945's review: read before any figure,
 * so a reading stored in between shows as new). Null for no such public event or no finished reading. */
export async function readingKey(db: Db, eventId: number): Promise<string | null> {
  const at = sql<Date>`coalesce(${snapshots.finishedAt}, ${snapshots.startedAt})`;
  const [row] = await db
    .select({ id: snapshots.id, finishedAt: snapshots.finishedAt, startedAt: snapshots.startedAt })
    .from(snapshots)
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(and(eq(snapshots.eventId, eventId), publicEvent, ne(snapshots.status, "running")))
    .orderBy(desc(at), desc(snapshots.id))
    .limit(1);
  return row ? `${row.id}-${(row.finishedAt ?? row.startedAt).getTime()}` : null;
}

interface ProgressOptions {
  now: Date;
  everyMin: number;
  windowMin: number;
}

/** How the public event is read: its windows in order (D160; none when it is not public), whether it is a
 * manual round (D28), and its alliances (`expectedAlliances`). */
export interface ProgressPlan {
  windows: readonly EventWindow[];
  manual: boolean;
  expected: readonly number[] | null;
}

export async function progressPlan(db: Db, eventId: number): Promise<ProgressPlan> {
  const [event] = await db
    .select({
      id: events.id,
      beforeAt: events.beforeAt,
      afterAt: events.afterAt,
      manual: events.manual,
    })
    .from(events)
    .where(and(eq(events.id, eventId), publicEvent));
  if (!event) return { windows: [], manual: false, expected: null };
  const [windows, lists] = await Promise.all([
    getEventWindows(db, event),
    expectedAlliances(db, [eventId]),
  ]);
  return { windows, manual: event.manual, expected: lists.get(eventId) ?? null };
}

/** `eventProgressOf` over a fresh read of the rows. */
export async function eventProgress(
  db: Db,
  eventId: number,
  options: ProgressOptions,
): Promise<EventProgress | null> {
  const plan = await progressPlan(db, eventId);
  return eventProgressOf(await progressRows(db, eventId), { ...options, ...plan });
}

/** The figures of the readings so far; the pulse and the standings are empty before the first one. */
function progressOf(
  start: Slice,
  read: ReturnType<typeof readingsOf>,
  {
    next,
    ...waits
  }: Pick<EventProgress, "endRun" | "endMissing" | "poll"> & {
    next: ReturnType<typeof dueReading>;
  },
  {
    now,
    everyMin,
    ended,
    expected,
  }: { now: Date; everyMin: number; ended: boolean; expected: readonly number[] | null },
): Omit<EventProgress, "key"> {
  return {
    live: next !== null,
    ended,
    ...waits,
    readings: read.samples.length,
    asOf: now,
    startAt: start.at,
    next: next && { at: next.at },
    overdue: next?.overdue ?? null,
    ...figuresOf(start, read, everyMin, expected),
    everyMin,
  };
}

/** The standings, the pulse and their totals at the newest reading; empty before the first sample. */
function figuresOf(
  start: Slice,
  read: ReturnType<typeof readingsOf>,
  everyMin: number,
  expected: readonly number[] | null,
) {
  const latest = read.samples.length > 0 ? read.readings.at(-1) : undefined;
  const { rank, total: killsTotal, pulse, noTotal, shares } = pulseOf(start, read, everyMin);
  const compared = pulse.filter((s) => s.kills !== null).length;
  return {
    latestAt: latest?.at ?? null,
    standings: rank,
    windows: latest?.window ?? 1,
    coverage: latest ? coverageOf(expected, comparedIn(rank)) : null,
    killsTotal,
    pulse,
    ...(noTotal && { noTotal }),
    ...(read.several && { several: true as const }),
    busiest:
      compared >= BUSIEST_MIN_INTERVALS ? busiestSpan(pulse, shares ? killsTotal : null) : null,
  };
}
