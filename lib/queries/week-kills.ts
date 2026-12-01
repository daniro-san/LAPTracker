// Where a KvK week's kills came from (issue 919), for the public player and alliance pages: the newest
// finished KvK's week in four parts, each a gain between two stored readings (D173, lib/kills.ts):
// - rest: the previous Saturday's daily read to Friday's (Sunday to Friday);
// - reset: Friday's daily read to the KvK's Start (the reset night);
// - kvk: the Start to the End;
// - after: the End to the KvK Saturday's daily read.
// A part whose edge has no usable reading is unknown (null), never 0, and the week's total exists only when every
// part is known. Stored reads only: no upstream call. Fields served: kills gained, might change (a player's
// own), and the tracker times. raw_json and the map-place arrays are never read.
import { sql, type SQL } from "drizzle-orm";

import { addDays } from "../calendar-time";
import type { Db } from "../db";
import { gainTimes, killsBetween, type KillsReading, type KillsRow } from "../kills";
import { isKvkDay, serverDay, type ScheduleConfig } from "../schedule";
import { inOneState } from "./kills";

export const WEEK_PARTS = ["rest", "reset", "kvk", "after"] as const;
export type WeekPartName = (typeof WEEK_PARTS)[number];

export interface WeekPart {
  part: WeekPartName;
  /** Null: not known (no usable reading at an edge, or a value D173 can't use). */
  gain: number | null;
  /** A player's might change over the same two readings (issue 920); always null for an alliance. */
  might: number | null;
  /** The tracker times of a known gain, epoch ms; null without one. */
  fromAt: number | null;
  toAt: number | null;
}

export interface WeekKills {
  eventId: number;
  /** The KvK Saturday, server date. */
  day: string;
  parts: WeekPart[];
  /** The parts added up; null when one is not known. */
  total: number | null;
}

export type WeekOf = { unionId: number } | { uid: number };

type Members = KillsRow["members"];
type StoredRow = [
  unionId: number,
  at: number,
  tag: string | null,
  name: string | null,
  members: [number, string | null, number | null, number | null][],
];

/** Epoch ms, as lib/queries/kills-rows.ts reads the tracker's time. */
const ms = (column: string) => sql.raw(`floor(extract(epoch from ${column}) * 1000)::bigint`);

/** The newest public scheduled event with a finished End whose server day is a KvK's. One select. */
async function newestKvk(tx: Pick<Db, "execute">, cfg: Pick<ScheduleConfig, "SERVER_TZ">) {
  const { rows } = await tx.execute<{ id: number; at: string | Date }>(sql`
    select e.id, e.event_at_utc as at from events e
    where not e.is_test and e.visibility <> 'admin' and not e.manual
      and exists (select from snapshots s where s.event_id = e.id and s.phase = 'after'
        and not s.between_windows and s.status <> 'running')
    order by e.event_at_utc desc limit 4`);
  return rows
    .map((r) => ({ id: Number(r.id), day: serverDay(new Date(r.at), cfg) }))
    .find((r) => isKvkDay(r.day));
}

/** One select: the usable daily rosters of these days and the event's Start and End rows, for `who` only. */
async function storedRows(tx: Pick<Db, "execute">, eventId: number, days: string[], who: WeekOf) {
  const uid = "uid" in who ? who.uid : null;
  const unionId = "unionId" in who ? who.unionId : null;
  const own = (alias: string, member: SQL): SQL =>
    uid === null ? sql`${sql.raw(alias)}.union_id = ${unionId}` : member;
  const onlyUid = uid === null ? sql`` : sql`and u.uid = ${uid}`;
  const { rows } = await tx.execute<{ key: string; window: number; row: StoredRow }>(sql`
    select d.read_day::text as key, 1 as window, json_build_array(
      d.union_id, ${ms("d.source_updated_at")}, d.tag, d.name,
      (select coalesce(json_agg(json_build_array(u.uid, u.name, u.kills, u.might)), '[]'::json)
       from unnest(d.member_uids, d.member_names, d.member_kills, d.member_power)
         as u(uid, name, kills, might)
       where u.uid is not null ${onlyUid})
    ) as row
    from daily_rosters d
    where d.read_day = any(${`{${days.join(",")}}`}::date[])
      and d.is_fresh and d.error is null and d.member_count > 0 and d.source_updated_at is not null
      and ${own("d", sql`${uid} = any(d.member_uids)`)}
    union all
    select case s.phase when 'before' then 'start' else 'end' end, s.window_n, json_build_array(
      a.union_id, ${ms("a.source_updated_at")}, a.tag, a.name,
      (select coalesce(json_agg(json_build_array(u.uid, u.name, u.kills, u.power)), '[]'::json)
       from member_snapshots u where u.alliance_snapshot_id = a.id ${onlyUid})
    )
    from snapshots s
    join events e on e.id = s.event_id
    join alliance_snapshots a on a.snapshot_id = s.id
    where s.event_id = ${eventId} and s.phase in ('before', 'after') and not s.between_windows
      and s.status <> 'running' and a.error is null and a.is_fresh and a.source_updated_at is not null
      and a.union_id = any(e.alliance_ids)
      and ${own("a", sql`exists (select from member_snapshots m where m.alliance_snapshot_id = a.id and m.uid = ${uid})`)}`);
  return rows;
}

/** The reading a key names, or null without a usable row. Only a one-window event's End is the KvK's End. */
function readingOf(
  rows: Awaited<ReturnType<typeof storedRows>>,
  key: string,
): (KillsRow & { window: number })[] | null {
  const own = rows.filter((r) => r.key === key && r.window === 1);
  if (own.length === 0) return null;
  return own.map(({ window, row: [unionId, at, tag, name, members] }) => ({
    window,
    unionId,
    at: Number(at),
    tag,
    name,
    totalKills: null,
    members: members.map(([uid, n, kills, might]): Members[number] => ({
      uid,
      name: n ?? "",
      kills,
      might,
    })),
  }));
}

/** One part's figure: lib/kills.ts's gain between its two readings, as the only two of their own window. */
export function partOf(
  part: WeekPartName,
  from: KillsRow[] | null,
  to: KillsRow[] | null,
  who: WeekOf,
): WeekPart {
  const none: WeekPart = { part, gain: null, might: null, fromAt: null, toAt: null };
  if (!from || !to) return none;
  const readings: [KillsReading, KillsReading] = [
    { key: "start", window: 1, rows: from },
    { key: "end", window: 1, rows: to },
  ];
  const expected =
    "unionId" in who ? [who.unionId] : [...new Set([...from, ...to].map((r) => r.unionId))];
  const result = killsBetween({
    expected,
    labels: new Map(),
    from: readings[0],
    to: readings[1],
    nearby: [],
    complete: [],
    // With two readings, a member's own listings at both are their whole history (D173 point 2).
    history: new Map(),
  });
  if ("unionId" in who) {
    const a = result.alliances.find((x) => x.unionId === who.unionId);
    if (!a || a.gain === null) return none;
    return { part, gain: a.gain, might: null, fromAt: a.fromAt, toAt: a.toAt };
  }
  const m = result.members.find((x) => x.uid === who.uid);
  if (!m || m.gain === null) return none;
  return { part, gain: m.gain, might: m.might ?? null, ...gainTimes(result, m) };
}

/** The parts added up, only when every one is known: an unknown part is never counted as 0. */
export const weekTotal = (parts: readonly WeekPart[]): number | null =>
  parts.every((p) => p.gain !== null) ? parts.reduce((t, p) => t + (p.gain ?? 0), 0) : null;

/**
 * The newest finished KvK's week for one alliance or one player. Null when there is no such KvK. Two selects, in
 * one state of the database.
 */
export const weekKills = (
  db: Db,
  who: WeekOf,
  cfg: Pick<ScheduleConfig, "SERVER_TZ">,
): Promise<WeekKills | null> =>
  inOneState(db, async (tx) => {
    const kvk = await newestKvk(tx, cfg);
    if (!kvk) return null;
    const [week, friday] = [addDays(kvk.day, -7), addDays(kvk.day, -1)];
    const rows = await storedRows(tx, kvk.id, [week, friday, kvk.day], who);
    const at = (key: string) => readingOf(rows, key);
    const edges = [at(week), at(friday), at("start"), at("end"), at(kvk.day)];
    const parts = WEEK_PARTS.map((part, i) =>
      partOf(part, edges[i] ?? null, edges[i + 1] ?? null, who),
    );
    return { eventId: kvk.id, day: kvk.day, parts, total: weekTotal(parts) };
  });
