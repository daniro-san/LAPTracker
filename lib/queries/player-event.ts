// One player through one public event (issue: "How can you see that?", 2026-11-28): the player's might and
// kills at the event's Start, at each 15-minute sample (D69) and at its End, in time order. Only that
// player's values leave the database: the Start's and End's member row by uid, and from each sample the one
// element of the alliance row's arrays at the player's index (`array_position` on `member_uids`). Served
// member fields: might and kills only. `throughEvent` turns the readings into the page's lines.
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import { endReadAt } from "../compute";
import type { Db } from "../db";
import type { Place, PlayerStep } from "../kills";
import { D173_FIGURES_ON } from "../kills-switch";
import type { SnapshotPhase } from "../repo";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { slotKey } from "./kills-range";
import { betweenWindows, finishedRun, publicEvent, storedPhase } from "./visibility";

export interface PlayerEventReading {
  kind: SnapshotPhase;
  /** A sample's slot; the event's before_at for its Start; for its End, after_at or an early End's own time. */
  at: Date;
  /** Its event window (D160); absent in window 1. */
  window?: number;
  /** A later window's Before: that window's first change is measured from it, and it is never shown. */
  base?: true;
  /** False: the alliance had no usable row at this reading, or the player was not in it. */
  read: boolean;
  /** False: the game's data was older than 20 minutes when read; shown with no change (glossary). */
  isFresh: boolean;
  might: number | null;
  kills: number | null;
  /** D173 (`D173_FIGURES_ON`; absent while it is off): the End's earliest and latest tracker time of the player's
   * rows, shown in place of when the End was read (D173 point 5). */
  tracker?: Place;
}

const num = (v: string | null) => (v === null ? null : Number(v));

const inWindow = (window: number) => (window > 1 ? { window } : {});

/**
 * The player's readings through the public event, Start, samples by slot, then the End once it has finished
 * (none before: an End still ahead was not missed); a sample still running is left out. Of the Befores and
 * Afters between windows (D160) only the Befores are returned, as `base`, each before its window's samples.
 * With an End, a sample is read in the alliances of the player's Start and End. Without one, in every tracked
 * alliance: the player may have switched since the Start, or joined the event's alliances after it. Null
 * when the event is not public or the player is in none of these.
 */
export async function playerEventReadings(
  db: Db,
  eventId: number,
  uid: number,
): Promise<PlayerEventReading[] | null> {
  const event = await eventOf(db, eventId);
  if (!event) return null;
  const { end } = event;
  const [phases, bases] = await Promise.all([
    phaseRows(db, eventId, uid),
    baseRows(db, eventId, uid),
  ]);
  if (end && phases.length === 0) return null;
  const unionIds = end ? [...new Set(phases.map((p) => p.unionId))] : null;
  const samples = await sampleRows(db, eventId, uid, unionIds);
  if (phases.length === 0 && !samples.some((s) => s.found)) return null;
  const phase = (kind: "before" | "after", at: Date): PlayerEventReading => {
    const p = phases.find((r) => r.phase === kind);
    return {
      kind,
      at,
      read: p !== undefined,
      isFresh: p?.isFresh ?? false,
      might: num(p?.might ?? null),
      kills: num(p?.kills ?? null),
    };
  };
  const endRow = phases.find((p) => p.phase === "after");
  return [
    phase("before", event.beforeAt),
    ...[...basesOf(bases), ...bySlot(samples)].sort((a, b) => windowOf(a) - windowOf(b)),
    ...(end
      ? [
          {
            ...phase("after", endReadAt(event.afterAt, end, endRow?.readAt ?? null)),
            ...(end.window > 1 && { window: end.window }),
            ...trackerOf(phases),
          },
        ]
      : []),
  ];
}

/** D173: the tracker times of the player's End rows (`PlayerEventReading.tracker`); none without one, or while
 * `D173_FIGURES_ON` is off. */
function trackerOf(
  phases: readonly { phase: SnapshotPhase; readAt: Date | null }[],
): Pick<PlayerEventReading, "tracker"> {
  const ats = phases.flatMap((p) => (p.phase === "after" && p.readAt ? [p.readAt.getTime()] : []));
  if (!D173_FIGURES_ON || ats.length === 0) return {};
  return { tracker: [Math.min(...ats), Math.max(...ats)] };
}

/** The samples as readings, one per slot. Two rows of one slot (the player in both alliances' reads): the
 * first. */
function bySlot(samples: Awaited<ReturnType<typeof sampleRows>>): PlayerEventReading[] {
  const slots = new Map<number, PlayerEventReading>();
  for (const s of samples) {
    const at = s.at as Date;
    if (slots.get(at.getTime())?.read) continue;
    slots.set(at.getTime(), {
      kind: "sample",
      at,
      ...inWindow(s.window),
      read: s.found,
      isFresh: s.isFresh ?? false,
      might: num(s.might),
      kills: num(s.kills),
      ...(s.window > 1 && { window: s.window }),
    });
  }
  return [...slots.values()];
}

/** The player's rows at the Befores between windows (D160); two of one Before: the first. */
const baseRows = (db: Db, eventId: number, uid: number) =>
  db
    .select({
      window: snapshots.windowN,
      startedAt: snapshots.startedAt,
      isFresh: allianceSnapshots.isFresh,
      might: sql<string | null>`${memberSnapshots.power}::text`,
      kills: sql<string | null>`${memberSnapshots.kills}::text`,
    })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .where(
      and(
        eq(snapshots.eventId, eventId),
        betweenWindows,
        eq(snapshots.phase, "before"),
        ne(snapshots.status, "running"),
        isNull(allianceSnapshots.error),
        eq(memberSnapshots.uid, uid),
      ),
    )
    .orderBy(asc(allianceSnapshots.id));

const basesOf = (rows: Awaited<ReturnType<typeof baseRows>>) =>
  rows
    .filter((r, i) => rows.findIndex((x) => x.window === r.window) === i)
    .map((r): PlayerEventReading => ({
      kind: "before",
      at: r.startedAt,
      ...inWindow(r.window),
      base: true,
      read: true,
      isFresh: r.isFresh,
      might: num(r.might),
      kills: num(r.kills),
    }));

/** The public event's times, with its End once that has finished (a run again keeps it). */
async function eventOf(db: Db, eventId: number) {
  const [event] = await db
    .select({
      beforeAt: events.beforeAt,
      afterAt: events.afterAt,
      end: {
        startedAt: snapshots.startedAt,
        finishedAt: snapshots.finishedAt,
        window: snapshots.windowN,
      },
    })
    .from(events)
    .leftJoin(
      snapshots,
      and(eq(snapshots.eventId, events.id), storedPhase, eq(snapshots.phase, "after")),
    )
    .where(and(eq(events.id, eventId), publicEvent));
  return event;
}

/** The player's member rows at the event's Start and End. */
const phaseRows = (db: Db, eventId: number, uid: number) =>
  db
    .select({
      phase: snapshots.phase,
      unionId: allianceSnapshots.unionId,
      isFresh: allianceSnapshots.isFresh,
      readAt: allianceSnapshots.sourceUpdatedAt,
      might: sql<string | null>`${memberSnapshots.power}::text`,
      kills: sql<string | null>`${memberSnapshots.kills}::text`,
    })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .where(
      and(
        eq(snapshots.eventId, eventId),
        storedPhase,
        finishedRun,
        isNull(allianceSnapshots.error),
        eq(memberSnapshots.uid, uid),
      ),
    )
    .orderBy(asc(allianceSnapshots.id));

/** Each finished sample of the event, with the player's element of these alliances' arrays (null: every
 * alliance's; none: not read). */
function sampleRows(db: Db, eventId: number, uid: number, unionIds: number[] | null) {
  const i = sql`array_position(${allianceSnapshots.memberUids}, ${uid}::bigint)`;
  return db
    .select({
      at: snapshots.slotAt,
      window: snapshots.windowN,
      // As text: Drizzle reads a null bigint element as 0, and a null stays null (D15).
      might: sql<string | null>`((${allianceSnapshots.memberPower})[${i}])::text`,
      kills: sql<string | null>`((${allianceSnapshots.memberKills})[${i}])::text`,
      isFresh: allianceSnapshots.isFresh,
      found: sql<boolean>`${allianceSnapshots.id} is not null`,
    })
    .from(snapshots)
    .leftJoin(
      allianceSnapshots,
      and(
        eq(allianceSnapshots.snapshotId, snapshots.id),
        unionIds === null ? undefined : inArray(allianceSnapshots.unionId, unionIds),
        isNull(allianceSnapshots.error),
        sql`${i} is not null`,
      ),
    )
    .where(
      and(
        eq(snapshots.eventId, eventId),
        eq(snapshots.phase, "sample"),
        ne(snapshots.status, "running"),
      ),
    )
    .orderBy(
      asc(snapshots.slotAt),
      // A player who switched can still be listed by the old alliance's stale read: the fresh one is first.
      ...(unionIds === null ? [desc(allianceSnapshots.isFresh)] : []),
      asc(allianceSnapshots.id),
    );
}

/** A reading on the page, with its change from the previous fresh reading; null where either is missing. */
export interface ThroughReading extends PlayerEventReading {
  dMight: number | null;
  dKills: number | null;
  /** When the reading the changes are measured from was taken; null with no change. */
  since: Date | null;
  /** D173: the kills change is a known gain from an earlier reading than `since` (readings between had none):
   * that reading's time. */
  killsSince?: Date;
  /** D173: the two readings of the kills change list the player in different alliances. */
  switched?: true;
}

/** A line of "Through the event": a reading, or a run of readings with no change or not read. */
export type ThroughLine =
  | { kind: "reading"; reading: ThroughReading }
  | { kind: "still" | "missing"; from: Date; to: Date; n: number };

const windowOf = (r: PlayerEventReading | null) => r?.window ?? 1;

const diff = (a: number | null, b: number | null | undefined) =>
  a === null || b === null || b === undefined ? null : a - b;

/** The reading with its change from `prev`; no change when it is not `usable` (not read, or stale). */
const withChange = (
  r: PlayerEventReading,
  prev: PlayerEventReading | null,
  usable: boolean,
): ThroughReading => ({
  ...r,
  dMight: usable ? diff(r.might, prev?.might) : null,
  dKills: usable ? diff(r.kills, prev?.kills) : null,
  since: usable ? (prev?.at ?? null) : null,
});

/** The reading's key in lib/kills.ts (lib/queries/kills-rows.ts): `start`, a later window's `w2-start`, a
 * sample's slot, or `end`. */
const keyOf = (r: PlayerEventReading) =>
  r.base
    ? `w${windowOf(r)}-start`
    : r.kind === "before"
      ? "start"
      : r.kind === "after"
        ? "end"
        : slotKey(r.at);

/** D173 (issue 929): the kills change is the player's known gain ending at this reading (`PlayerStep`), with
 * the time it starts at when that is not `from`'s, and whether they changed alliance; undefined `steps` keeps
 * today's. */
function withStep(
  reading: ThroughReading,
  from: PlayerEventReading | null,
  steps: readonly PlayerStep[] | undefined,
  readings: readonly PlayerEventReading[],
): ThroughReading {
  if (!steps) return reading;
  const step = steps.find((s) => s.to === keyOf(reading));
  const rest = { ...reading, dKills: step?.gain ?? null };
  if (!step) return rest;
  const start = readings.find((r) => keyOf(r) === step.from);
  const apart = start !== undefined && start !== from;
  return {
    ...rest,
    ...(apart && { killsSince: start.at }),
    ...(step.switched && { switched: true }),
  };
}

/**
 * The readings as lines: each change from the previous fresh reading of the same event window, or from its
 * `base` (D160), with every run of readings of one window that changed nothing (both figures 0) and every
 * run not read folded into one line. The Start and the End are always their own line, so the figures they
 * anchor are always shown. `steps`: D173's kills gains (`playerEventSteps`); undefined keeps today's.
 */
export function throughEvent(
  readings: readonly PlayerEventReading[],
  steps?: readonly PlayerStep[],
): ThroughLine[] {
  const lines: ThroughLine[] = [];
  let prev: PlayerEventReading | null = null;
  let window = 1;
  for (const r of readings) {
    const usable = r.read && r.isFresh;
    const from: PlayerEventReading | null = windowOf(prev) === windowOf(r) ? prev : null;
    if (usable) prev = r;
    if (r.base) continue;
    const reading = withStep(withChange(r, usable ? from : null, usable), from, steps, readings);
    const fold = foldOf(reading);
    const last = lines.at(-1);
    const apart = windowOf(r) !== window;
    window = windowOf(r);
    if (fold && last?.kind === fold && !apart) {
      last.to = r.at;
      last.n += 1;
    } else if (fold) lines.push({ kind: fold, from: r.at, to: r.at, n: 1 });
    else lines.push({ kind: "reading", reading });
  }
  return lines;
}

/** A sample not read, or one that changed neither figure, folds into its run; the Start and End never do. */
function foldOf(r: ThroughReading): "still" | "missing" | null {
  if (r.kind !== "sample") return null;
  if (!r.read) return "missing";
  return r.dMight === 0 && r.dKills === 0 ? "still" : null;
}
