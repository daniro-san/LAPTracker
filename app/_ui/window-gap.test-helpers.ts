// Test-only: an invented event with two windows for the tests of D160 (issue 954). Each member gains
// 1 + 2 + 4 = 7 kills in window 1, 1,000 between the windows and 10 + 20 + 40 = 70 in window 2, and loses 2
// might per kill in the windows but gains 50,000 between them: a wrong sum says which period it counted.
import { eq, sql } from "drizzle-orm";

import { en } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { getAllianceDetail } from "@/lib/queries";
import { getEventPage } from "@/lib/queries/event-page";
import { eventPulses } from "@/lib/queries/fight-clock";
import { eventProgress, progressRows } from "@/lib/queries/live";
import { allianceSnapshots, events, eventWindows, memberSnapshots, snapshots } from "@/lib/schema";

import { canChange } from "./alliance-totals";
import { comparisonRows } from "./event-rows";
import { viewsOf } from "./member-views";

// Origin of the Curse: windows 00:00–00:45 and 12:15–13:15 ST, in UTC (server time is UTC−2).
export const utc = (hhmm: string) => new Date(`2026-12-05T${hhmm}:00Z`);
const READINGS = [
  { time: "02:00", phase: "before", window: 1, between: false, gained: 0 },
  { time: "02:15", phase: "sample", window: 1, between: false, gained: 1 },
  { time: "02:30", phase: "sample", window: 1, between: false, gained: 3 },
  { time: "02:45", phase: "after", window: 1, between: true, gained: 7 },
  { time: "14:15", phase: "before", window: 2, between: true, gained: 1007 },
  { time: "14:30", phase: "sample", window: 2, between: false, gained: 1017 },
  { time: "14:45", phase: "sample", window: 2, between: false, gained: 1037 },
  { time: "15:00", phase: "sample", window: 2, between: false, gained: 1077 },
  // The same data as the last sample, so the figures so far and the End's must agree.
  { time: "15:15", phase: "after", window: 2, between: false, gained: 1077 },
] as const;

export type Rosters = Record<number, number[]>;

/** Between the windows, 24 switches from alliance 2 to 1, 22 leaves and 23 joins with 5M lifetime kills. */
const rostersOf = (time: string): Rosters =>
  time < "14:00" ? { 1: [11, 12], 2: [21, 22, 24] } : { 1: [11, 12, 24], 2: [21, 23] };

export const killsOf = (uid: number, gained: number) =>
  (uid === 23 ? 5_000_000 : uid * 100) + gained;
const mightOf = (uid: number, gained: number) =>
  uid * 1_000_000 - 2 * gained + (gained >= 1007 ? 50_000 + 2000 : 0);

export interface Options {
  /** The newest reading stored. */
  upTo?: string;
  /** Readings never taken. */
  skip?: string[];
  /** `time:alliance`: a failed read. */
  failed?: string[];
  /** `time:alliance`: a stale read. */
  stale?: string[];
  /** The reading still running, and the alliances it has not read yet. */
  running?: { time: string; without: number[] };
  /** `time:uid`: kills not sent. */
  noKills?: string[];
  /** The event's alliance list, if not 1 and 2. */
  listed?: number[];
  /** Members who never gain kills. */
  idle?: number[];
  /** Window 1 alone: a one-window event, whose End is at 02:45, which can be stored beside the other. */
  oneWindow?: boolean;
  /** When the End ran, if not at its own time. */
  endAt?: string;
  rosters?: (time: string) => Rosters;
}

type Reading = Omit<(typeof READINGS)[number], "between"> & { between: boolean };

const sum = (xs: (number | null)[]) => xs.reduce<number>((t, x) => t + (x ?? 0), 0);

async function storeAlliance(
  db: Db,
  snapshotId: number,
  unionId: number,
  uids: number[],
  { time, phase, gained }: Reading,
  o: Options,
) {
  const failed = o.failed?.includes(`${time}:${unionId}`) === true;
  const kills = uids.map((u) =>
    o.noKills?.includes(`${time}:${u}`) ? null : killsOf(u, o.idle?.includes(u) ? 0 : gained),
  );
  const might = uids.map((u) => mightOf(u, gained));
  const [row] = await db
    .insert(allianceSnapshots)
    .values({
      snapshotId,
      unionId,
      tag: `T${unionId}`,
      source: "v1",
      isFresh: !failed && !o.stale?.includes(`${time}:${unionId}`),
      error: failed ? "v1 503" : null,
      memberCount: uids.length,
      ...(!failed && { totalKills: sum(kills), totalPower: sum(might) }),
      ...(phase === "sample" &&
        !failed && {
          memberUids: uids,
          memberNames: uids.map(String),
          memberKills: kills as number[],
          memberPower: might,
        }),
    })
    .returning({ id: allianceSnapshots.id });
  if (phase === "sample" || failed) return;
  await db.insert(memberSnapshots).values(
    uids.map((uid, i) => ({
      allianceSnapshotId: (row as { id: number }).id,
      uid,
      name: String(uid),
      power: might[i] ?? null,
      kills: kills[i] ?? null,
    })),
  );
}

/** One reading, with the alliances it has read. */
async function storeReading(db: Db, eventId: number, r: Reading, o: Options) {
  const ranAt = utc(r.time === "15:15" ? (o.endAt ?? r.time) : r.time);
  const unread = o.running?.time === r.time ? o.running.without : null;
  const [snap] = await db
    .insert(snapshots)
    .values({
      eventId,
      phase: r.phase,
      windowN: r.window,
      betweenWindows: r.between,
      slotAt: r.phase === "sample" ? utc(r.time) : null,
      startedAt: ranAt,
      finishedAt: unread ? null : ranAt,
      status: unread ? "running" : "complete",
    })
    .returning({ id: snapshots.id });
  for (const [union, uids] of Object.entries((o.rosters ?? rostersOf)(r.time)))
    if (!unread?.includes(Number(union)))
      await storeAlliance(db, (snap as { id: number }).id, Number(union), uids, r, o);
}

/** The event with its readings up to `upTo`; its id. */
export async function seedWindows(db: Db, o: Options = {}) {
  const end = o.oneWindow ? "02:45" : "15:15";
  const [ev] = await db
    .insert(events)
    .values({
      name: "Origin of the Curse 2026-12-05",
      eventAtUtc: utc(o.oneWindow ? "02:11" : "02:10"),
      allianceIds: o.listed ?? [1, 2],
      beforeAt: utc("02:00"),
      afterAt: utc(end),
    })
    .returning({ id: events.id });
  const eventId = (ev as { id: number }).id;
  const windows = [
    { eventId, n: 1, beforeAt: utc("02:00"), afterAt: utc("02:45") },
    { eventId, n: 2, beforeAt: utc("14:15"), afterAt: utc("15:15") },
  ];
  await db.insert(eventWindows).values(windows.slice(0, o.oneWindow ? 1 : 2));
  const stored = READINGS.filter((r) => r.time <= (o.upTo ?? end) && !o.skip?.includes(r.time));
  for (const r of stored)
    await storeReading(db, eventId, { ...r, between: r.between && !o.oneWindow }, o);
  return eventId;
}

/** Each stored reading's data gets its run's time, which the pages of one player and one alliance need. */
export const dateReadings = (db: Db) =>
  db.update(allianceSnapshots).set({
    sourceUpdatedAt: sql`(select s.started_at from snapshots s where s.id = ${allianceSnapshots.snapshotId})`,
  });

/** After `dateReadings`: a one-window event a week later, whose members have 1,234 more kills at each reading. */
export async function seedNextWeek(db: Db, o: Options = {}) {
  const id = await seedWindows(db, { rosters: still, ...o, oneWindow: true });
  await dateReadings(db);
  const own = sql`(select s.id from snapshots s where s.event_id = ${id})`;
  await db
    .update(events)
    .set({ eventAtUtc: sql`${events.eventAtUtc} + interval '7 days'` })
    .where(eq(events.id, id));
  await db
    .update(allianceSnapshots)
    .set({ sourceUpdatedAt: sql`${allianceSnapshots.sourceUpdatedAt} + interval '7 days'` })
    .where(sql`${allianceSnapshots.snapshotId} in ${own}`);
  await db
    .update(memberSnapshots)
    .set({ kills: sql`${memberSnapshots.kills} + 1234` })
    .where(
      sql`${memberSnapshots.allianceSnapshotId} in (select a.id from alliance_snapshots a where a.snapshot_id in ${own})`,
    );
  return id;
}

/** Alliance 1 is 11 and 12, alliance 2 is 21: nobody moves, so every view counts the same people. */
export const still = (): Rosters => ({ 1: [11, 12], 2: [21] });

/** The views' data, read as the pages do; `allianceOf` is alliance 1's page. */
export function viewsFor(db: () => Db) {
  const progressOf = (id: number, now: string) =>
    eventProgress(db(), id, { now: utc(now), everyMin: 15, windowMin: 45 });

  async function clockOf(id: number) {
    const [pulse] = await eventPulses(db(), [{ id, done: false }], {
      everyMin: 15,
      serverTz: "Etc/GMT+2",
      rowsOf: (eventId) => progressRows(db(), eventId),
    });
    return pulse;
  }

  async function pageOf(id: number) {
    const { page } = await getEventPage(db(), id, 45);
    if (!page) throw new Error("no event page");
    return page;
  }

  async function rowsOf(id: number) {
    const { detail, changes, names, ranks } = await pageOf(id);
    return comparisonRows(detail.snapshots, changes, names, ranks, en, detail.between);
  }

  async function allianceOf(id: number) {
    const detail = await getAllianceDetail(db(), id, 1);
    if (!detail) throw new Error("no alliance");
    return { detail, can: canChange(detail), views: viewsOf(detail) };
  }
  return { progressOf, clockOf, pageOf, rowsOf, allianceOf };
}
