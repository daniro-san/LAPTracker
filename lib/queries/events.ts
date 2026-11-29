// Read models for GET /api/events and /api/events/[id]. Columns are listed one by one: raw_json and
// member rows are never selected, so no blocked roster key (plan §12.1) can reach a response.
// Test events (rehearsals) are not public (plan Phase 6): /admin reads them elsewhere.
import { and, asc, count, desc, eq, gt, inArray, isNull, lt, ne, sql } from "drizzle-orm";

import { runAbandoned } from "../compute";
import type { Db } from "../db";
import { allianceSnapshots, events, snapshots } from "../schema";
import { chainEvent, phaseColumn, phaseSnapshot, publicEvent } from "./visibility";

/**
 * The ids of an event's Befores and Afters between its windows (D160), from its non-sample rows, in the order
 * `windowedStart` takes them: window 1's After, window 2's Before, … up to the window of the event's End;
 * null where a row is missing. Empty while the event has no End or has one window.
 */
function betweenWindowIds(
  rows: readonly { id: number; phase: string; window: number; between: boolean }[],
): (number | null)[] {
  const end = rows.find((r) => r.phase === "after" && !r.between);
  return end ? betweenPairs(rows, 1, end.window).flat() : [];
}

/**
 * The one D160 pairing: for each window k from `from` to `to` − 1, window k's After and window k+1's Before
 * (the rows between windows), as `[after, before]` ids; null where a row is missing. Empty when `from` and
 * `to` are one window.
 */
export function betweenPairs(
  rows: readonly { id: number; phase: string; window: number; between: boolean }[],
  from: number,
  to: number,
): [number | null, number | null][] {
  const id = (window: number, phase: string) =>
    rows.find((r) => r.between && r.window === window && r.phase === phase)?.id ?? null;
  return Array.from({ length: Math.max(0, to - from) }, (_, i) => [
    id(from + i, "after"),
    id(from + i + 1, "before"),
  ]);
}

/** The event's rows between windows as `getEventDetail`'s `between` gives their ids (D160), for a reader
 * that has no event detail; none for a one-window event. */
export async function eventBetweenIds(db: Db, eventId: number): Promise<{ id: number | null }[]> {
  const rows = await db
    .select({
      id: snapshots.id,
      phase: snapshots.phase,
      window: snapshots.windowN,
      between: snapshots.betweenWindows,
    })
    .from(snapshots)
    .where(and(eq(snapshots.eventId, eventId), ne(snapshots.phase, "sample")));
  return betweenWindowIds(rows).map((id) => ({ id }));
}

/** An event's windows whose readings fall short (D160 amendment, 2026-11-28c); each left out when empty. */
export interface WindowGaps {
  /** No Start or no End with an alliance read fresh: no figure covers the whole event. */
  missingWindows?: number[];
  /** Both were read, but not for every alliance of the event: the changes of those alliances are blank. */
  partialWindows?: number[];
}

interface WindowRow {
  window: number;
  phase: string;
  /** The event's alliances read fresh in it, and how many the event has; 0 while it runs. */
  read: number;
  listed: number;
  running: boolean;
}

/** The windows before the newest one need both their Befores and Afters. The newest needs its Before: for the
 * changes once its After has run, and for every alliance from when it has run. The event's End is its own
 * newest After, whose rows the pages show and mark themselves. */
function gapsOf(rows: readonly WindowRow[]): WindowGaps {
  const newest = Math.max(...rows.map((r) => r.window));
  const row = (window: number, phase: string) =>
    rows.find((r) => r.window === window && r.phase === phase && !r.running);
  const [missing, partial]: [number[], number[]] = [[], []];
  for (let n = 1; n <= newest; n++) {
    const before = row(n, "before");
    const needed =
      n < newest ? [before, row(n, "after")] : before || row(n, "after") ? [before] : [];
    if (needed.some((r) => !r?.read)) {
      // The first window alone says nothing yet: its Start's own rows and status say what failed.
      if (newest > 1) missing.push(n);
    } else if (newest > 1 && needed.some((r) => r && r.read < r.listed)) partial.push(n);
  }
  return {
    ...(missing.length > 0 && { missingWindows: missing }),
    ...(partial.length > 0 && { partialWindows: partial }),
  };
}

/** Each event with several windows and its `WindowGaps`; none for a one-window event. `eventId`: only it. */
export async function windowGaps(db: Db, eventId?: number): Promise<Map<number, WindowGaps>> {
  const later = db
    .select({ id: snapshots.eventId })
    .from(snapshots)
    .where(gt(snapshots.windowN, 1));
  const read = db
    .select({ n: count() })
    .from(allianceSnapshots)
    .where(
      and(
        eq(allianceSnapshots.snapshotId, snapshots.id),
        eq(allianceSnapshots.isFresh, true),
        isNull(allianceSnapshots.error),
        sql`${allianceSnapshots.unionId} = any(${events.allianceIds})`,
      ),
    );
  const rows = await db
    .select({
      eventId: snapshots.eventId,
      window: snapshots.windowN,
      phase: snapshots.phase,
      read: sql<number>`(${read})`.mapWith(Number),
      listed: sql<number>`cardinality(${events.allianceIds})`.mapWith(Number),
      running: sql<boolean>`${snapshots.status} = 'running'`,
    })
    .from(snapshots)
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(
      and(
        eventId === undefined ? inArray(snapshots.eventId, later) : eq(snapshots.eventId, eventId),
        ne(snapshots.phase, "sample"),
      ),
    );
  return new Map(
    [...new Set(rows.map((r) => r.eventId))].map((id) => [
      id,
      gapsOf(rows.filter((r) => r.eventId === id)),
    ]),
  );
}

const snapshotColumns = {
  id: snapshots.id,
  eventId: snapshots.eventId,
  phase: phaseColumn,
  status: snapshots.status,
  startedAt: snapshots.startedAt,
  finishedAt: snapshots.finishedAt,
};

export async function listEvents(db: Db) {
  const rows = await db
    .select({
      id: events.id,
      name: events.name,
      eventAtUtc: events.eventAtUtc,
      afterAt: events.afterAt,
      isTest: events.isTest,
      manual: events.manual,
    })
    .from(events)
    .where(publicEvent)
    .orderBy(desc(events.eventAtUtc));
  const phases = rows.length
    ? await db
        .select(snapshotColumns)
        .from(snapshots)
        .where(
          and(
            inArray(
              snapshots.eventId,
              rows.map((e) => e.id),
            ),
            phaseSnapshot,
          ),
        )
    : [];
  const gaps = await windowGaps(db);
  return rows.map((e) => ({
    ...e,
    snapshots: phases.filter((s) => s.eventId === e.id).map(({ eventId: _, ...s }) => s),
    ...gaps.get(e.id),
  }));
}

export type EventSummary = Awaited<ReturnType<typeof listEvents>>[number];

/** How often the tick runs (.github/workflows/tick.yml: every 15 minutes). */
const TICK_EVERY_MS = 15 * 60_000;

/**
 * The event `/` shows, from `listEvents` (newest first; D28): the newest real event with a complete
 * snapshot whose End is done or still to come, else the newest event of any kind like that, else the
 * newest real event with a complete snapshot, else the newest event with one, else the newest real event,
 * else the newest. An upcoming event the tick created a day ahead has no data yet, so it does not take the
 * home page. An event whose End never came has no result, so the last finished one keeps the home page
 * (panel PD-3): its End failed or was left running past RUN_STALE_AFTER_MS, or no End row exists once the
 * tick's window for it (`windowMin`, SNAPSHOT_WINDOW_MIN, as `duePhases`) and one more tick have passed.
 */
export function homeEvent<
  E extends {
    manual: boolean;
    afterAt: Date;
    snapshots: Pick<EventSummary["snapshots"][number], "phase" | "status" | "startedAt">[];
  },
>(events: E[], now: Date, windowMin: number): E | undefined {
  const hasData = (e: E) => e.snapshots.some((s) => s.status === "complete");
  const endWaitMs = windowMin * 60_000 + TICK_EVERY_MS;
  const answered = (e: E) => {
    const end = e.snapshots.find((s) => s.phase === "after");
    if (!end) return now.getTime() < e.afterAt.getTime() + endWaitMs;
    if (end.status === "running") return !runAbandoned(end, now);
    return end.status === "complete" || end.status === "partial";
  };
  return (
    events.find((e) => !e.manual && hasData(e) && answered(e)) ??
    events.find((e) => hasData(e) && answered(e)) ??
    events.find((e) => !e.manual && hasData(e)) ??
    events.find(hasData) ??
    events.find((e) => !e.manual) ??
    events[0]
  );
}

/** Served alliance fields: §12.1's list plus the row's source and whether it failed. */
async function allianceRows(db: Db, snapshotIds: number[]) {
  if (snapshotIds.length === 0) return [];
  const rows = await db
    .select({
      snapshotId: allianceSnapshots.snapshotId,
      unionId: allianceSnapshots.unionId,
      tag: allianceSnapshots.tag,
      name: allianceSnapshots.name,
      badgeId: allianceSnapshots.badgeId,
      memberCount: allianceSnapshots.memberCount,
      totalPower: allianceSnapshots.totalPower,
      totalKills: allianceSnapshots.totalKills,
      powerBoard: allianceSnapshots.powerBoard,
      killsBoard: allianceSnapshots.killsBoard,
      serverRank: allianceSnapshots.serverRank,
      source: allianceSnapshots.source,
      sourceUpdatedAt: allianceSnapshots.sourceUpdatedAt,
      cached: allianceSnapshots.cached,
      isFresh: allianceSnapshots.isFresh,
      error: allianceSnapshots.error,
    })
    .from(allianceSnapshots)
    .where(inArray(allianceSnapshots.snapshotId, snapshotIds))
    .orderBy(asc(allianceSnapshots.unionId));
  return rows.map(({ error, ...row }) => ({ ...row, failed: error !== null }));
}

export async function getEventDetail(db: Db, eventId: number) {
  const [event] = await db
    .select({
      id: events.id,
      name: events.name,
      eventAtUtc: events.eventAtUtc,
      beforeAt: events.beforeAt,
      afterAt: events.afterAt,
      isTest: events.isTest,
      manual: events.manual,
    })
    .from(events)
    .where(and(eq(events.id, eventId), publicEvent));
  if (!event) return null;
  // One read of the Befores and Afters: the Start and End (`phaseSnapshot`) and the rows between windows.
  const read = await db
    .select({
      ...snapshotColumns,
      callsUsed: snapshots.callsUsed,
      quotaRemainingAfter: snapshots.quotaRemainingAfter,
      boardPulledAt: snapshots.boardPulledAt,
      durationMs: snapshots.durationMs,
      // One line: codes and counts only (plan §6); the chips show it.
      error: snapshots.error,
      window: snapshots.windowN,
      between: snapshots.betweenWindows,
    })
    .from(snapshots)
    .where(and(eq(snapshots.eventId, eventId), ne(snapshots.phase, "sample")));
  const phases = read.filter((r) => !r.between).map(({ window: _, between: __, ...s }) => s);
  const betweenIds = betweenWindowIds(read);
  const rows = await allianceRows(db, [
    ...phases.map((s) => s.id),
    ...betweenIds.filter((id) => id !== null),
  ]);
  const alliancesOf = (id: number | null) =>
    rows.filter((r) => r.snapshotId === id).map(({ snapshotId: _, ...r }) => r);
  return {
    ...event,
    snapshots: phases.map(({ eventId: _, ...s }) => ({ ...s, alliances: alliancesOf(s.id) })),
    // D160: the rows between windows, for the sum of the windows' changes (`windowedStartRows`); left out
    // for a one-window event, whose detail is as before.
    ...(betweenIds.length > 0 && {
      between: betweenIds.map((id) => ({ id, alliances: alliancesOf(id) })),
    }),
    ...(read.some((r) => r.window > 1) && (await windowGaps(db, eventId)).get(eventId)),
  };
}

/** One alliance's figures at an event's reference reading (the End, else the Start). */
export interface EventTotals {
  power: number | null;
  kills: number | null;
  members: number | null;
}

/**
 * The previous event before `event` that takes part in "since the previous event" (`chainEvent`, D28): its
 * day and each alliance's figures at its reference reading, the End when that was read fresh, else the
 * Start (Phase 5e). Only fresh rows with no error (INVARIANT freshness.no-stale-delta). Null for a manual
 * round, or when no earlier event has a reading (issue 473: the ledger's "since" line).
 */
export async function previousEventTotals(
  db: Db,
  event: { id: number; eventAtUtc: Date; manual: boolean },
): Promise<{ at: Date; rows: [number, EventTotals][] } | null> {
  if (event.manual) return null;
  const [previous] = await db
    .selectDistinct({ id: events.id, eventAtUtc: events.eventAtUtc })
    .from(events)
    .innerJoin(snapshots, eq(snapshots.eventId, events.id))
    .where(and(chainEvent, lt(events.eventAtUtc, event.eventAtUtc), phaseSnapshot))
    .orderBy(desc(events.eventAtUtc))
    .limit(1);
  if (!previous) return null;
  const rows = await db
    .select({
      unionId: allianceSnapshots.unionId,
      phase: phaseColumn,
      power: allianceSnapshots.totalPower,
      kills: allianceSnapshots.totalKills,
      members: allianceSnapshots.memberCount,
    })
    .from(allianceSnapshots)
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .where(
      and(
        eq(snapshots.eventId, previous.id),
        phaseSnapshot,
        eq(allianceSnapshots.isFresh, true),
        isNull(allianceSnapshots.error),
      ),
    );
  const picked = new Map<number, EventTotals & { phase: string }>();
  for (const r of rows) if (!picked.has(r.unionId) || r.phase === "after") picked.set(r.unionId, r);
  return {
    at: previous.eventAtUtc,
    rows: [...picked].map(([id, { power, kills, members }]) => [id, { power, kills, members }]),
  };
}
