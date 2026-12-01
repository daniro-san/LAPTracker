// The desk map's Now view (issue 1088; D163 amendment 2026-11-30g): each own member at their newest last known
// place from the reads we already store (0 upstream calls), and their trail over the last days. Officers
// only, behind requireWorkspace, for the workspace's own alliance. Two sources, both own alliance only: the
// daily rosters' raw_json x/y, dated by the roster's tracker time (`source_updated_at`), and the members'
// tracker history rows (`historyBetween`, the reads behind Fighting in the mud), dated by `observed_at`.
// The newest place is picked by that tracker time, never by when we read it; a roster with no tracker time
// gives no place. A place is the last one the tracker returned: it can be hours or days old and may be on
// another server, so nothing here says where a member is now. A place that the read before also had is
// "repeated" (never "stayed"). Members with no place in the range are kept. Places never go to logs,
// analytics or AI.
import { dayIn } from "../calendar-time";
import type { Db } from "../db";
import { mapClusters, type MapCluster } from "../repo/map-clusters";
import { endOfDayReads, type RosterRead } from "../repo/workspace-rosters";
import type { WorkspaceAccess } from "./access";
import { historyBetween, type ServerPlaceRow } from "./kvk-mud";

/** The trail's ranges in days; the read covers the longest. */
export const TRAIL_DAYS = [3, 7, 14] as const;
export const TRAIL_DAYS_DEFAULT = 7;
const DAY_MS = 86_400_000;
const RANGE_MS = Math.max(...TRAIL_DAYS) * DAY_MS;

/** One distinct place in a member's trail: where, the newest tracker time it was seen there (`at`), its
 * server when a history row named one, and how many reads in a row had it. */
export interface NowStop {
  x: number;
  y: number;
  at: Date;
  sid: number | null;
  reads: number;
}

export interface NowMember {
  uid: number;
  name: string;
  /** The trail over the range, oldest first, one stop per change of place; the last is the newest place. */
  trail: NowStop[];
  /** Might and last seen in game from the newest daily update; null when it sent none. */
  might: number | null;
  lastSeen: Date | null;
}

export interface MapNow {
  /** The range read: [from, at). */
  from: Date;
  at: Date;
  /** The newest roster's members in name order: those with a place, then those without. */
  members: NowMember[];
  /** The other tracked alliances (tag, members, centre), and their rosters' newest time. */
  clusters: MapCluster[];
  clustersAt: Date | null;
}

type Seen = { x: number; y: number; at: Date; sid: number | null };

/** One member's reads in time order, as stops: a read at the same place as the one before joins its stop. */
function stopsOf(seen: Seen[]): NowStop[] {
  const stops: NowStop[] = [];
  for (const s of seen.sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const last = stops.at(-1);
    if (last && last.x === s.x && last.y === s.y)
      Object.assign(last, { at: s.at, sid: s.sid ?? last.sid, reads: last.reads + 1 });
    else stops.push({ ...s, reads: 1 });
  }
  return stops;
}

/**
 * The Now view's members from the rosters (oldest first, as `endOfDayReads` gives them) and the history rows
 * of the range [from, …): the newest roster's members, each with the places seen at or after `from`. Rows of
 * a uid not in that roster are left out, and a roster with no tracker time gives no place.
 */
export function mapNowOf(
  rosters: readonly RosterRead[],
  history: readonly ServerPlaceRow[],
  from: Date,
): NowMember[] {
  const newest = rosters.at(-1)?.members ?? [];
  const seen = new Map<number, Seen[]>(newest.map((m) => [m.uid, []]));
  const add = (uid: number, s: Seen) => {
    if (s.at.getTime() >= from.getTime()) seen.get(uid)?.push(s);
  };
  for (const r of rosters) {
    if (!r.at) continue;
    for (const m of r.members)
      if (m.x !== null && m.y !== null) add(m.uid, { x: m.x, y: m.y, at: r.at, sid: null });
  }
  for (const h of history) add(h.uid, { x: h.x, y: h.y, at: h.at, sid: h.sid });
  const members = newest.map((m) => ({
    uid: m.uid,
    name: m.name,
    trail: stopsOf(seen.get(m.uid) ?? []),
    might: m.power,
    lastSeen: m.lastOnlineAt,
  }));
  const byName = (a: NowMember, b: NowMember) => a.name.localeCompare(b.name);
  return [
    ...members.filter((m) => m.trail.length > 0).sort(byName),
    ...members.filter((m) => m.trail.length === 0).sort(byName),
  ];
}

/** The own alliance's Now view at `now`: the last 14 days of daily rosters and history rows. */
export async function mapNowView(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  zone: string,
): Promise<MapNow> {
  const from = new Date(now.getTime() - RANGE_MS);
  const rosters = await endOfDayReads(db, access.unionId, RANGE_MS / DAY_MS + 1);
  const uids = rosters.at(-1)?.members.map((m) => m.uid) ?? [];
  const [history, others] = await Promise.all([
    historyBetween(db, access.unionId, uids, from, now),
    mapClusters(db, access.unionId, dayIn(zone, now.getTime())),
  ]);
  return {
    from,
    at: now,
    members: mapNowOf(rosters, history, from),
    clusters: others.clusters,
    clustersAt: others.at,
  };
}
