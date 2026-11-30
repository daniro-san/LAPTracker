// Insights → KvK's map (issues 791, 817; D163): the own alliance's members at their last known places, at any
// stored reading of a KvK, running or past. Officers only, behind requireWorkspace, for the workspace's own
// alliance, from data already stored (0 upstream calls). A place is the last one the tracker returned: it can
// be hours old, can repeat and may be on another server, so nothing here says where a member was at a reading,
// where a kill happened or who fought, and nothing counts, filters, ranks or labels by distance (D163
// amendment 2026-11-28f). Places come from the event's own rows only, never a daily read. Every member's
// place is sent, and one member's timeline only when asked (`kvkTimeline`), with their tracker history
// rows in the event, each with its own server and time (issue 972). Kills bands use one median for
// every reading of the event, and there are none at Start. A reading's time is the tracker's
// own for this alliance (`readAt`), never our call's and never a place's. Surely before the war's start
// (`raidOf`, `shieldNoteOf`), a shield is the stored read with the newest map scan at or before it, with
// that scan's time; from the war's start
// on there are none at all (D137). No reading is never "unshielded" (D75). Might and last seen come from the newest daily update, the other tracked alliances
// (tag, members, centre only) from the daily rosters of that KvK's day, at the newest reading only. Places
// and names never go to logs, analytics or AI.
import { z } from "zod";

import { CASTLE } from "../../config/kvk-map";
import { dayIn, isKvkEvent } from "../calendar-time";
import { FRESH_MAX_AGE_MS } from "../collector-rows";
import type { Db } from "../db";
import { nextReading } from "../live";
import { recordFailure } from "../repo/auth-attempts";
import {
  allianceEvents,
  eventReadings,
  memberReadings,
  readingTimes,
  type EventReading,
  type ReadingTime,
} from "../repo/event-readings";
import { mapClusters, type MapCluster } from "../repo/map-clusters";
import { shieldScans, shieldSettingsOf, type ShieldScan } from "../repo/shield-checks";
import { endOfDayReads, type RosterMember } from "../repo/workspace-rosters";
import { castleOf, saveCastle, type CastlePoint } from "../repo/workspaces";
import { passWindows, raidOf, timesOf, type ShieldSuggestion } from "../shield-check";
import type { WorkspaceAccess } from "./access";
import {
  readingsOf,
  stepsOf,
  throughOf,
  versionOf,
  type KvkReadings,
  type KvkStep,
  type KvkThrough,
  type ThroughMember,
  type Unplaced,
} from "./kvk-map-through";
import { memberHistory, mudPlacesAt, type MudPlaces, type ServerPlaceRow } from "./kvk-mud";

/** The map's grid, and the castle's point on it when the workspace saved none (D163 amendment 2026-11-28f). */
const GRID = { min: 1, max: 1000 } as const;
const CASTLE_DEFAULT: CastlePoint = CASTLE;

/** The window both limits below count in. */
const WINDOW_MS = 15 * 60_000;

/** One tick: a late End may still come this long after its window, and is looked for this often. */
const TICK_EVERY_MS = 15 * 60_000;

/** "none": no kills gained; "fewer": up to the event's median of the gainers; "more": above it. */
export type KillBand = "none" | "fewer" | "more";

export interface KvkMapMember {
  /** For the member card's link and the timeline only. */
  uid: number;
  name: string;
  /** Kills gained since Start and since the member's previous reading; null when not known. */
  gain: number | null;
  sincePrev: number | null;
  /** Null when the kills are not known. */
  band: KillBand | null;
  /** What the newest map scan at or before this reading says; "unknown" with none (D75). */
  shield: ShieldSuggestion;
  /** When that scan saw it, never the place's time; null with none. */
  scanAt: Date | null;
  /** Might and last seen in game from the newest daily update; null when it sent none. */
  might: number | null;
  lastSeen: Date | null;
}

export type KvkMapDot = KvkMapMember & { x: number; y: number };
export type KvkMapAbsent = KvkMapMember & { why: Unplaced };

/** The event shown: `live` until its End ran or is no longer waited for. */
export interface ShownKvk {
  id: number;
  at: Date;
  live: boolean;
}

export interface KvkMap extends Omit<KvkThrough, "members"> {
  event: ShownKvk;
  /** The members with a place at this reading, then those without, each in name order. */
  dots: KvkMapDot[];
  absent: KvkMapAbsent[];
  /** The reading is surely from before the war's start: shields are shown. Else nothing about them is. */
  shields: boolean;
  /** Why shields are not shown; null when they are, or when the reading has no usable row. */
  shieldNote: ShieldNote | null;
  /** Not at Start, and someone gained kills by this reading: bands and kills are drawn. */
  hasGains: boolean;
  /** A finished KvK with no End reading of this alliance. */
  noEnd: boolean;
  /** The point the officers saved, else the grid's default. */
  castle: CastlePoint & { saved: boolean };
  /** The other tracked alliances (tag, members, centre), and their rosters' newest time. */
  clusters: MapCluster[];
  clustersAt: Date | null;
  /** While the KvK runs: when the page looks for a new reading, from when it was rendered. */
  refresh: { at: Date; renderedAt: Date } | null;
}

/** "after": the war has started. "unsure": it may have, since the reading's time is not exact or not known. */
export type ShieldNote = "after" | "unsure";

/** What changes when a reading is stored, with no member: for the open map's own check. */
export interface KvkMapList extends KvkReadings, Pick<KvkMap, "event" | "refresh"> {
  events: ShownKvk[];
}

/** The KvKs the map can open, newest first, and the one it shows. */
export interface KvkMapView {
  events: ShownKvk[];
  /** False when the address names an event that is not one of `events`: nothing is shown in its place. */
  found: boolean;
  map: KvkMap | null;
  /** The KvK's readings when the address names one it does not have; no map is shown in its place. */
  missing: KvkMapList | null;
  /** At a sample that is a fight reading (Fighting in the mud, issue 1005 phase 1b): the members' places from
   * their tracker history in that reading's 15 minutes, by server; else null. */
  mud?: MudPlaces | null;
}

/** What the map adds beside the event's readings. */
export interface KvkMapMore {
  castle?: CastlePoint | null;
  /** The scans at this reading; null from the war's start on. */
  scans?: ShieldScan[] | null;
  shieldNote?: ShieldNote | null;
  roster?: Pick<RosterMember, "uid" | "power" | "lastOnlineAt">[];
  clusters?: MapCluster[];
  clustersAt?: Date | null;
}

function bandOf(gain: number | null, median: number | null): KillBand | null {
  if (gain === null) return null;
  if (gain === 0) return "none";
  return median !== null && gain > median ? "more" : "fewer";
}

/**
 * Whether a reading's shields may show (D163 amendment 2026-11-28f: before the war only). The tracker's time
 * is up to 20 minutes before our call, which is made by the end of the run: both must be before the war.
 */
export function shieldNoteOf(r: ReadingTime, war: Date): ShieldNote | "shown" | null {
  const start = war.getTime();
  const read = r.readAt?.getTime() ?? null;
  // A sample is never called before its slot. A Start or an End can be run early by hand (D163 28e).
  const from = Math.max(r.kind === "sample" ? r.dueAt.getTime() : 0, read ?? 0);
  if (from >= start) return "after";
  if (!r.usable) return null;
  if (read === null) return "unsure";
  const ended = r.runEndedAt?.getTime() ?? Infinity;
  const calledBy = Math.max(read, Math.min(ended, read + FRESH_MAX_AGE_MS));
  return calledBy < start ? "shown" : "unsure";
}

/** Adds a member's band, shield scan and daily update figures. */
function memberWith(median: number | null, more: KvkMapMore) {
  const scans = new Map((more.scans ?? []).map((r) => [r.uid, r]));
  const roster = new Map((more.roster ?? []).map((m) => [m.uid, m]));
  const shieldOf = (scan: ShieldScan | undefined): ShieldSuggestion =>
    !scan ? "unknown" : scan.shielding === 1 ? "on" : "not_seen";
  return ({ uid, name, gain, sincePrev }: ThroughMember): KvkMapMember => ({
    uid,
    name,
    gain,
    sincePrev,
    band: bandOf(gain, median),
    shield: shieldOf(scans.get(uid)),
    scanAt: scans.get(uid)?.scanAt ?? null,
    might: roster.get(uid)?.power ?? null,
    lastSeen: roster.get(uid)?.lastOnlineAt ?? null,
  });
}

/** The map of one event at the reading `through` chose. */
export function kvkMapOf(
  event: ShownKvk,
  { members, ...through }: KvkThrough,
  more: KvkMapMore = {},
): KvkMap {
  const { readings, chosen } = through;
  const memberOf = memberWith(through.median, more);
  const { clusters = [], clustersAt = null } = chosen === readings.length - 1 ? more : {};
  return {
    ...through,
    event,
    dots: members.flatMap((m) =>
      typeof m.place === "string" ? [] : [{ ...memberOf(m), ...m.place }],
    ),
    absent: members.flatMap((m) =>
      typeof m.place === "string" ? [{ ...memberOf(m), why: m.place }] : [],
    ),
    shields: Array.isArray(more.scans),
    shieldNote: more.shieldNote ?? null,
    hasGains:
      readings[chosen]?.kind !== "start" && members.some((m) => m.gain !== null && m.gain > 0),
    noEnd: !event.live && readings.at(-1)?.kind !== "end",
    castle: more.castle ? { ...more.castle, saved: true } : { ...CASTLE_DEFAULT, saved: false },
    clusters,
    clustersAt,
    refresh: null,
  };
}

/** The schedule facts the map needs: ST, how long a late End is waited for (SNAPSHOT_WINDOW_MIN and one
 * tick, as `homeEvent`) and the minutes between samples (SAMPLE_EVERY_MIN). */
export interface KvkMapConfig {
  zone: string;
  windowMin: number;
  everyMin: number;
}

/** The own alliance's KvKs, newest first, each with whether it is still running at `now`. */
async function kvksOf(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  { zone, windowMin }: Pick<KvkMapConfig, "zone" | "windowMin">,
) {
  const waitMs = windowMin * 60_000 + TICK_EVERY_MS;
  const all = await allianceEvents(db, access.unionId);
  return all
    .filter((e) => isKvkEvent(e, zone))
    .map(({ id, at, afterAt, endRan }) => ({
      id,
      at,
      afterAt,
      live: !endRan && now.getTime() < afterAt.getTime() + waitMs,
    }));
}

type Kvk = Awaited<ReturnType<typeof kvksOf>>[number];

/** One KvK's map at the reading `key` names; null when it does not have it. The shields come from the
 * stored reads made from Friday's night window until the war starts. */
async function mapOfKvk(
  db: Db,
  access: WorkspaceAccess,
  { id, at, live }: Kvk,
  readings: EventReading[],
  key: string | null,
  zone: string,
): Promise<KvkMap | null> {
  const through = throughOf(readings, key);
  const shown = through?.readings[through.chosen];
  if (!through || !shown) return null;
  const day = dayIn(zone, at.getTime());
  const { friday, kvk: war } = raidOf(day, { SERVER_TZ: zone });
  const note = shieldNoteOf(shown, war);
  const scansAt = async (readAt: Date) => {
    const times = timesOf(await shieldSettingsOf(db, access.workspaceId));
    const { from } = passWindows(friday, { SERVER_TZ: zone }, times).night;
    return shieldScans(db, access.unionId, { from, to: war }, readAt);
  };
  const [castle, scans, [newest], others] = await Promise.all([
    castleOf(db, access.workspaceId),
    note === "shown" && shown.readAt ? scansAt(shown.readAt) : null,
    endOfDayReads(db, access.unionId, 1),
    mapClusters(db, access.unionId, day),
  ]);
  return kvkMapOf({ id, at, live }, through, {
    castle,
    scans,
    shieldNote: note === "shown" ? null : note,
    roster: newest?.members ?? [],
    clusters: others.clusters,
    clustersAt: others.at,
  });
}

/** What the address asks for; a reading with no KvK beside it is not used: it could be another KvK's. */
export interface KvkAsked {
  event: number | null;
  reading: string | null;
}

/** The address's KvK and reading, as `levelsOf` reads them. */
export const askedOf = (levels: { mapEvent: string | null; reading: string | null }): KvkAsked => ({
  event: levels.mapEvent === null ? null : Number(levels.mapEvent),
  reading: levels.reading,
});

const keyOf = (asked: KvkAsked) => (asked.event === null ? null : asked.reading);

/** While the KvK runs: when the next reading is due (by its slot), or the next tick. */
function refreshOf(
  { live, afterAt }: Kvk,
  { readings }: KvkReadings,
  now: Date,
  everyMin: number,
): KvkMap["refresh"] {
  const last = readings.at(-1);
  if (!live || !last) return null;
  const next = nextReading(now, everyMin, afterAt, last.dueAt);
  const at = next?.refreshAt ?? new Date(now.getTime() + TICK_EVERY_MS);
  return { at, renderedAt: now };
}

/** The KvKs, and the one asked for: an id the list does not hold is none, never another one. */
async function askedKvk(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  cfg: KvkMapConfig,
  asked: KvkAsked,
) {
  const kvks = await kvksOf(db, access, now, cfg);
  const events = kvks.map(({ id, at, live }) => ({ id, at, live }));
  return { events, kvk: asked.event === null ? kvks[0] : kvks.find((e) => e.id === asked.event) };
}

/**
 * The own alliance's map as of `now`: the KvK `asked.event` names (an id the list does not hold shows
 * nothing), else the newest, at the reading `asked.reading` names (one it does not have shows no map), else
 * its newest (its End once stored).
 */
export async function kvkMapView(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  cfg: KvkMapConfig,
  asked: KvkAsked = { event: null, reading: null },
): Promise<KvkMapView> {
  const { events, kvk } = await askedKvk(db, access, now, cfg, asked);
  if (!kvk) return { events, found: asked.event === null, map: null, missing: null, mud: null };
  const stored = await eventReadings(db, access.unionId, kvk.id);
  const list = listOf(events, kvk, stored, now, cfg, asked);
  if (list && !list.found) return { events, found: true, map: null, missing: list, mud: null };
  const map = list && (await mapOfKvk(db, access, kvk, stored, keyOf(asked), cfg.zone));
  const mud = map && (await mudOfMap(db, access, map));
  const shown = map && { ...map, refresh: list.refresh };
  return { events, found: true, map: shown, missing: null, mud };
}

/** The history places at the map's reading when it is a sample (Fighting in the mud), for its members. */
function mudOfMap(db: Db, access: WorkspaceAccess, map: KvkMap): Promise<MudPlaces | null> {
  const shown = map.readings[map.chosen];
  if (shown?.kind !== "sample") return Promise.resolve(null);
  const uids = [...map.dots, ...map.absent].map((m) => m.uid);
  return mudPlacesAt(db, access.unionId, map.event.id, uids, shown.dueAt);
}

/** One KvK's readings with no member; null with none. */
function listOf(
  events: ShownKvk[],
  kvk: Kvk,
  stored: ReadingTime[],
  now: Date,
  { everyMin }: KvkMapConfig,
  asked: KvkAsked,
): KvkMapList | null {
  const shown = readingsOf(stored, keyOf(asked));
  if (!shown) return null;
  const event = { id: kvk.id, at: kvk.at, live: kvk.live };
  return { events, event, ...shown, refresh: refreshOf(kvk, shown, now, everyMin) };
}

/** The same KvK and readings with no member (two small statements); null when there is nothing to show. */
export async function kvkMapList(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  cfg: KvkMapConfig,
  asked: KvkAsked,
): Promise<KvkMapList | null> {
  const { events, kvk } = await askedKvk(db, access, now, cfg, asked);
  if (!kvk) return null;
  const stored = await readingTimes(db, access.unionId, kvk.id);
  return listOf(events, kvk, stored, now, cfg, asked);
}

/** At most this many timelines per 15 minutes: an officer tapping through every member twice, and several
 * such officers in one workspace. */
const TIMELINES = { user: 200, workspace: 600 };

/** Counts one timeline, before it is read, so failed ones count too. One past the officer's own limit does
 * not count against the workspace: nobody can use up the others' by trying again. */
export async function timelineAllowed(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
): Promise<boolean> {
  const count = (who: string) => recordFailure(db, `kvk-timeline:${who}`, WINDOW_MS, now);
  if ((await count(`user:${access.user.id}`)) > TIMELINES.user) return false;
  return (await count(`ws:${access.workspaceId}`)) <= TIMELINES.workspace;
}

/** What the timeline route takes: one of the map's KvKs, one member, and the version of the readings the
 * open map has (`versionOf`). */
export const timelineInput = z
  .object({
    event: z.number().int().positive(),
    uid: z.number().int().positive(),
    version: z.string().max(100),
  })
  .strict();

/** One own member through one KvK: a step per alliance reading, and their tracker history rows in the
 * event's window, each with its server and observed_at (issue 972). */
export interface KvkTimeline {
  steps: KvkStep[];
  history: ServerPlaceRow[];
}

/** One own member's timeline through one of the alliance's KvKs; null when either is not one of them (no
 * history is read then), and "changed" when the stored readings are no longer the ones the open map has. */
export async function kvkTimeline(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  cfg: Pick<KvkMapConfig, "zone" | "windowMin">,
  { event, uid, version }: z.infer<typeof timelineInput>,
): Promise<KvkTimeline | "changed" | null> {
  const kvks = await kvksOf(db, access, now, cfg);
  if (!kvks.some((e) => e.id === event)) return null;
  const stored = await memberReadings(db, access.unionId, event, uid);
  if (versionOf(readingsOf(stored, null)?.readings ?? []) !== version) return "changed";
  const steps = stepsOf(stored, uid);
  if (!steps) return null;
  return { steps, history: await memberHistory(db, access.unionId, event, uid) };
}

const square = z.number().int().min(GRID.min).max(GRID.max);

/** The castle point an officer saves, or both null to clear it. */
export const castleInput = z.union([
  z.object({ castleX: square, castleY: square }).strict(),
  z.object({ castleX: z.null(), castleY: z.null() }).strict(),
]);
export type CastleInput = z.infer<typeof castleInput>;

/** At most this many saves per 15 minutes per workspace: far above a person typing a point. */
const SAVES = 30;

export async function saveCastlePoint(
  db: Db,
  access: WorkspaceAccess,
  input: CastleInput,
  now: Date,
): Promise<{ ok: true } | { ok: false; code: "rate_limited" }> {
  const tries = await recordFailure(db, `castle:ws:${access.workspaceId}`, WINDOW_MS, now);
  if (tries > SAVES) return { ok: false, code: "rate_limited" };
  const { castleX, castleY } = input;
  await saveCastle(
    db,
    access.workspaceId,
    castleX === null || castleY === null ? null : { x: castleX, y: castleY },
  );
  return { ok: true };
}
