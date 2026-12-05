// The war room's map (issue 1029, D187 decision 3, PR 2; D163 amendment 2026-12-05): option C, where all
// that is shared is A. Each alliance that has accepted the room, the viewer's own included, as the desk's
// centre and size (`mapClusters`, averaged in the database, at least MIN_PLACED places). The viewer's own
// members at their newest last known place (`nowMembers`, amendment 2026-11-30g) only when its officer asks,
// and only ever its own: the read takes the alliance from `access`, never from the room. No other alliance's
// member place, name or uid is read. Nothing is stored, and there is no history: one newest place per own
// member, no trail. Never sent to logs, analytics, AI or a shared cache.
import { dayIn } from "../calendar-time";
import type { Db } from "../db";
import { mapClusters } from "../repo/map-clusters";
import type { WorkspaceAccess } from "./access";
import { nowMembers, type MapNow } from "./map-now";
import { acceptedRoom } from "./war-room";

/** The room's map for an alliance that has accepted it, with its own members only when `ownMembers`; null
 * for anyone else. */
export async function warRoomMap(
  db: Db,
  access: WorkspaceAccess,
  roomId: number,
  now: Date,
  zone: string,
  ownMembers: boolean,
): Promise<MapNow | null> {
  const r = await acceptedRoom(db, access, roomId, now);
  if (!r) return null;
  const accepted = r.alliances.filter((a) => a.state === "accepted").map((a) => a.unionId);
  const [own, centres] = await Promise.all([
    ownMembers ? nowMembers(db, access, now) : null,
    mapClusters(db, { in: accepted }, dayIn(zone, now.getTime())),
  ]);
  return {
    from: own?.from ?? now,
    at: now,
    // The newest place only: the room has no history (D163 amendment 2026-12-05).
    members: (own?.members ?? []).map((m) => ({ ...m, trail: m.trail.slice(-1) })),
    clusters: centres.clusters,
    clustersAt: centres.at,
  };
}
