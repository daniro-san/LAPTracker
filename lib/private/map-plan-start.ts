// A map plan started from members' current places (issue 1092; D176 amendment 2026-12-01): one spot per own
// member at their newest last known place, from the desk map's own read (`nowMembers`, issue 1088: history
// rows of the own alliance, by tracker time), each kept for that member. A member with no place in the read's
// 14 days, with a newest place on another server, or with a place the game's rules refuse (`canPlace`, issue
// 1076) gets no spot and is listed with why; when two places share tiles, the newer one is placed. The plan
// is a copy taken at that moment: later reads never change it. Its spots are numbered in reading order. The roster's undated place is never used
// (D163 amendment 2026-11-30g).
import type { Db } from "../db";
import type { MapPlanSpot, MapPlanStart } from "../schema-map-plans";
import type { WorkspaceAccess } from "./access";
import { nowMembers, type NowMember } from "./map-now";
import { canPlace, numbered } from "./map-plan-rules";
import { rosterOf } from "./roll-call";

/** The spots and the start's record for the plan's roster (`uids`, in its order) from the members' read. */
export function startFromPlaces(
  uids: readonly number[],
  members: readonly NowMember[],
): { spots: MapPlanSpot[]; start: MapPlanStart } {
  const byUid = new Map(members.map((m) => [m.uid, m.trail.at(-1)]));
  const why = new Map<number, MapPlanStart["left"][number]["why"]>();
  const placed: (Omit<MapPlanSpot, "n"> & { at: number })[] = [];
  const newestFirst = uids
    .map((uid) => ({ uid, place: byUid.get(uid) }))
    .sort((a, b) => (b.place?.at.getTime() ?? 0) - (a.place?.at.getTime() ?? 0));
  for (const { uid, place } of newestFirst) {
    if (!place) why.set(uid, "none");
    else if (place.sid !== null && place.homeSid !== null && place.sid !== place.homeSid)
      why.set(uid, "away");
    else {
      const refused = canPlace(place, placed);
      if (refused) why.set(uid, refused);
      else placed.push({ x: place.x, y: place.y, uid, at: place.at.getTime() });
    }
  }
  const times = placed.map((s) => s.at);
  const iso = (n: number) => new Date(n).toISOString();
  return {
    spots: numbered(placed.map(({ x, y, uid }) => ({ x, y, uid }))),
    start: {
      oldest: times.length > 0 ? iso(Math.min(...times)) : null,
      newest: times.length > 0 ? iso(Math.max(...times)) : null,
      left: uids.flatMap((uid) => {
        const w = why.get(uid);
        return w ? [{ uid, why: w }] : [];
      }),
    },
  };
}

/** The own alliance's newest roster's members at their current places, as a new plan's spots. */
export async function planFromPlaces(db: Db, access: WorkspaceAccess, now: Date) {
  const [roster, { members }] = await Promise.all([
    rosterOf(db, access),
    nowMembers(db, access, now),
  ]);
  return startFromPlaces(
    roster.map((m) => m.uid),
    members,
  );
}
