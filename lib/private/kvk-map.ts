// Insights → KvK's map (issues 791, 817; D163): the own alliance's members at their last known places, at any
// stored reading of a KvK, running or past. Officers only, behind requireWorkspace, for the workspace's own
// alliance, from data already stored (0 upstream calls). A place is the last one the tracker returned: it can
// be hours old, can repeat and may be on another server, so nothing here says where a member was at a reading,
// where a kill happened or who fought, and nothing counts, filters, ranks or labels by distance (D163
// amendment 2026-11-28f). Places come from the event's own rows only, never a daily read. Every member's
// place is sent, and one member's timeline only when asked (`kvkTimeline`). Kills bands use one median for
// every reading of the event, and there are none at Start. Before the war starts (`raidOf`), a shield is the
// stored read with the newest map scan at or before the reading, with that scan's time; from the war's start
// on there are none at all (D137). No reading is never "unshielded" (D75). Might and last seen come from the newest daily update, the other tracked alliances
// (tag, members, centre only) from the daily rosters of that KvK's day, at the newest reading only. Places
// and names never go to logs, analytics or AI.
import { z } from "zod";

import { dayIn } from "../calendar-time";
import type { Db } from "../db";
import { nextReading } from "../live";
import { recordFailure } from "../repo/auth-attempts";
import { allianceEvents, eventReadings, type AllianceEvent } from "../repo/event-readings";
import { mapClusters, type MapCluster } from "../repo/map-clusters";
import { shieldScans, shieldSettingsOf, type ShieldScan } from "../repo/shield-checks";
import { endOfDayReads, type RosterMember } from "../repo/workspace-rosters";
import { castleOf, saveCastle, type CastlePoint } from "../repo/workspaces";
import { isKvkDay } from "../schedule";
import { passWindows, raidOf, timesOf, type ShieldSuggestion } from "../shield-check";
import type { WorkspaceAccess } from "./access";
import {
  stepsOf,
  throughOf,
  type KvkStep,
  type KvkThrough,
  type ThroughMember,
  type Unplaced,
} from "./kvk-map-through";

/** The map's grid, and the castle's point on it when the workspace saved none (D163 amendment 2026-11-28f). */
const GRID = { min: 1, max: 1000 } as const;
const CASTLE_DEFAULT: CastlePoint = { x: 500, y: 500 };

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
  /** The reading is from before the war's start: shields are shown. After it, nothing about them is. */
  shields: boolean;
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

/** The KvKs the map can open, newest first, and the one it shows. */
export interface KvkMapView {
  events: ShownKvk[];
  /** False when the address names an event that is not one of `events`: nothing is shown in its place. */
  found: boolean;
  map: KvkMap | null;
}

/** What the map adds beside the event's readings. */
export interface KvkMapMore {
  castle?: CastlePoint | null;
  /** The scans at this reading; null from the war's start on. */
  scans?: ShieldScan[] | null;
  roster?: Pick<RosterMember, "uid" | "power" | "lastOnlineAt">[];
  clusters?: MapCluster[];
  clustersAt?: Date | null;
}

function bandOf(gain: number | null, median: number | null): KillBand | null {
  if (gain === null) return null;
  if (gain === 0) return "none";
  return median !== null && gain > median ? "more" : "fewer";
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

/** A KvK: never an Origin of Chaos (#877, as #806). Its first one, 2026-11-07, is before the cycle
 * `isKvkDay` knows, so only its name tells it. */
const isKvk = (e: AllianceEvent, zone: string) =>
  isKvkDay(dayIn(zone, e.at.getTime())) && !/origin of chaos/i.test(e.name);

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
    .filter((e) => isKvk(e, zone))
    .map(({ id, at, afterAt, endRan }) => ({
      id,
      at,
      afterAt,
      live: !endRan && now.getTime() < afterAt.getTime() + waitMs,
    }));
}

type Kvk = Awaited<ReturnType<typeof kvksOf>>[number];

/** One KvK's map at the reading `key` names; null when it has no reading. The shields come from the stored
 * reads made from Friday's night window until the war starts. */
async function mapOfKvk(
  db: Db,
  access: WorkspaceAccess,
  { id, at, live }: Kvk,
  key: string | null,
  zone: string,
): Promise<KvkMap | null> {
  const through = throughOf(await eventReadings(db, access.unionId, id), key);
  const shown = through?.readings[through.chosen];
  if (!through || !shown) return null;
  const day = dayIn(zone, at.getTime());
  const { friday, kvk: war } = raidOf(day, { SERVER_TZ: zone });
  const scansAt = async () => {
    const times = timesOf(await shieldSettingsOf(db, access.workspaceId));
    const { from } = passWindows(friday, { SERVER_TZ: zone }, times).night;
    return shieldScans(db, access.unionId, { from, to: war }, shown.at);
  };
  const [castle, scans, [newest], others] = await Promise.all([
    castleOf(db, access.workspaceId),
    shown.at < war ? scansAt() : null,
    endOfDayReads(db, access.unionId, 1),
    mapClusters(db, access.unionId, day),
  ]);
  return kvkMapOf({ id, at, live }, through, {
    castle,
    scans,
    roster: newest?.members ?? [],
    clusters: others.clusters,
    clustersAt: others.at,
  });
}

/**
 * The own alliance's map as of `now`: the KvK `asked.event` names (an id the list does not hold shows
 * nothing), else the newest, at the reading `asked.reading` names, else its newest (its End once stored).
 * A reading with no KvK in the address is not used: it could be another KvK's. While the KvK runs, the page
 * looks again when the next reading is due, or at the next tick.
 */
export async function kvkMapView(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  cfg: KvkMapConfig,
  asked: { event: number | null; reading: string | null } = { event: null, reading: null },
): Promise<KvkMapView> {
  const kvks = await kvksOf(db, access, now, cfg);
  const events = kvks.map(({ id, at, live }) => ({ id, at, live }));
  const kvk = asked.event === null ? kvks[0] : kvks.find((e) => e.id === asked.event);
  if (!kvk) return { events, found: asked.event === null, map: null };
  const key = asked.event === null ? null : asked.reading;
  const map = await mapOfKvk(db, access, kvk, key, cfg.zone);
  const last = map?.readings.at(-1);
  if (!map || !last || !kvk.live) return { events, found: true, map };
  const next = nextReading(now, cfg.everyMin, kvk.afterAt, last.at);
  const at = next?.refreshAt ?? new Date(now.getTime() + TICK_EVERY_MS);
  return { events, found: true, map: { ...map, refresh: { at, renderedAt: now } } };
}

/** What the timeline route takes: one of the map's KvKs and one member. */
export const timelineInput = z
  .object({ event: z.number().int().positive(), uid: z.number().int().positive() })
  .strict();

/** One own member's steps through one of the alliance's KvKs; null when either is not one of them. */
export async function kvkTimeline(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  cfg: Pick<KvkMapConfig, "zone" | "windowMin">,
  { event, uid }: z.infer<typeof timelineInput>,
): Promise<KvkStep[] | null> {
  const kvks = await kvksOf(db, access, now, cfg);
  if (!kvks.some((e) => e.id === event)) return null;
  return stepsOf(await eventReadings(db, access.unionId, event), uid);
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
const WINDOW_MS = 15 * 60_000;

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
