// One alliance's members at each reading of its newest scheduled event (D69, D163), for the officers' map:
// Start, the samples, End. Event rows only, never a daily roster. lib/private passes its WorkspaceAccess's
// own union id. Places never go to logs, analytics or AI.
import { and, desc, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";

import type { Db } from "../db";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { phaseSnapshot } from "./snapshots";
import { newestStartEnd, num } from "./workspace-rosters";

/** A member placed by a scheduled event's End read (issue 791, D163): their name, where it saw them, their
 * kills on both sides. */
export interface EndPlace {
  uid: number;
  name: string;
  x: number;
  y: number;
  /** Lifetime kills at the Start and End reads; null when that read has none (D15). */
  before: number | null;
  after: number | null;
}

/** The newest scheduled event's End read of one alliance, as the officers' map shows it (issue 791). */
export interface EventEndPlaces {
  at: Date;
  /** When the End read started. */
  endAt: Date;
  places: EndPlace[];
  /** Members of the End read with no place in it. */
  unplaced: number;
}

/** Only uid, x and y are read from a Start or End row's raw_json. */
const placesOf = sql<
  { uid: unknown; x: unknown; y: unknown }[]
>`coalesce((select jsonb_agg(jsonb_build_object('uid', m->'uid', 'x', m->'x', 'y', m->'y')) from jsonb_array_elements(${allianceSnapshots.rawJson}->'members') m), '[]'::jsonb)`;

/**
 * The alliance's newest public scheduled event since `since` whose Start and End rows are both fresh and
 * not failed: each End member's name, place on the map and kills on both sides; null when there
 * is none. Three statements, bounded by the date and by the two rows' ids (D149). `keep` drops events by
 * their time (the officers' map keeps KvKs only, #877).
 */
export async function eventEndPlaces(
  db: Db,
  unionId: number,
  since: Date,
  keep?: (at: Date) => boolean,
): Promise<EventEndPlaces | null> {
  const event = await newestStartEnd(db, unionId, since, keep);
  if (!event) return null;
  const { startId, endId } = event;
  const [kills, [raw]] = await Promise.all([
    db
      .select({
        id: memberSnapshots.allianceSnapshotId,
        uid: memberSnapshots.uid,
        name: memberSnapshots.name,
        kills: memberSnapshots.kills,
      })
      .from(memberSnapshots)
      .where(inArray(memberSnapshots.allianceSnapshotId, [startId, endId])),
    db.select({ members: placesOf }).from(allianceSnapshots).where(eq(allianceSnapshots.id, endId)),
  ]);
  const at = new Map(
    (raw?.members ?? []).flatMap((m) => {
      const [uid, x, y] = [num(m.uid), num(m.x), num(m.y)];
      return uid === null || x === null || y === null ? [] : [[uid, { x, y }] as const];
    }),
  );
  const start = new Map(kills.filter((k) => k.id === startId).map((k) => [k.uid, k.kills]));
  const end = kills.filter((k) => k.id === endId);
  const places = end.flatMap((k) => {
    const place = at.get(k.uid);
    return place
      ? [{ uid: k.uid, name: k.name, ...place, before: start.get(k.uid) ?? null, after: k.kills }]
      : [];
  });
  return { at: event.at, endAt: event.endAt, places, unplaced: end.length - places.length };
}

/** One member at one reading: a place is null when that read gave none. */
export interface ReadingMember {
  uid: number;
  name: string;
  x: number | null;
  y: number | null;
  /** Lifetime kills and might; null when the read sent none (D15). */
  kills: number | null;
  power: number | null;
}

/** A reading of the event. `members` is null when the alliance was not read then: no row at that slot, a
 * failed row or a stale one. */
export interface EventReading {
  kind: "start" | "sample" | "end";
  /** The Start's and End's read time; a sample's slot. */
  at: Date;
  members: ReadingMember[] | null;
}

export interface EventReadings {
  at: Date;
  /** The newest reading's time: the End's, once it is stored. */
  endAt: Date;
  /** Start, the samples in slot order, and the End once it is stored. */
  readings: EventReading[];
  /** While the event runs (no End stored yet): when its End is due. Null for a finished event. */
  live: { afterAt: Date } | null;
}

/** The Start's and End's members, per row id, with their places from that row's raw_json. */
async function startEndMembers(db: Db, ids: number[]): Promise<Map<number, ReadingMember[]>> {
  const [rows, raws] = await Promise.all([
    db
      .select({
        id: memberSnapshots.allianceSnapshotId,
        uid: memberSnapshots.uid,
        name: memberSnapshots.name,
        kills: memberSnapshots.kills,
        power: memberSnapshots.power,
      })
      .from(memberSnapshots)
      .where(inArray(memberSnapshots.allianceSnapshotId, ids)),
    db
      .select({ id: allianceSnapshots.id, members: placesOf })
      .from(allianceSnapshots)
      .where(inArray(allianceSnapshots.id, ids)),
  ]);
  return new Map(
    raws.map((raw) => {
      const at = new Map(raw.members.map((m) => [num(m.uid), { x: num(m.x), y: num(m.y) }]));
      const members = rows
        .filter((r) => r.id === raw.id)
        .map(({ id: _, ...m }) => ({ ...m, ...(at.get(m.uid) ?? { x: null, y: null }) }));
      return [raw.id, members] as const;
    }),
  );
}

/** The event's finished samples in slot order, each with this alliance's members by array position. */
async function sampleReadings(db: Db, eventId: number, unionId: number): Promise<EventReading[]> {
  const rows = await db
    .select({
      at: snapshots.slotAt,
      uids: allianceSnapshots.memberUids,
      names: allianceSnapshots.memberNames,
      x: allianceSnapshots.memberX,
      y: allianceSnapshots.memberY,
      power: allianceSnapshots.memberPower,
      kills: allianceSnapshots.memberKills,
    })
    .from(snapshots)
    // A failed or stale row does not join, so it reads as a slot with no row.
    .leftJoin(
      allianceSnapshots,
      and(
        eq(allianceSnapshots.snapshotId, snapshots.id),
        eq(allianceSnapshots.unionId, unionId),
        eq(allianceSnapshots.isFresh, true),
        isNull(allianceSnapshots.error),
      ),
    )
    .where(
      and(
        eq(snapshots.eventId, eventId),
        eq(snapshots.phase, "sample"),
        ne(snapshots.status, "running"),
      ),
    )
    .orderBy(snapshots.slotAt);
  return rows.map((s) => ({
    kind: "sample",
    at: s.at as Date,
    members:
      s.uids?.map((uid, i) => ({
        uid,
        name: s.names?.[i] ?? "",
        x: s.x?.[i] ?? null,
        y: s.y?.[i] ?? null,
        kills: s.kills?.[i] ?? null,
        power: s.power?.[i] ?? null,
      })) ?? null,
  }));
}

/**
 * The newest public scheduled event of the alliance that is running at `now`: its Start has finished, no End
 * has (a failed End also ends it), and its End is at most `endWaitMs` late. Unlike `newestStartEnd`, it needs
 * no usable row of the alliance: `startId` is null when its Start row is missing, failed or stale.
 */
async function runningEvent(
  db: Db,
  unionId: number,
  { now, endWaitMs }: { now: Date; endWaitMs: number },
  keep: (at: Date) => boolean,
) {
  const rows = await db
    .select({
      eventId: events.id,
      at: events.eventAtUtc,
      afterAt: events.afterAt,
      startAt: snapshots.startedAt,
      startId: allianceSnapshots.id,
    })
    .from(events)
    .innerJoin(
      snapshots,
      and(
        eq(snapshots.eventId, events.id),
        eq(snapshots.phase, "before"),
        ne(snapshots.status, "running"),
        phaseSnapshot,
      ),
    )
    .leftJoin(
      allianceSnapshots,
      and(
        eq(allianceSnapshots.snapshotId, snapshots.id),
        eq(allianceSnapshots.unionId, unionId),
        eq(allianceSnapshots.isFresh, true),
        isNull(allianceSnapshots.error),
      ),
    )
    .where(
      and(
        eq(events.manual, false),
        eq(events.isTest, false),
        ne(events.visibility, "admin"),
        gt(events.afterAt, new Date(now.getTime() - endWaitMs)),
        sql`${unionId} = any(${events.allianceIds})`,
        sql`not exists (select 1 from snapshots e where e.event_id = ${events.id} and e.phase = 'after'
          and not e.between_windows and e.status <> 'running')`,
      ),
    )
    .orderBy(desc(events.eventAtUtc));
  return rows.find((r) => keep(r.at)) ?? null;
}

/** The running event with no fresh End of the alliance yet, else the finished one `newestStartEnd` picks. */
async function pickEvent(
  db: Db,
  unionId: number,
  when: { since: Date; now: Date; endWaitMs: number },
  keep: (at: Date) => boolean,
) {
  const [finished, running] = await Promise.all([
    newestStartEnd(db, unionId, when.since, keep),
    runningEvent(db, unionId, when, keep),
  ]);
  if (running && running.eventId !== finished?.eventId)
    return { ...running, end: null, live: { afterAt: running.afterAt } };
  return finished && { ...finished, end: { id: finished.endId, at: finished.endAt }, live: null };
}

/**
 * The alliance's readings through its running event, else through its newest finished one; null when there
 * is neither. A fresh End already stored makes the event finished, also an early one. The two picks, then
 * three statements bounded to that event and this alliance (D149).
 */
export async function eventReadings(
  db: Db,
  unionId: number,
  when: { since: Date; now: Date; endWaitMs: number },
  keep: (at: Date) => boolean,
): Promise<EventReadings | null> {
  const event = await pickEvent(db, unionId, when, keep);
  if (!event) return null;
  const { at, eventId, startId, startAt, end, live } = event;
  const ids = [startId, end?.id].filter((id) => typeof id === "number");
  const [sides, samples] = await Promise.all([
    startEndMembers(db, ids),
    sampleReadings(db, eventId, unionId),
  ]);
  const start = startId === null ? undefined : sides.get(startId);
  const readings: EventReading[] = [
    { kind: "start", at: startAt, members: start ?? null },
    ...samples,
  ];
  if (end) readings.push({ kind: "end", at: end.at, members: sides.get(end.id) ?? null });
  return { at, endAt: readings.at(-1)?.at ?? startAt, readings, live };
}
