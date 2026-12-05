// The desk map's Now view (issue 1088; D163 amendment 2026-11-30g): each own member at their newest last known
// place from the reads we already store (0 upstream calls), and their trail over the last days. Officers
// only, behind requireWorkspace, for the workspace's own alliance. A place with a time comes from the members'
// tracker history rows (`historyBetween`, the reads behind Fighting in the mud, each row naming the own
// alliance), dated by the tracker's `observed_at`, never by when we read it. The daily roster names the
// members and gives their might and last seen; its x/y has no time of its own (D163 28g: `source_updated_at`
// is the alliance's update, not the place's), so it is never drawn as current: a member with no history row
// in the range is listed, with that undated place when there is one. A place is the last one the tracker
// returned: it can be hours or days old and may be on another server, so nothing here says where a member
// is now. A place that the history row before also had is "repeated" (never "stayed"). Places never go to
// logs, analytics or AI.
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
 * server when the rows named one, the member's own server from that read (`homeSid`), and how many history
 * rows in a row had it. */
export interface NowStop {
  x: number;
  y: number;
  at: Date;
  sid: number | null;
  homeSid: number | null;
  reads: number;
}

export interface NowMember {
  uid: number;
  name: string;
  /** The newest daily roster's place, which has no time: shown only for a member with no trail. */
  undated: { x: number; y: number } | null;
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

/** One member's history rows in time order, as stops: a row at the same place and server as the one before
 * (a row naming no server matches any) joins its stop. */
function stopsOf(rows: ServerPlaceRow[]): NowStop[] {
  const stops: NowStop[] = [];
  for (const r of rows.sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const last = stops.at(-1);
    const same = last && last.x === r.x && last.y === r.y;
    if (last && same && (last.sid === null || r.sid === null || last.sid === r.sid))
      Object.assign(last, {
        at: r.at,
        sid: r.sid ?? last.sid,
        homeSid: r.homeSid ?? last.homeSid,
        reads: last.reads + 1,
      });
    else stops.push({ x: r.x, y: r.y, at: r.at, sid: r.sid, homeSid: r.homeSid, reads: 1 });
  }
  return stops;
}

/**
 * The Now view's members: those of the newest daily roster, each with their history rows observed at or after
 * `from` as a trail, and the roster's undated place. Rows of a uid not in that roster are left out.
 */
export function mapNowOf(
  roster: RosterRead | undefined,
  history: readonly ServerPlaceRow[],
  from: Date,
): NowMember[] {
  const rows = new Map<number, ServerPlaceRow[]>((roster?.members ?? []).map((m) => [m.uid, []]));
  for (const h of history) if (h.at.getTime() >= from.getTime()) rows.get(h.uid)?.push(h);
  const members = (roster?.members ?? []).map((m) => ({
    uid: m.uid,
    name: m.name,
    undated: m.x !== null && m.y !== null ? { x: m.x, y: m.y } : null,
    trail: stopsOf(rows.get(m.uid) ?? []),
    might: m.power,
    lastSeen: m.lastOnlineAt,
  }));
  const byName = (a: NowMember, b: NowMember) => a.name.localeCompare(b.name);
  return [
    ...members.filter((m) => m.trail.length > 0).sort(byName),
    ...members.filter((m) => m.trail.length === 0).sort(byName),
  ];
}

/** The own alliance's members at `now`: the newest daily roster and the last 14 days of history rows. The
 * Now view's read, and the one a map plan starts from (issue 1092). */
export async function nowMembers(db: Db, access: WorkspaceAccess, now: Date) {
  const from = new Date(now.getTime() - RANGE_MS);
  const [roster] = await endOfDayReads(db, access.unionId, 1);
  const uids = roster?.members.map((m) => m.uid) ?? [];
  const history = await historyBetween(db, access.unionId, uids, from, now);
  return { from, members: mapNowOf(roster, history, from) };
}

/** The own alliance's Now view at `now`: its members (`nowMembers`) and the other alliances' centres. */
export async function mapNowView(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  zone: string,
): Promise<MapNow> {
  const [{ from, members }, others] = await Promise.all([
    nowMembers(db, access, now),
    mapClusters(db, { not: access.unionId }, dayIn(zone, now.getTime())),
  ]);
  return { from, at: now, members, clusters: others.clusters, clustersAt: others.at };
}
