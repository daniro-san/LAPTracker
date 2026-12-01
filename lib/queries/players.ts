// Read models for the player pages (plan Phase 5d, 5e). Served member fields: uid, name, power,
// kills, lv only, plus the alliance tag, badge and event dates (§12.1) and whether a photo exists
// (never its URL, D22); raw_json is never selected.
import { and, asc, desc, eq, inArray, ne, not, sql } from "drizzle-orm";

import {
  delta,
  nameHistory,
  pickRosterRows,
  seriesDeltas,
  type NameHistoryEntry,
  type NameSighting,
  type SeriesStep,
  windowedStart,
} from "../compute";
import type { Db } from "../db";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { severalWindows } from "./events";
import { playerEventGains } from "./history-gains";
import { rolesOf, type Role } from "./leadership";
import { type Photo, photoColumns } from "./photo";
import type { Ranks } from "./ranks";
import { chainEvent, phaseColumn, storedPhase, unfinishedEnd } from "./visibility";
import { betweenSlots } from "./windows";

type Phase = "before" | "after";

export interface Sighting extends Photo {
  allianceSnapshotId: number;
  eventId: number;
  eventName: string;
  eventAtUtc: Date;
  phase: Phase;
  unionId: number;
  tag: string | null;
  allianceName: string | null;
  badgeId: number | null;
  isFresh: boolean;
  sourceUpdatedAt: Date | null;
  name: string;
  power: number | null;
  kills: number | null;
  lv: number | null;
  rank: Ranks;
}

export interface PlayerFresh {
  isFresh: boolean;
  updatedAt: Date | null;
}

export interface PlayerEventRow {
  eventId: number;
  /** The event has several windows (D160), as configured, so also without its End; absent with one. */
  several?: true;
  eventName: string;
  eventAtUtc: Date;
  /** `before` marks the fallback: the player is missing from the after roster (Phase 5e). */
  reference: Phase;
  name: string;
  unionId: number;
  tag: string | null;
  allianceName: string | null;
  power: number | null;
  kills: number | null;
  lv: number | null;
  /** Ledger rank inside the alliance's roster at the reference snapshot (Phase 5e). */
  rank: Ranks;
  /** The before-snapshot values and the in-event change; null unless both snapshots hold fresh data. */
  inEvent: {
    fromPower: number | null;
    fromKills: number | null;
    fromLv: number | null;
    power: number | null;
    kills: number | null;
    lv: number | null;
    /** D173 (`D173_FIGURES_ON`): `kills` is the player's own known gain, with no percent; `switched`: its two
     * readings list them in different alliances. Absent while it is off. */
    gained?: { switched: boolean };
  } | null;
  /** Change vs the previous event's reference value, never before-of-one vs after-of-another. */
  step: SeriesStep;
  previous: { name: string; tag: string | null; unionId: number } | null;
  before: PlayerFresh | null;
  after: PlayerFresh | null;
}

export interface AllianceStay {
  unionId: number;
  tag: string | null;
  name: string | null;
  badgeId: number | null;
  firstSeen: Date;
  lastSeen: Date;
  /** The event of the last sighting, for the link to that alliance's page. */
  lastEventId: number;
}

export interface PlayerHistory {
  uid: number;
  current: Photo & {
    name: string;
    unionId: number;
    tag: string | null;
    badgeId: number | null;
    eventId: number;
    /** The newest sighting in a chain event (D28): Might, Kills and Sanctuary level as stored then. */
    power: number | null;
    kills: number | null;
    lv: number | null;
    /** When the game's data was read for that sighting, and whether it was fresh. */
    updatedAt: Date | null;
    isFresh: boolean;
    /** R5 leader or titled R4 officer in that sighting's alliance read; null for any other rank or no rank data. */
    role: Role | null;
  };
  /** Oldest first. */
  rows: PlayerEventRow[];
  names: NameHistoryEntry[];
  alliances: AllianceStay[];
}

/** 1 + the roster-mates of the same alliance snapshot with a higher value; null without a value. */
export function peerRank(own: typeof memberSnapshots.power, column: "power" | "kills") {
  return sql<
    number | null
  >`case when ${own} is null then null else (select count(*)::int + 1 from member_snapshots peer where peer.alliance_snapshot_id = ${memberSnapshots.allianceSnapshotId} and peer.${sql.raw(column)} > ${own}) end`.mapWith(
    (v: unknown) => (v === null ? null : Number(v)),
  );
}

const sightingColumns = {
  allianceSnapshotId: memberSnapshots.allianceSnapshotId,
  eventId: events.id,
  eventName: events.name,
  eventAtUtc: events.eventAtUtc,
  phase: phaseColumn,
  unionId: allianceSnapshots.unionId,
  tag: allianceSnapshots.tag,
  allianceName: allianceSnapshots.name,
  badgeId: allianceSnapshots.badgeId,
  isFresh: allianceSnapshots.isFresh,
  sourceUpdatedAt: allianceSnapshots.sourceUpdatedAt,
  name: memberSnapshots.name,
  power: memberSnapshots.power,
  kills: memberSnapshots.kills,
  lv: memberSnapshots.lv,
  ...photoColumns,
  mightRank: peerRank(memberSnapshots.power, "power"),
  killsRank: peerRank(memberSnapshots.kills, "kills"),
};

/** One roster row per uid and snapshot of a real event, oldest first; test events are never part of it.
 * Two rows in one snapshot: compute.pickRosterRow, as the compare page picks (issue 234). */
export async function sightingsOf(db: Db, uids: number[]): Promise<(Sighting & { uid: number })[]> {
  const rows = await db
    .select({ uid: memberSnapshots.uid, ...sightingColumns })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .innerJoin(events, eq(events.id, snapshots.eventId))
    // The event's Start and End only: the rows between windows (D160) hold members too.
    .where(and(inArray(memberSnapshots.uid, uids), chainEvent, storedPhase))
    .orderBy(asc(events.eventAtUtc), sql`${snapshots.phase} desc`, desc(allianceSnapshots.id));
  // A snapshot is one event and phase (snapshots_event_phase_unique). A failed alliance row is stored
  // stale with no roster (collector-rows errorRow), so a roster row's read is usable when fresh.
  return pickRosterRows(rows, (r) => r.isFresh).map(({ mightRank, killsRank, ...r }) => ({
    ...r,
    rank: { might: mightRank, kills: killsRank },
  }));
}

const freshOf = (s: Sighting | undefined): PlayerFresh | null =>
  s ? { isFresh: s.isFresh, updatedAt: s.sourceUpdatedAt } : null;

const noChange = { name: false, tag: false, alliance: false, lv: false };

const diff = (a: number | null, b: number | null) => (a === null || b === null ? null : b - a);

/** A player's figures in one roster, for a change. */
type Side = { isFresh: boolean; totalPower: number | null; totalKills: number | null };
const sideOf = (s: Sighting): Side => ({
  isFresh: s.isFresh,
  totalPower: s.power,
  totalKills: s.kills,
});

/** Might and Kills from Start to End; with rows between windows (D160) the sum of the windows' changes,
 * or null when one of them is missing or stale. */
function changeOf(before: Sighting, after: Sighting, between: (Side | undefined)[]) {
  if (between.length === 0)
    return { power: diff(before.power, after.power), kills: diff(before.kills, after.kills) };
  return delta(windowedStart(sideOf(before), between), sideOf(after));
}

/** `between`: the player's rows between the event's windows (D160); Might and Kills then change by the
 * sum of the windows' changes, and not at all when one of them is missing or stale. Level stays Start to
 * End. */
function eventRow(
  before: Sighting | undefined,
  after: Sighting | undefined,
  between: (Side | undefined)[] = [],
  several = false,
): PlayerEventRow {
  const ref = (after ?? before) as Sighting;
  const both =
    before && after && before.isFresh && after.isFresh && changeOf(before, after, between);
  return {
    eventId: ref.eventId,
    eventName: ref.eventName,
    eventAtUtc: ref.eventAtUtc,
    reference: after ? "after" : "before",
    name: ref.name,
    unionId: ref.unionId,
    tag: ref.tag,
    allianceName: ref.allianceName,
    power: ref.power,
    kills: ref.kills,
    lv: ref.lv,
    rank: ref.rank,
    inEvent: both
      ? {
          fromPower: before.power,
          fromKills: before.kills,
          fromLv: before.lv,
          ...both,
          lv: diff(before.lv, after.lv),
        }
      : null,
    step: { power: null, kills: null, lv: null, members: null, changed: noChange },
    previous: null,
    before: freshOf(before),
    after: freshOf(after),
    ...((several || between.length > 0) && { several: true as const }),
  };
}

/** One row per event the player was seen in, with deltas vs the previous such event. */
function eventRows(
  sightings: Sighting[],
  between: (eventId: number) => (Side | undefined)[],
  several: ReadonlySet<number>,
): PlayerEventRow[] {
  const byEvent = new Map<number, { before?: Sighting; after?: Sighting }>();
  for (const s of sightings) byEvent.set(s.eventId, { ...byEvent.get(s.eventId), [s.phase]: s });
  const rows = [...byEvent].map(([id, e]) =>
    eventRow(e.before, e.after, between(id), several.has(id)),
  );
  const steps = seriesDeltas(
    rows.map((r) => ({
      isFresh: (r.reference === "after" ? r.after : r.before)?.isFresh ?? false,
      power: r.power,
      kills: r.kills,
      lv: r.lv,
      members: null,
      name: r.name,
      tag: r.tag,
      unionId: r.unionId,
    })),
  );
  return rows.map((r, i) => {
    const prev = rows[i - 1];
    return {
      ...r,
      step: steps[i] as SeriesStep,
      previous: prev ? { name: prev.name, tag: prev.tag, unionId: prev.unionId } : null,
    };
  });
}

/** Consecutive sightings in the same alliance collapse into one stay (the alliance timeline). */
function allianceStays(sightings: Sighting[]): AllianceStay[] {
  const stays: AllianceStay[] = [];
  for (const s of sightings) {
    const last = stays.at(-1);
    if (last && last.unionId === s.unionId) {
      Object.assign(last, {
        tag: s.tag,
        name: s.allianceName,
        badgeId: s.badgeId,
        lastSeen: s.eventAtUtc,
        lastEventId: s.eventId,
      });
    } else {
      stays.push({
        unionId: s.unionId,
        tag: s.tag,
        name: s.allianceName,
        badgeId: s.badgeId,
        firstSeen: s.eventAtUtc,
        lastSeen: s.eventAtUtc,
        lastEventId: s.eventId,
      });
    }
  }
  return stays;
}

/**
 * The player's rows between the windows of each chain event (D160), in the order `windowedStart` takes
 * them; none for a one-window event. One read of the player's non-sample rows: the End gives the windows.
 * `several`: the events configured with several, also when the player is not in the End.
 */
async function betweenSightings(db: Db, uid: number) {
  const rows = await db
    .select({
      eventId: snapshots.eventId,
      phase: snapshots.phase,
      window: snapshots.windowN,
      between: snapshots.betweenWindows,
      isFresh: allianceSnapshots.isFresh,
      power: memberSnapshots.power,
      kills: memberSnapshots.kills,
      several: severalWindows(events.id),
    })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(
      and(
        eq(memberSnapshots.uid, uid),
        chainEvent,
        ne(snapshots.phase, "sample"),
        not(unfinishedEnd),
      ),
    );
  const several = new Set(rows.filter((r) => r.several).map((r) => r.eventId));
  const between = (eventId: number): (Side | undefined)[] => {
    const own = rows.filter((r) => r.eventId === eventId);
    const end = own.find((r) => r.phase === "after" && !r.between);
    if (!end) return [];
    const inner = own
      .filter((r) => r.between)
      .map((r) => ({
        window: r.window,
        phase: r.phase,
        value: { isFresh: r.isFresh, totalPower: r.power, totalKills: r.kills },
      }));
    return betweenSlots(inner, end.window);
  };
  return { between, several };
}

/** D173: each event's kills change inside it is the player's own gain (lib/queries/history-gains.ts). */
async function withGains(db: Db, uid: number, rows: PlayerEventRow[], paused: boolean) {
  const ids = rows.flatMap((r) => (r.inEvent ? [r.eventId] : []));
  const gains = await playerEventGains(db, ids, uid, paused);
  if (!gains) return rows;
  return rows.map((r) => {
    const g = gains.get(r.eventId);
    if (!r.inEvent || !g) return r;
    return { ...r, inEvent: { ...r.inEvent, kills: g.gain, gained: { switched: g.switched } } };
  });
}

/** One player across events, by uid (§3.8). Null when no real event has a roster row for the uid. `paused`:
 * D173's kills gains are paused (point 8). */
export async function playerHistory(
  db: Db,
  uid: number,
  paused = false,
): Promise<PlayerHistory | null> {
  const [sightings, { between, several }] = await Promise.all([
    sightingsOf(db, [uid]),
    betweenSightings(db, uid),
  ]);
  const latest = sightings.at(-1);
  if (!latest) return null;
  const roles = await rolesOf(db, [latest.allianceSnapshotId]);
  const sightedNames: NameSighting[] = sightings.map((s) => ({
    tag: "",
    name: s.name,
    at: s.eventAtUtc,
  }));
  return {
    uid,
    current: {
      name: latest.name,
      unionId: latest.unionId,
      tag: latest.tag,
      badgeId: latest.badgeId,
      eventId: latest.eventId,
      hasAvatar: latest.hasAvatar,
      frameId: latest.frameId,
      power: latest.power,
      kills: latest.kills,
      lv: latest.lv,
      updatedAt: latest.sourceUpdatedAt,
      isFresh: latest.isFresh,
      role: roles.get(latest.allianceSnapshotId)?.get(uid) ?? null,
    },
    rows: await withGains(db, uid, eventRows(sightings, between, several), paused),
    names: nameHistory(sightedNames),
    alliances: allianceStays(sightings),
  };
}
