// Fighting in the mud on the public event page (issue 1005, D163 amendment 2026-11-29c), per alliance and
// counts only, behind the `kvk-mud` flag (D91). The source is the event's 15-minute samples (D69) for every
// tracked alliance: their stored places (member_x, member_y, D163) and members, never a player read, so every
// alliance is counted the same way. Shown only once the event's End (the After of its last window) has
// finished as complete or partial (D163 28d–e). Whether a place is in the mud is decided in SQL
// (`inTheMudSql`), so no place leaves the database; member uids stay in this module to meet the kills step
// (`stepGainers`, D173), and the answer holds tags, times and counts only, which is all the public cache keeps.
import { sql } from "drizzle-orm";

import { KVK_EVENT_MIN } from "../../config/kvk-map";
import type { Db } from "../db";
import { D173_FIGURES_ON } from "../kills-switch";
import { inTheMudSql, MUD_SLOT_MS } from "../kvk-mud";
import { events } from "../schema";
import { stepGainers } from "./kills-steps";
import { publicEvent } from "./visibility";

export interface MudAlliance {
  unionId: number;
  tag: string | null;
  inMud: number;
  /** Members with a place outside the mud who gained kills from this sample to the next; null when that
   * step's kills are not known for this alliance. */
  outside: number | null;
}

export type PublicMud =
  /** The event's samples stored no place (before D170 and D163's arrays, e.g. 2026-11-28). */
  | { kind: "noPlaces" }
  | {
      kind: "counts";
      /** The samples where at least one alliance has a member in the mud, in time order, with every alliance
       * that has a usable row there. */
      readings: { at: Date; alliances: MudAlliance[] }[];
      /** Per alliance: its fight readings, those with at least one of its members in the mud. */
      fights: [unionId: number, m: number][];
    };

type Row = {
  slot: Date | string;
  union_id: string;
  tag: string | null;
  mud: string[];
  out: string[];
};

/** The public, non-manual event's war time, once its End has finished; else null. */
async function endedAt(db: Db, eventId: number): Promise<Date | null> {
  const { rows } = await db.execute<{ at: Date | string }>(sql`
    select ${events.eventAtUtc} as at from ${events}
    where ${events.id} = ${eventId} and ${publicEvent} and not ${events.manual}
      and exists (
        select from snapshots s where s.event_id = ${events.id} and s.phase = 'after'
          and not s.between_windows and s.status in ('complete', 'partial')
      )`);
  const at = rows[0]?.at;
  return at === undefined ? null : new Date(at);
}

/** Per finished sample in the event's window and usable row of a listed alliance: the uids in the mud and
 * the uids with a place outside it. */
async function sampleRows(db: Db, eventId: number, from: Date, to: Date): Promise<Row[]> {
  const mud = inTheMudSql(sql`u.px`, sql`u.py`);
  const { rows } = await db.execute<Row>(sql`
    select s.slot_at as slot, a.union_id::text as union_id, a.tag,
      coalesce(array_agg(u.uid::text) filter (where ${mud}), '{}') as mud,
      coalesce(array_agg(u.uid::text) filter (where not ${mud}), '{}') as out
    from snapshots s
    join events e on e.id = s.event_id
    join alliance_snapshots a on a.snapshot_id = s.id
    left join lateral unnest(a.member_uids, a.member_x, a.member_y) as u(uid, px, py)
      on u.uid is not null and u.px is not null and u.py is not null
    where s.event_id = ${eventId} and s.phase = 'sample' and s.status <> 'running'
      and s.slot_at >= ${from.toISOString()}::timestamptz and s.slot_at < ${to.toISOString()}::timestamptz
      and a.error is null and a.is_fresh and a.union_id = any(e.alliance_ids)
    group by s.slot_at, a.union_id, a.tag
    order by s.slot_at, a.union_id`);
  return rows;
}

/** The counts of one event; null while it is not shown (not public, manual, or its End not finished). */
export async function publicKvkMud(db: Db, eventId: number): Promise<PublicMud | null> {
  const from = await endedAt(db, eventId);
  if (!from) return null;
  const to = new Date(from.getTime() + KVK_EVENT_MIN * 60_000);
  const rows = await sampleRows(db, eventId, from, to);
  if (rows.every((r) => r.mud.length === 0 && r.out.length === 0)) return { kind: "noPlaces" };
  // D173's kills are read only once its switch is on (lib/kills-switch.ts): until then every step is unknown.
  const steps = (D173_FIGURES_ON && (await stepGainers(db, eventId, MUD_SLOT_MS))) || new Map();
  const bySlot = new Map<number, MudAlliance[]>();
  for (const r of rows) {
    const slot = new Date(r.slot).getTime();
    const unionId = Number(r.union_id);
    const gained = steps.get(slot)?.get(unionId);
    const outside = gained ? r.out.filter((uid) => gained.has(Number(uid))).length : null;
    const row = { unionId, tag: r.tag, inMud: r.mud.length, outside };
    bySlot.set(slot, [...(bySlot.get(slot) ?? []), row]);
  }
  const fights = new Map<number, number>();
  for (const a of [...bySlot.values()].flat())
    if (a.inMud > 0) fights.set(a.unionId, (fights.get(a.unionId) ?? 0) + 1);
  return {
    kind: "counts",
    readings: [...bySlot]
      .filter(([, alliances]) => alliances.some((a) => a.inMud > 0))
      .map(([slot, alliances]) => ({ at: new Date(slot), alliances })),
    fights: [...fights],
  };
}
