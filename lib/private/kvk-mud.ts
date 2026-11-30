// "Fighting in the mud" (issue 1005 phase 1, D163 amendment 2026-11-29): at each 15-minute reading of a
// KvK's war, whether a member's city stood within MUD_TILES of a castle-zone point, on any server (an
// opponent's castle is an attack, our own a defence). The source is the history[] rows of our own members'
// player reads (D132), each with its own observed_at: no new upstream call. Officers only, behind
// requireWorkspace, for the workspace's own alliance. x and y are read here and never leave this module: the
// view carries counts only. Never sorted, filtered, coloured or scored by; "not seen" never counts against
// anyone, and a member with no row at all is "no data", never 0 (D75).
import { sql } from "drizzle-orm";

import { CASTLE_ZONE, KVK_WAR_MIN, MUD_TILES } from "../../config/kvk-map";
import type { Db } from "../db";
import { slotOf } from "../schedule";

/** The readings' grid: every 15 minutes from the hour, as the event's samples (D69). */
export const MUD_SLOT_MIN = 15;
const SLOT_MS = MUD_SLOT_MIN * 60_000;
/** Player reads made from the war's start until this long after its end may hold its history rows. */
const READS_AFTER_MS = 7 * 86_400_000;

/** One history row: whose, when (observed_at) and where their city stood. Never leaves this module. */
export interface PlaceRow {
  uid: number;
  at: Date;
  x: number;
  y: number;
}

/** A member's line: in the mud at `n` of the war's readings, and not seen at `notSeen` of them. */
export interface MudLine {
  n: number;
  notSeen: number;
}

export interface KvkMud {
  /** The war: KVK_WAR_MIN from the KvK's war time. */
  from: Date;
  to: Date;
  /** M: the war's readings. */
  slots: number;
  /** Per reading, in time order: members in the mud, and members with a history row. */
  readings: { at: Date; inMud: number; seen: number }[];
  /** Per member with at least one row in the war; a member who is absent has no data. */
  members: Map<number, MudLine>;
}

/** Whether a city stands within MUD_TILES of a castle-zone point: the larger of |dx| and |dy|. */
export const inTheMud = (p: { x: number; y: number }) =>
  CASTLE_ZONE.some((c) => Math.max(Math.abs(p.x - c.x), Math.abs(p.y - c.y)) <= MUD_TILES);

/** The start of each reading of the war [from, to), on the 15-minute grid. */
export function warSlots(from: Date, to: Date): number[] {
  const slots: number[] = [];
  for (let t = slotOf(from, MUD_SLOT_MIN).getTime(); t < to.getTime(); t += SLOT_MS) slots.push(t);
  return slots;
}

/**
 * The counts of `uids` from their history rows: each row inside [from, to) goes to its 15-minute reading,
 * and the newest row per member and reading decides it. Rows of other uids or outside the war are ignored.
 */
export function kvkMudOf(
  rows: readonly PlaceRow[],
  uids: ReadonlySet<number>,
  from: Date,
  to: Date,
): KvkMud {
  const slots = warSlots(from, to);
  const newest = new Map<number, Map<number, PlaceRow>>();
  for (const r of rows) {
    const t = r.at.getTime();
    if (!uids.has(r.uid) || t < from.getTime() || t >= to.getTime()) continue;
    const slot = slotOf(r.at, MUD_SLOT_MIN).getTime();
    const bySlot = newest.get(r.uid) ?? new Map<number, PlaceRow>();
    const had = bySlot.get(slot);
    if (!had || had.at.getTime() < t) bySlot.set(slot, r);
    newest.set(r.uid, bySlot);
  }
  const members = new Map<number, MudLine>();
  for (const [uid, bySlot] of newest) {
    const n = [...bySlot.values()].filter(inTheMud).length;
    members.set(uid, { n, notSeen: slots.length - bySlot.size });
  }
  const readings = slots.map((slot) => {
    const seen = [...newest.values()].flatMap((bySlot) => bySlot.get(slot) ?? []);
    return { at: new Date(slot), inMud: seen.filter(inTheMud).length, seen: seen.length };
  });
  return { from, to, slots: slots.length, readings, members };
}

/**
 * The war's counts for the own alliance's `uids` at scheduled event `eventId`, KVK_WAR_MIN from its war
 * time (never its End's time, which can be later): its history rows from the
 * alliance's player reads made from the war's start until a week after its end. Only uid, observed_at, x and
 * y are taken from raw_json, in SQL, and only rows with numeric values inside the war (observed_at in epoch
 * seconds, as measured, D132). Null when the event is not found.
 */
export async function kvkMudView(
  db: Db,
  unionId: number,
  eventId: number,
  uids: readonly number[],
): Promise<KvkMud | null> {
  const event = await db.execute<{ from: string | Date }>(
    sql`select event_at_utc as "from" from events where id = ${eventId}`,
  );
  const w = event.rows[0];
  if (!w) return null;
  const from = new Date(w.from);
  const to = new Date(from.getTime() + KVK_WAR_MIN * 60_000);
  const rows =
    uids.length === 0
      ? { rows: [] }
      : await db.execute<{ uid: string; t: number; x: number; y: number }>(sql`
    select distinct r.uid::text as uid, (h->>'observed_at')::float8 as t,
      (h->>'x')::float8 as x, (h->>'y')::float8 as y
    from player_reads r
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(r.raw_json->'history') = 'array' then r.raw_json->'history' else '[]'::jsonb end
    ) h
    where r.union_id = ${unionId}
      and r.uid in (${sql.join(
        uids.map((u) => sql`${u}`),
        sql`, `,
      )})
      and r.read_at >= ${from.toISOString()}::timestamptz
      and r.read_at < ${new Date(to.getTime() + READS_AFTER_MS).toISOString()}::timestamptz
      and jsonb_typeof(h->'observed_at') = 'number'
      and jsonb_typeof(h->'x') = 'number' and jsonb_typeof(h->'y') = 'number'
      and (h->>'observed_at')::float8 >= ${from.getTime() / 1000}
      and (h->>'observed_at')::float8 < ${to.getTime() / 1000}`);
  const places = rows.rows.map((r) => ({
    uid: Number(r.uid),
    at: new Date(Number(r.t) * 1000),
    x: Number(r.x),
    y: Number(r.y),
  }));
  return kvkMudOf(places, new Set(uids), from, to);
}
