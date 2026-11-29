// Which windows of an event are missing or incomplete (D160 amendments 2026-11-28c and 2026-11-29b). A reading
// becomes missing when time passes, with no write that would clear a cache. So the rows here (`WindowReads`)
// hold no answer, and may be cached. The answer is worked out for each page or response, from a `now` taken
// before its read: a run that began in time is then always in what was read.
import { and, asc, count, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";

import { windowEndLimit } from "../collector-claim";
import { RUN_STALE_AFTER_MS, runAbandoned } from "../compute";
import type { Db } from "../db";
import type { EventWindow } from "../repo/events";
import { allianceSnapshots, events, eventWindows, snapshots } from "../schema";

/** An event's windows whose readings fall short; each left out when empty. */
export interface WindowGaps {
  /** Its Start or its End is lost: it has no alliance read fresh and can't be taken any more. No figure covers
   * the whole event. */
  missingWindows?: number[];
  /** A reading lacks some of the event's alliances, or its run was killed after it saved some or all of them. */
  partialWindows?: number[];
}

/** What `WindowGaps` is worked out from: the stored windows, and each Before and After that has a row. */
export interface WindowReads {
  windows: EventWindow[];
  rows: {
    window: number;
    phase: string;
    status: string;
    startedAt: Date;
    /** The event's alliances read fresh in it, and how many the event has. */
    read: number;
    listed: number;
  }[];
}

/** Each event with more than one stored window, as the claim counts them (`event.no-late-run`). An event with
 * one stored window or none has no limit, so nothing of it can be lost. `eventId`: only that event. */
export async function readWindows(db: Db, eventId?: number): Promise<Map<number, WindowReads>> {
  const several = db
    .select({ id: eventWindows.eventId })
    .from(eventWindows)
    .where(eventId === undefined ? undefined : eq(eventWindows.eventId, eventId))
    .groupBy(eventWindows.eventId)
    .having(gt(count(), 1));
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
      eventId: eventWindows.eventId,
      window: { n: eventWindows.n, beforeAt: eventWindows.beforeAt, afterAt: eventWindows.afterAt },
      phase: snapshots.phase,
      status: snapshots.status,
      startedAt: snapshots.startedAt,
      read: sql<number>`(${read})`.mapWith(Number),
      listed: sql<number>`cardinality(${events.allianceIds})`.mapWith(Number),
    })
    .from(eventWindows)
    .innerJoin(events, eq(events.id, eventWindows.eventId))
    .leftJoin(
      snapshots,
      and(
        eq(snapshots.eventId, eventWindows.eventId),
        eq(snapshots.windowN, eventWindows.n),
        ne(snapshots.phase, "sample"),
      ),
    )
    .where(inArray(eventWindows.eventId, several))
    .orderBy(asc(eventWindows.eventId), asc(eventWindows.n));
  const found = new Map<number, WindowReads>();
  for (const { eventId: id, window, phase, status, startedAt, read: n, listed } of rows) {
    const of = found.get(id) ?? { windows: [], rows: [] };
    found.set(id, of);
    if (of.windows.at(-1)?.n !== window.n) of.windows.push(window);
    if (phase && status && startedAt)
      of.rows.push({ window: window.n, phase, status, startedAt, read: n, listed });
  }
  return found;
}

/** The first moment a run of the reading can no longer begin: 1 ms after `event.no-late-run`'s last one, or
 * `event.after-in-own-window`'s limit if that is earlier. */
function closesAt(
  phase: "before" | "after",
  w: EventWindow,
  windows: readonly EventWindow[],
  windowMin: number,
): number {
  const due = phase === "before" ? w.beforeAt : w.afterAt;
  const limit = windowEndLimit(phase, w.n, windows)?.getTime() ?? Infinity;
  return Math.min(due.getTime() + windowMin * 60_000 + 1, limit);
}

/** Every reading of every window, with when it closes and its row. */
const readingsOf = ({ windows, rows }: WindowReads, windowMin: number) =>
  windows.flatMap((w, i) =>
    (["before", "after"] as const).map((phase) => ({
      n: w.n,
      closes: closesAt(phase, w, windows, windowMin),
      row: rows.find((r) => r.window === w.n && r.phase === phase),
      // On no page, so a gap in it counts at once.
      laterBefore: phase === "before" && w.n > 1,
      eventEnd: phase === "after" && i === windows.length - 1,
    })),
  );
type Reading = ReturnType<typeof readingsOf>[number];
type WindowRow = WindowReads["rows"][number];

/** Missing: the reading has closed, no live run holds it (INVARIANT run.stale-after-150s, as in the claim and
 * the status chips) and it has no alliance read fresh. */
const isMissing = ({ row, closes }: Reading, now: Date) =>
  now.getTime() >= closes &&
  (!row || (row.read === 0 && (row.status !== "running" || runAbandoned(row, now))));

/** A finished reading that lacks an alliance, from when it closes (`laterBefore`: at once). Not the event's
 * End, whose rows the pages show and mark. */
const isIncomplete = (row: WindowRow, { closes, laterBefore, eventEnd }: Reading, now: Date) =>
  row.read < row.listed && !eventEnd && (laterBefore || now.getTime() >= closes);

/** Incomplete, or interrupted: a closed reading whose run was killed after it saved an alliance, the event's
 * End too. Some readers use its rows and some leave out every run still `running`. */
const isPartial = (reading: Reading, now: Date) => {
  const { row, closes } = reading;
  if (!row || row.read === 0) return false;
  return row.status === "running"
    ? now.getTime() >= closes && runAbandoned(row, now)
    : isIncomplete(row, reading, now);
};

/** The windows that are missing or incomplete at `now`. `windowMin` is SNAPSHOT_WINDOW_MIN. */
export function gapsOf(reads: WindowReads, now: Date, windowMin: number): WindowGaps {
  const readings = readingsOf(reads, windowMin);
  const windowsWith = (has: (r: Reading, now: Date) => boolean) => [
    ...new Set(readings.filter((r) => has(r, now)).map((r) => r.n)),
  ];
  const missing = windowsWith(isMissing);
  const partial = windowsWith(isPartial).filter((n) => !missing.includes(n));
  return {
    ...(missing.length > 0 && { missingWindows: missing }),
    ...(partial.length > 0 && { partialWindows: partial }),
  };
}

/** Whether cached rows can't be trusted at `now`, so the view reads them again: a reading closed less than
 * 150 s ago, and either the rows show a gap or its run is still `running`. A run that began in time may be
 * missing from them (its row can be written late), and one they show as live may have ended. */
export const needsFreshRead = (reads: WindowReads, now: Date, windowMin: number): boolean => {
  const recent = readingsOf(reads, windowMin).filter(
    ({ closes }) => closes <= now.getTime() && now.getTime() < closes + RUN_STALE_AFTER_MS,
  );
  return (
    recent.some(({ row }) => row?.status === "running") ||
    (recent.length > 0 && Object.keys(gapsOf(reads, now, windowMin)).length > 0)
  );
};

/** The moments when time alone can change the answer: a reading closes, and 150 s later the last run that
 * could have begun in time stops being live. */
const changesOf = (reads: WindowReads, windowMin: number) =>
  readingsOf(reads, windowMin).flatMap(({ closes }) => [closes, closes + RUN_STALE_AFTER_MS]);

/** The newest of those moments up to `now`; 0 before the first. A killed run clears no cache, so rows read
 * before this moment may still be from before that run. */
export const lastChange = (reads: WindowReads, now: Date, windowMin: number): number =>
  Math.max(0, ...changesOf(reads, windowMin).filter((t) => t <= now.getTime()));

/** The next of those moments; null when none is left. */
function nextChange(reads: WindowReads, now: Date, windowMin: number): Date | null {
  const next = Math.min(...changesOf(reads, windowMin).filter((t) => t > now.getTime()));
  return Number.isFinite(next) ? new Date(next) : null;
}

/** An event with its gaps in place of the rows they come from, which are never served. */
export function withGaps<E extends { windowReads?: WindowReads | undefined }>(
  { windowReads: reads, ...event }: E,
  now: Date,
  windowMin: number,
): Omit<E, "windowReads"> & WindowGaps & { gapsChangeAt: Date | null } {
  return {
    ...event,
    ...(reads && gapsOf(reads, now, windowMin)),
    gapsChangeAt: reads ? nextChange(reads, now, windowMin) : null,
  };
}

/** The events API's shared cache time, and the longest an answer may take to reach that cache (Vercel's
 * default function limit): 5 minutes each. */
const SHARED_S = 300;

/** The events API's Cache-Control. Nothing clears that cache, so it never keeps an answer that could change
 * before the copy expires. */
export const gapsCacheControl = (events: { gapsChangeAt: Date | null }[], now: Date): string =>
  events.some(
    (e) => e.gapsChangeAt && e.gapsChangeAt.getTime() - now.getTime() <= 2 * SHARED_S * 1000,
  )
    ? "no-store"
    : `public, s-maxage=${SHARED_S}`;
