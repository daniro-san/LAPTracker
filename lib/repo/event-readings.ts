// One alliance's scheduled events and its members at each reading of one of them (D69, D163), for the
// officers' map: Start, the samples, End. Event rows only, never a daily roster. A place is the tracker's
// last known place for the member, not where they were at that reading (D163 amendment 2026-11-28f).
// lib/private passes its WorkspaceAccess's own union id. Places never go to logs, analytics or AI.
import { aliasedTable, and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import type { Db } from "../db";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { num } from "./workspace-rosters";

/** Only uid, x and y leave a Start's or End's stored answer. */
export const placesOf = sql<
  { uid: unknown; x: unknown; y: unknown }[]
>`coalesce((select jsonb_agg(jsonb_build_object('uid', m->'uid', 'x', m->'x', 'y', m->'y')) from jsonb_array_elements(${allianceSnapshots.rawJson}->'members') m), '[]'::jsonb)`;

/** A scheduled event the alliance is read for. */
export interface AllianceEvent {
  id: number;
  name: string;
  at: Date;
  /** When its End is due. */
  afterAt: Date;
  /** Its End (the last window's After, D160) has finished, also as failed. */
  endRan: boolean;
}

/**
 * The public scheduled events whose alliance list holds `unionId` and that have a finished Start, sample or
 * End, newest first: never a manual round, a test or an admin-only event (D28). It needs no usable row of
 * the alliance, so a KvK whose End failed or never ran stays. One row per event (about one a week).
 */
export async function allianceEvents(db: Db, unionId: number): Promise<AllianceEvent[]> {
  const end = aliasedTable(snapshots, "end_row");
  return db
    .select({
      id: events.id,
      name: events.name,
      at: events.eventAtUtc,
      afterAt: events.afterAt,
      endRan: sql<boolean>`${end.id} is not null`,
    })
    .from(events)
    .leftJoin(
      end,
      and(
        eq(end.eventId, events.id),
        eq(end.phase, "after"),
        eq(end.betweenWindows, false),
        ne(end.status, "running"),
      ),
    )
    .where(
      and(
        eq(events.manual, false),
        eq(events.isTest, false),
        ne(events.visibility, "admin"),
        sql`${unionId} = any(${events.allianceIds})`,
        sql`exists (select 1 from snapshots s where s.event_id = ${events.id}
          and s.status <> 'running' and not s.between_windows)`,
      ),
    )
    .orderBy(desc(events.eventAtUtc));
}

/** One member at one reading: a place is null when that read stored none. */
export interface ReadingMember {
  uid: number;
  name: string;
  x: number | null;
  y: number | null;
  /** Lifetime kills and might; null when the read sent none (D15). */
  kills: number | null;
  power: number | null;
}

/** When a reading was due and what its time is for one alliance. */
export interface ReadingTime {
  kind: "start" | "sample" | "end";
  /** A sample's slot; the event's before_at or after_at for its Start or End. It gives the reading its place
   * in the order and, for a sample, its key: a late or resumed run moves neither. */
  dueAt: Date;
  /** `source_updated_at`, the alliance's own: when the tracker last updated the alliance's data, at most 20
   * minutes before our call for a fresh row. Not our call's time, and never a place's. Null with no usable
   * row, or when the tracker sent no time. */
  readAt: Date | null;
  /** When the run ended: our call was made by then. A resumed run's is the resume's. */
  runEndedAt: Date | null;
  /** The alliance has a usable row: fresh and not failed. */
  usable: boolean;
}

/** A reading with its members; null when the alliance has no usable row. */
export interface EventReading extends ReadingTime {
  members: ReadingMember[] | null;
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

const KIND = { before: "start", sample: "sample", after: "end" } as const;
const ORDER = { start: 0, sample: 1, end: 2 } as const;

const TIME = {
  phase: snapshots.phase,
  slotAt: snapshots.slotAt,
  beforeAt: events.beforeAt,
  afterAt: events.afterAt,
  runEndedAt: snapshots.finishedAt,
  id: allianceSnapshots.id,
  readAt: allianceSnapshots.sourceUpdatedAt,
};
type TimeRow = {
  phase: keyof typeof KIND;
  slotAt: Date | null;
  beforeAt: Date;
  afterAt: Date;
  runEndedAt: Date | null;
  id: number | null;
  readAt: Date | null;
};

function timeOf(r: TimeRow): ReadingTime {
  const kind = KIND[r.phase];
  const due = { start: r.beforeAt, sample: r.slotAt as Date, end: r.afterAt };
  const { readAt, runEndedAt } = r;
  return { kind, dueAt: due[kind], readAt, runEndedAt, usable: r.id !== null };
}

/** The alliance's usable row: a failed or stale one does not join, so its reading reads as one with none. */
const usableRow = (unionId: number) =>
  and(
    eq(allianceSnapshots.snapshotId, snapshots.id),
    eq(allianceSnapshots.unionId, unionId),
    eq(allianceSnapshots.isFresh, true),
    isNull(allianceSnapshots.error),
  );

/** The event's finished Start, samples and End, never a Before or After between windows (D160). */
const finishedOf = (eventId: number) =>
  and(
    eq(snapshots.eventId, eventId),
    ne(snapshots.status, "running"),
    eq(snapshots.betweenWindows, false),
  );

/** Start, the samples in slot order, End; an End the alliance has no usable row in is left out. */
const inOrder = <T extends ReadingTime>(readings: T[]): T[] =>
  readings
    .filter((r) => r.kind !== "end" || r.usable)
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.dueAt.getTime() - b.dueAt.getTime());

/** The event's readings without a member: their times only (one small statement). */
export async function readingTimes(
  db: Db,
  unionId: number,
  eventId: number,
): Promise<ReadingTime[]> {
  const rows = await db
    .select(TIME)
    .from(snapshots)
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .leftJoin(allianceSnapshots, usableRow(unionId))
    .where(finishedOf(eventId));
  return inOrder(rows.map(timeOf));
}

// As text: Drizzle reads a null bigint element as 0, and a null stays null (D15).
const numberOf = (v: string | null | undefined) =>
  v === null || v === undefined ? null : Number(v);

/**
 * The event's finished readings of one alliance with every member. `eventId` comes from `allianceEvents`,
 * which holds the event rules. Three statements, each bounded to that event and this alliance (D149: the
 * snapshots by `snapshots_event_window_phase_unique` and `snapshots_event_slot_unique`). A sample's members
 * are its parallel arrays, matched to `member_uids` by position.
 */
export async function eventReadings(
  db: Db,
  unionId: number,
  eventId: number,
): Promise<EventReading[]> {
  const rows = await db
    .select({
      ...TIME,
      uids: allianceSnapshots.memberUids,
      names: allianceSnapshots.memberNames,
      x: allianceSnapshots.memberX,
      y: allianceSnapshots.memberY,
      power: sql<(string | null)[] | null>`${allianceSnapshots.memberPower}::text[]`,
      kills: sql<(string | null)[] | null>`${allianceSnapshots.memberKills}::text[]`,
    })
    .from(snapshots)
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .leftJoin(allianceSnapshots, usableRow(unionId))
    .where(finishedOf(eventId));
  const ids = rows.flatMap((r) => (r.phase !== "sample" && r.id !== null ? [r.id] : []));
  const sides = await startEndMembers(db, ids);
  const membersOf = (r: (typeof rows)[number]): ReadingMember[] | null => {
    if (r.id === null) return null;
    if (r.phase !== "sample") return sides.get(r.id) ?? [];
    return (r.uids ?? []).map((uid, i) => ({
      uid,
      name: r.names?.[i] ?? "",
      x: r.x?.[i] ?? null,
      y: r.y?.[i] ?? null,
      kills: numberOf(r.kills?.[i]),
      power: numberOf(r.power?.[i]),
    }));
  };
  return inOrder(rows.map((r) => ({ ...timeOf(r), members: membersOf(r) })));
}

/**
 * The same readings with one member only, picked in SQL (one statement): their element of each sample's
 * arrays, and their member row and place of the Start and End. `members` is empty where the alliance was
 * read and they were not in it.
 */
export async function memberReadings(
  db: Db,
  unionId: number,
  eventId: number,
  uid: number,
): Promise<EventReading[]> {
  const a = allianceSnapshots;
  const i = sql`array_position(${a.memberUids}, ${uid}::bigint)`;
  // A sample's own place is in its arrays: its stored answer is not opened.
  const place = (key: "x" | "y") =>
    sql<unknown>`case when ${snapshots.phase} = 'sample' then to_jsonb((${key === "x" ? a.memberX : a.memberY})[${i}]) else (select m->${sql.raw(`'${key}'`)} from jsonb_array_elements(${a.rawJson}->'members') m where m->'uid' = to_jsonb(${uid}::bigint) limit 1) end`;
  const rows = await db
    .select({
      ...TIME,
      found: sql<boolean>`case when ${snapshots.phase} = 'sample' then ${i} is not null else ${memberSnapshots.id} is not null end`,
      x: place("x"),
      y: place("y"),
      power: sql<
        string | null
      >`case when ${snapshots.phase} = 'sample' then (${a.memberPower})[${i}] else ${memberSnapshots.power} end::text`,
      kills: sql<
        string | null
      >`case when ${snapshots.phase} = 'sample' then (${a.memberKills})[${i}] else ${memberSnapshots.kills} end::text`,
    })
    .from(snapshots)
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .leftJoin(a, usableRow(unionId))
    .leftJoin(
      memberSnapshots,
      and(eq(memberSnapshots.allianceSnapshotId, a.id), eq(memberSnapshots.uid, uid)),
    )
    .where(finishedOf(eventId));
  return inOrder(
    rows.map((r) => {
      const { x, y, kills, power } = r;
      const figures = { x: num(x), y: num(y), kills: numberOf(kills), power: numberOf(power) };
      const members = r.found ? [{ uid, name: "", ...figures }] : [];
      return { ...timeOf(r), members: r.id === null ? null : members };
    }),
  );
}
