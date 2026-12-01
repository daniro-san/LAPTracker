// "Fighting in the mud" (issue 1005 phase 1, D163 amendment 2026-11-29): at each 15-minute reading of a
// KvK event (12:00–16:00 ST), whether a member's city stood inside the mud's square (MUD), on any server (an
// opponent's castle is an attack, our own a defence). The source is the history[] rows of our own members'
// player reads (D132), each with its own observed_at: no new upstream call. Officers only, behind
// requireWorkspace, for the workspace's own alliance. x and y are read here and never leave this module: the
// debrief's view carries counts and, per reading, the uids behind them (issue 1114), never a place; per member it
// also counts where the city stood at the fight readings, by named area only (`cityPlace`: near a turret, by the
// castle's wall, in the mud or outside, NEAR_TILES; issue 1005, 2026-12-01); the map's places at one fight reading (`mudPlacesAt`) carry x and y to
// the desk map only, as its other places (D163 amendment 2026-11-29b), and so do one member's rows through the
// event (`memberHistory`, issue 972), each with its server and observed_at, and their trail (`trailOf`, issue
// 1044). Per reading it also counts the members
// who gained kills in that 15-minute step (D173's known gains, `stepGainers`): outside the mud with a known
// place, or with no place row there. A fight reading is one where at least one member with data is in the mud; a
// member's line counts only those. A member who has already left while others are still in the mud counts as
// not in the mud at that reading; a reading with nobody in the mud counts for no one. Never sorted, filtered, coloured or scored by; "not seen" never counts against
// anyone, and a member with no row at all is "no data", never 0 (D75).
import { sql } from "drizzle-orm";

import { CASTLE_ZONE, KVK_EVENT_MIN, NEAR_TILES } from "../../config/kvk-map";
import type { Db } from "../db";
import { inTheMud, MUD_SLOT_MIN, MUD_SLOT_MS, tilesFrom } from "../kvk-mud";
import { shownStepGainers } from "../queries/kills-steps";
import { slotOf } from "../schedule";
import { fill } from "../words";
import type { WorkspaceDictionary } from "./dictionary";
import { CASTLE_SQUARE, SPOT } from "./map-plan-rules";

export { inTheMud, MUD_SLOT_MIN };
/** Player reads made from the war's start until this long after its end may hold its history rows. */
const READS_AFTER_MS = 7 * 86_400_000;

/** One history row: whose, when (observed_at) and where their city stood. Never leaves this module. */
export interface PlaceRow {
  uid: number;
  at: Date;
  x: number;
  y: number;
}

/** Where a city stood at a reading (issue 1005, 2026-12-01), in the order the debrief lists them: by the
 * castle's wall, near one of its turrets (the game's names), elsewhere in the mud, or outside it. */
export const CITY_PLACES = ["wall", "north", "east", "south", "west", "mud", "outside"] as const;
export type CityPlace = (typeof CITY_PLACES)[number];

/** The turrets by their game name, with their 3 × 3 footprints. */
const TURRETS = CASTLE_ZONE.slice(1).map((t) => ({
  place: t.name.split(" ")[0] as CityPlace,
  x: { lo: t.x - SPOT, hi: t.x + SPOT },
  y: { lo: t.y - SPOT, hi: t.y + SPOT },
}));

/** Where a city stood: near a turret when within NEAR_TILES of its footprint (never two, they are 15 tiles
 * apart), else by the castle's wall within NEAR_TILES of its square, else in the mud or outside it. */
export function cityPlace(p: { x: number; y: number }): CityPlace {
  const turret = TURRETS.find((t) => tilesFrom(p, t.x, t.y) <= NEAR_TILES);
  if (turret) return turret.place;
  if (tilesFrom(p, CASTLE_SQUARE) <= NEAR_TILES) return "wall";
  return inTheMud(p) ? "mud" : "outside";
}

/** A member's line: in the mud at `n` of the fight readings, not seen at `notSeen` of them, and where the
 * city stood at the others (`places`, by place; a place never seen is left out). */
export interface MudLine {
  n: number;
  notSeen: number;
  places: Partial<Record<CityPlace, number>>;
}

/** The own members behind a reading's counts, by uid (issue 1114): in the mud, fighting outside and
 * fighting with no place; the last two are empty when the step's kills are not known. */
export interface MudWho {
  inMud: number[];
  outside: number[];
  unknownPlace: number[];
}

export interface MudReading {
  at: Date;
  inMud: number;
  seen: number;
  fight: boolean;
  outside: number | null;
  unknownPlace: number | null;
  who: MudWho;
}

/** By a reading's slot (epoch ms): the own alliance's members who gained kills in the step from it. */
export type SlotGainers = ReadonlyMap<number, ReadonlySet<number>>;

export interface KvkMud {
  /** The event: KVK_EVENT_MIN from the KvK's war time. */
  from: Date;
  to: Date;
  /** M: the fight readings, those with at least one member in the mud; 0 when no fight is seen. */
  fights: number;
  /** Per reading of the event, in time order: members in the mud, members with a history row, whether it is
   * a fight reading, and the members who gained kills in the step from it to the next reading: with a known
   * place outside the mud (`outside`), or with no row there (`unknownPlace`); both null when that step's
   * kills are not known (a sample missing). */
  readings: MudReading[];
  /** Per member with at least one row in the event; a member who is absent has no data. */
  members: Map<number, MudLine>;
}

/** A member's line: no row at all is no data; with no fight reading, no fight is seen (never "0 of 0"). */
export function mudLine(line: MudLine | null, fights: number, t: WorkspaceDictionary): string {
  if (!line) return t["debrief.mud.nodata"];
  if (fights === 0) return t["debrief.mud.nofight.member"];
  return fill(t["debrief.mud.member"], { n: line.n, m: fights, k: line.notSeen });
}

/** Where a member's city stood at the fight readings it was seen, in CITY_PLACES' order (never by count);
 * null with no place seen. */
export function placeLine(line: MudLine | null, t: WorkspaceDictionary): string | null {
  const parts = CITY_PLACES.flatMap((p) => {
    const n = line?.places[p];
    return n ? [fill(t[`debrief.place.${p}`], { n })] : [];
  });
  return parts.length > 0 ? fill(t["debrief.place.member"], { places: parts.join(" · ") }) : null;
}

/** The start of each reading of the event [from, to), on the 15-minute grid. */
export function eventSlots(from: Date, to: Date): number[] {
  const slots: number[] = [];
  for (let t = slotOf(from, MUD_SLOT_MIN).getTime(); t < to.getTime(); t += MUD_SLOT_MS)
    slots.push(t);
  return slots;
}

/** Each member's newest row per 15-minute reading, by uid then by the reading's start (epoch ms): the row
 * that decides the reading. */
function newestBySlot<T extends PlaceRow>(rows: readonly T[]): Map<number, Map<number, T>> {
  const newest = new Map<number, Map<number, T>>();
  for (const r of rows) {
    const slot = slotOf(r.at, MUD_SLOT_MIN).getTime();
    const bySlot = newest.get(r.uid) ?? new Map<number, T>();
    const had = bySlot.get(slot);
    if (!had || had.at < r.at) bySlot.set(slot, r);
    newest.set(r.uid, bySlot);
  }
  return newest;
}

/**
 * The counts of `uids` from their history rows: each row inside [from, to) goes to its 15-minute reading,
 * and the newest row per member and reading decides it. Rows of other uids or outside the event are ignored.
 * Members are counted at the fight readings only. `gainers`: who gained kills in each reading's step; a
 * reading it does not hold has unknown kills.
 */
export function kvkMudOf(
  rows: readonly PlaceRow[],
  uids: ReadonlySet<number>,
  from: Date,
  to: Date,
  gainers: SlotGainers = new Map(),
): KvkMud {
  const slots = eventSlots(from, to);
  const newest = newestBySlot(rows.filter((r) => uids.has(r.uid) && r.at >= from && r.at < to));
  const readings = slots.map((slot): MudReading => {
    const seen = [...newest.values()].flatMap((bySlot) => bySlot.get(slot) ?? []);
    const inMud = seen.filter(inTheMud).map((r) => r.uid);
    const gained = gainers.get(slot);
    const outside = seen.filter((r) => !inTheMud(r) && gained?.has(r.uid)).map((r) => r.uid);
    const unknownPlace = [...(gained ?? [])].filter((uid) => !newest.get(uid)?.has(slot));
    return {
      at: new Date(slot),
      inMud: inMud.length,
      seen: seen.length,
      fight: inMud.length > 0,
      outside: gained ? outside.length : null,
      unknownPlace: gained ? unknownPlace.length : null,
      who: { inMud, outside, unknownPlace },
    };
  });
  const fights = readings.filter((r) => r.fight).map((r) => r.at.getTime());
  const members = new Map<number, MudLine>();
  for (const [uid, bySlot] of newest) {
    const rows = fights.flatMap((slot) => bySlot.get(slot) ?? []);
    const places: MudLine["places"] = {};
    for (const r of rows) places[cityPlace(r)] = (places[cityPlace(r)] ?? 0) + 1;
    members.set(uid, {
      n: rows.filter(inTheMud).length,
      notSeen: fights.length - rows.length,
      places,
    });
  }
  return { from, to, fights: fights.length, readings, members };
}

/** A history row with the server it was on and the member's home server, from the same player read. */
export type ServerPlaceRow = PlaceRow & { sid: number | null; homeSid: number | null };

/**
 * The own alliance's history rows of `uids` with observed_at in [from, to), from its player reads made from
 * `from` until a week after the event's end (`readsTo`). Only uid, observed_at, x, y and sid are taken from
 * raw_json, in SQL, and only rows with a numeric place and time (observed_at in epoch seconds, D132). Each row
 * must name the own alliance itself: a row from while the member was in another alliance is never ours (D163).
 */
async function historyRows(
  db: Db,
  unionId: number,
  uids: readonly number[],
  { from, to, readsTo }: { from: Date; to: Date; readsTo: Date },
): Promise<ServerPlaceRow[]> {
  if (uids.length === 0) return [];
  const rows = await db.execute<{
    uid: string;
    t: number;
    x: number;
    y: number;
    sid: number | null;
    home: number | null;
  }>(sql`
    select distinct r.uid::text as uid, (h->>'observed_at')::float8 as t,
      (h->>'x')::float8 as x, (h->>'y')::float8 as y,
      case when jsonb_typeof(h->'sid') = 'number' then (h->>'sid')::int end as sid, r.home_sid as home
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
      and r.read_at < ${readsTo.toISOString()}::timestamptz
      and jsonb_typeof(h->'observed_at') = 'number'
      and jsonb_typeof(h->'union_id') = 'number' and (h->>'union_id')::bigint = ${unionId}
      and jsonb_typeof(h->'x') = 'number' and jsonb_typeof(h->'y') = 'number'
      and (h->>'observed_at')::float8 >= ${from.getTime() / 1000}
      and (h->>'observed_at')::float8 < ${to.getTime() / 1000}`);
  return rows.rows.map((r) => ({
    uid: Number(r.uid),
    at: new Date(Number(r.t) * 1000),
    x: Number(r.x),
    y: Number(r.y),
    sid: r.sid === null ? null : Number(r.sid),
    homeSid: r.home === null ? null : Number(r.home),
  }));
}

/** The event's window: KVK_EVENT_MIN from its war time (never its End's time); null when it is not found. */
async function windowOf(db: Db, eventId: number) {
  const event = await db.execute<{ from: string | Date }>(
    sql`select event_at_utc as "from" from events where id = ${eventId}`,
  );
  const w = event.rows[0];
  if (!w) return null;
  const from = new Date(w.from);
  const to = new Date(from.getTime() + KVK_EVENT_MIN * 60_000);
  return { from, to, readsTo: new Date(to.getTime() + READS_AFTER_MS) };
}

/**
 * The counts for the own alliance's `uids` at scheduled event `eventId`, from their history rows
 * (`historyRows`), with the members who gained kills in each step (`stepGainers`, of the own alliance; their
 * rows are read too). Null when the event is not found.
 */
export async function kvkMudView(
  db: Db,
  unionId: number,
  eventId: number,
  uids: readonly number[],
  paused = false,
): Promise<KvkMud | null> {
  const w = await windowOf(db, eventId);
  if (!w) return null;
  // D173's kills, only while its switch is on and its gains aren't paused: else every step is unknown.
  const steps = await shownStepGainers(db, eventId, MUD_SLOT_MS, paused);
  const gainers = new Map(
    [...steps].flatMap(([slot, by]) => {
      const own = by.get(unionId);
      return own ? [[slot, own] as const] : [];
    }),
  );
  const all = new Set([...uids, ...[...gainers.values()].flatMap((g) => [...g])]);
  const rows = await historyRows(db, unionId, [...all], w);
  return kvkMudOf(rows, all, w.from, w.to, gainers);
}

/** Each history row once, oldest first: nightly reads repeat the same rows. */
export function onceEach(rows: readonly ServerPlaceRow[]): ServerPlaceRow[] {
  const byKey = new Map(rows.map((r) => [[r.at.getTime(), r.x, r.y, r.sid].join("|"), r]));
  return [...byKey.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** One own member's history rows observed in event `eventId`'s window, each once, oldest first; none when
 * the event is not found. For the member's places on the desk map (issue 972). */
export async function memberHistory(
  db: Db,
  unionId: number,
  eventId: number,
  uid: number,
): Promise<ServerPlaceRow[]> {
  const w = await windowOf(db, eventId);
  return w ? onceEach(await historyRows(db, unionId, [uid], w)) : [];
}

/** The own alliance's history rows of `uids` observed in [from, to), each once, oldest first, from its player
 * reads made in that range: the desk map's Now view and its trails (issue 1088). */
export async function historyBetween(
  db: Db,
  unionId: number,
  uids: readonly number[],
  from: Date,
  to: Date,
): Promise<ServerPlaceRow[]> {
  return onceEach(await historyRows(db, unionId, uids, { from, to, readsTo: to }));
}

/** One point of a member's trail on the desk map (issue 1044): reading `i` of the event's list, and the place
 * and observed_at of the history row that decides that reading. */
export interface TrailPoint {
  i: number;
  x: number;
  y: number;
  at: Date;
}

/** One member's trail through the event's readings: at each sample, their newest history row in its 15
 * minutes, as the mud counts decide it; a Start, an End and a sample with no row have no point. `rows` are
 * one member's, from `memberHistory`. */
export function trailOf(
  rows: readonly PlaceRow[],
  readings: readonly { kind: string; dueAt: Date }[],
): TrailPoint[] {
  const bySlot = [...newestBySlot(rows).values()][0];
  return readings.flatMap(({ kind, dueAt }, i) => {
    const r = kind === "sample" ? bySlot?.get(dueAt.getTime()) : undefined;
    return r ? [{ i, x: r.x, y: r.y, at: r.at }] : [];
  });
}

/** One server's last known places at a fight reading. `home`: the members' own server, from each read. */
export interface MudServer {
  sid: number | null;
  home: boolean;
  places: { x: number; y: number; mud: boolean }[];
}

/** The desk map's places at one fight reading: the newest history row per member observed in its 15
 * minutes, by server (home first, then by server id, unknown last), and the rows' first and last time. */
export interface MudPlaces {
  at: Date;
  inMud: number;
  first: Date;
  last: Date;
  servers: MudServer[];
}

/** The places at the reading `slot`, from the newest row per member in it; null when it is outside the
 * event or no member is in the mud there (not a fight reading). */
export function mudPlacesOf(rows: readonly ServerPlaceRow[], slot: Date): MudPlaces | null {
  const newest = new Map<number, ServerPlaceRow>();
  const [from, to] = [slot.getTime(), slot.getTime() + MUD_SLOT_MS];
  for (const r of rows) {
    const t = r.at.getTime();
    const had = newest.get(r.uid);
    if (t >= from && t < to && (!had || had.at.getTime() < t)) newest.set(r.uid, r);
  }
  const seen = [...newest.values()];
  const inMud = seen.filter(inTheMud).length;
  if (inMud === 0) return null;
  const bySid = new Map<number | null, MudServer>();
  for (const r of seen) {
    const server = bySid.get(r.sid) ?? {
      sid: r.sid,
      home: r.sid !== null && r.sid === r.homeSid,
      places: [],
    };
    server.places.push({ x: r.x, y: r.y, mud: inTheMud(r) });
    bySid.set(r.sid, server);
  }
  const rank = (s: MudServer) => (s.home ? 0 : s.sid === null ? 2 : 1);
  const times = seen.map((r) => r.at.getTime());
  return {
    at: slot,
    inMud,
    first: new Date(Math.min(...times)),
    last: new Date(Math.max(...times)),
    servers: [...bySid.values()].sort((a, b) => rank(a) - rank(b) || (a.sid ?? 0) - (b.sid ?? 0)),
  };
}

/** The desk map's places of the own alliance's `uids` at the reading `slot` of event `eventId`; null outside
 * the event's window, or when it is not a fight reading. */
export async function mudPlacesAt(
  db: Db,
  unionId: number,
  eventId: number,
  uids: readonly number[],
  slot: Date,
): Promise<MudPlaces | null> {
  const w = await windowOf(db, eventId);
  if (!w || slot < w.from || slot >= w.to) return null;
  const to = new Date(slot.getTime() + MUD_SLOT_MS);
  return mudPlacesOf(await historyRows(db, unionId, uids, { ...w, from: slot, to }), slot);
}
