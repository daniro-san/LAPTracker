// One alliance's scheduled events and its members at each reading of one of them (D69, D163), for the
// officers' map: Start, the samples, End. Event rows only, never a daily roster. A place is the tracker's
// last known place for the member, not where they were at that reading (D163 amendment 2026-11-28f).
// lib/private passes its WorkspaceAccess's own union id. Places never go to logs, analytics or AI.
import { aliasedTable, and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import type { Db } from "../db";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { phaseSnapshot } from "./snapshots";
import { num, placesOf } from "./workspace-rosters";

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

/** A reading of the event. `members` is null when the alliance was not read then: no row, a failed row or
 * a stale one. */
export interface EventReading {
  kind: "start" | "sample" | "end";
  /** When the tracker was read: the Start's and End's read time, a sample's slot. Never a place's time. */
  at: Date;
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

/**
 * The event's finished readings of one alliance: Start, the samples in slot order, End. An End the alliance
 * has no usable row in is left out. `eventId` comes from `allianceEvents`, which holds the event rules.
 * Three statements, each bounded to that event and this alliance (D149: the snapshots by
 * `snapshots_event_window_phase_unique` and `snapshots_event_slot_unique`). A sample's members are its
 * parallel arrays, matched to `member_uids` by position.
 */
export async function eventReadings(
  db: Db,
  unionId: number,
  eventId: number,
): Promise<EventReading[]> {
  const rows = await db
    .select({
      phase: snapshots.phase,
      slotAt: snapshots.slotAt,
      startedAt: snapshots.startedAt,
      id: allianceSnapshots.id,
      uids: allianceSnapshots.memberUids,
      names: allianceSnapshots.memberNames,
      x: allianceSnapshots.memberX,
      y: allianceSnapshots.memberY,
      power: allianceSnapshots.memberPower,
      kills: allianceSnapshots.memberKills,
    })
    .from(snapshots)
    // A failed or stale row does not join, so it reads as a reading with no row.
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
        ne(snapshots.status, "running"),
        sql`(${snapshots.phase} = 'sample' or ${phaseSnapshot})`,
      ),
    );
  const ids = rows.flatMap((r) => (r.phase !== "sample" && r.id !== null ? [r.id] : []));
  const sides = await startEndMembers(db, ids);
  return rows
    .map((r): EventReading => {
      const kind = KIND[r.phase];
      if (kind !== "sample")
        return { kind, at: r.startedAt, members: r.id === null ? null : (sides.get(r.id) ?? null) };
      const members = r.uids?.map((uid, i) => ({
        uid,
        name: r.names?.[i] ?? "",
        x: r.x?.[i] ?? null,
        y: r.y?.[i] ?? null,
        kills: r.kills?.[i] ?? null,
        power: r.power?.[i] ?? null,
      }));
      return { kind, at: r.slotAt as Date, members: members ?? null };
    })
    .filter((r) => r.kind !== "end" || r.members !== null)
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.at.getTime() - b.at.getTime());
}
