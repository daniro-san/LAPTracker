// Read models for GET /api/events and /api/events/[id]. Columns are listed one by one: raw_json and
// member rows are never selected, so no blocked roster key (plan §12.1) can reach a response.
// Test events (rehearsals) are not public (plan Phase 6): /admin reads them elsewhere.
import { and, asc, desc, eq, exists, inArray, isNull, lt, ne, not, sql } from "drizzle-orm";

import { runAbandoned } from "../compute";
import type { Db } from "../db";
import { allianceSnapshots, events, snapshots } from "../schema";
import {
  chainEvent,
  phaseColumn,
  phaseSnapshot,
  publicEvent,
  storedPhase,
  unfinishedEnd,
} from "./visibility";
import { readWindows, withGaps, type WindowReads } from "./window-gaps";
import { unknownKills, withKnownKills } from "./windows";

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
    .where(and(eq(snapshots.eventId, eventId), ne(snapshots.phase, "sample"), not(unfinishedEnd)));
  return betweenWindowIds(rows).map((id) => ({ id }));
}

const snapshotColumns = {
  id: snapshots.id,
  eventId: snapshots.eventId,
  phase: phaseColumn,
  status: snapshots.status,
  startedAt: snapshots.startedAt,
  finishedAt: snapshots.finishedAt,
};

/** The newest `n` public scheduled events (never a manual round, D28) whose End has been taken, newest first: an
 * End still running or with no usable row is not a result yet. The desk's recruit check (issue 974). One select. */
export const endedScheduledEvents = (db: Db, n: number) =>
  db
    .select({
      id: events.id,
      name: events.name,
      eventAtUtc: events.eventAtUtc,
      several: severalWindows(events.id),
    })
    .from(events)
    .where(
      and(
        publicEvent,
        eq(events.manual, false),
        exists(
          db
            .select({ id: snapshots.id })
            .from(snapshots)
            .where(
              and(
                eq(snapshots.eventId, events.id),
                eq(snapshots.phase, "after"),
                eq(snapshots.betweenWindows, false),
                ne(snapshots.status, "running"),
                not(unfinishedEnd),
              ),
            ),
        ),
      ),
    )
    .orderBy(desc(events.eventAtUtc))
    .limit(n);

/** The public events, newest first. `windowReads` (several windows only) is never shown or served: a page or
 * response takes `withGaps` of it, so this list can be cached. */
export async function listEvents(db: Db) {
  const rows = await db
    .select({
      id: events.id,
      name: events.name,
      eventAtUtc: events.eventAtUtc,
      afterAt: events.afterAt,
      isTest: events.isTest,
      manual: events.manual,
      // Where we fought (D174), as the owner set it on /admin; shown on a KvK only.
      side: events.side,
      foughtOnServer: events.foughtOnServer,
    })
    .from(events)
    .where(publicEvent)
    .orderBy(desc(events.eventAtUtc));
  const phases = rows.length
    ? await db
        .select({ ...snapshotColumns, unfinished: unfinishedEnd })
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
  const reads = await readWindows(db);
  return rows.map((e) => ({
    ...e,
    ...byEnd(phases.filter((s) => s.eventId === e.id)),
    ...(reads.has(e.id) && { windowReads: reads.get(e.id) as WindowReads }),
  }));
}

/** An End's first run while it has not finished (`unfinishedEnd`): its state only, never its rows. */
export interface EndRun {
  phase: "after";
  status: "running" | "complete" | "partial" | "failed";
  startedAt: Date;
  finishedAt: Date | null;
}

/** The phases that can be shown, and the End's unfinished run beside them. */
function byEnd<S extends Omit<EndRun, "phase"> & { eventId: number; unfinished: boolean }>(
  phases: readonly S[],
) {
  const run = phases.find((s) => s.unfinished);
  return {
    snapshots: phases.filter((s) => !s.unfinished).map(({ eventId: _, unfinished: __, ...s }) => s),
    ...(run && {
      endRun: {
        phase: "after",
        status: run.status,
        startedAt: run.startedAt,
        finishedAt: run.finishedAt,
      } satisfies EndRun,
    }),
  };
}

/** `listEvents` with each event's gaps at `now`, which is taken before the read. */
export const listEventsAt = async (db: Db, now: Date, windowMin: number) =>
  (await listEvents(db)).map((e) => withGaps(e, now, windowMin));

/** An event as a page or response gets it. */
export type ListedEvent = Awaited<ReturnType<typeof listEventsAt>>[number];

export type EventSummary = Awaited<ReturnType<typeof listEvents>>[number];

/** How often the tick runs (.github/workflows/tick.yml: every 15 minutes). */
const TICK_EVERY_MS = 15 * 60_000;

/** How long after its time an End is waited for: the tick's window for it (`windowMin`, SNAPSHOT_WINDOW_MIN,
 * as `duePhases`) and one more tick. */
export const endWaitMs = (windowMin: number) => windowMin * 60_000 + TICK_EVERY_MS;

/**
 * The event `/` shows, from `listEvents` (newest first; D28): the newest real event with a complete
 * snapshot whose End is done or still to come, else the newest event of any kind like that, else the
 * newest real event with a complete snapshot, else the newest event with one, else the newest real event,
 * else the newest. An upcoming event the tick created a day ahead has no data yet, so it does not take the
 * home page. An event whose End never came has no result, so the last finished one keeps the home page
 * (panel PD-3): a run again of its End was left running past RUN_STALE_AFTER_MS, or it has no End once the
 * wait for it is over (`endWaitMs`). An End that has not finished once counts as none (`unfinishedEnd`), so
 * after a failed or killed first run the event stays until then, with its figures so far (#931).
 */
export function homeEvent<
  E extends {
    manual: boolean;
    afterAt: Date;
    snapshots: Pick<EventSummary["snapshots"][number], "phase" | "status" | "startedAt">[];
  },
>(events: E[], now: Date, windowMin: number): E | undefined {
  const hasData = (e: E) => e.snapshots.some((s) => s.status === "complete");
  const answered = (e: E) => {
    const end = e.snapshots.find((s) => s.phase === "after");
    if (!end) return now.getTime() < e.afterAt.getTime() + endWaitMs(windowMin);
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

/** Whether the event is configured with several windows (D160), for a select on `events`. */
export const severalWindows = (eventId: number | typeof events.id) =>
  sql<boolean>`(select count(*) > 1 from event_windows w where w.event_id = ${eventId})`;

export async function getEventDetail(db: Db, eventId: number) {
  const [found] = await db
    .select({
      // Here, so a one-window event's detail needs no read of its windows.
      several: severalWindows(eventId),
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
  if (!found) return null;
  const { several, ...event } = found;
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
      unfinished: unfinishedEnd,
    })
    .from(snapshots)
    .where(and(eq(snapshots.eventId, eventId), ne(snapshots.phase, "sample")));
  const { snapshots: phases, ...end } = byEnd(
    read.filter((r) => !r.between).map(({ window: _, between: __, ...s }) => s),
  );
  const betweenIds = betweenWindowIds(read.filter((r) => !r.unfinished));
  const inner = betweenIds.filter((id) => id !== null);
  const [stored, fixes] = await Promise.all([
    allianceRows(db, [...phases.map((s) => s.id), ...inner]),
    unknownKills(db, inner.length > 0 ? [eventId] : []),
  ]);
  const rows = stored.map((r) => (inner.includes(r.snapshotId) ? withKnownKills(r, r, fixes) : r));
  const alliancesOf = (id: number | null) =>
    rows.filter((r) => r.snapshotId === id).map(({ snapshotId: _, ...r }) => r);
  return {
    ...event,
    ...end,
    ...(several && { several: true as const }),
    snapshots: phases.map((s) => ({ ...s, alliances: alliancesOf(s.id) })),
    // D160: the rows between windows, for the sum of the windows' changes (`windowedStartRows`), with their
    // kills as `unknownKills` corrects them, so never shown; left out for a one-window event.
    ...(betweenIds.length > 0 && {
      between: betweenIds.map((id) => ({ id, alliances: alliancesOf(id) })),
    }),
    // As in `listEvents`: never served.
    ...(several && { windowReads: (await readWindows(db, eventId)).get(eventId) }),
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
    .where(and(chainEvent, lt(events.eventAtUtc, event.eventAtUtc), storedPhase))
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
        storedPhase,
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
