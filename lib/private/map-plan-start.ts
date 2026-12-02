// A map plan started from members' current places (issue 1092): one spot per own member at their newest last
// known place, from the desk map's own read (`nowMembers`, issue 1088: history rows of the own alliance, by
// tracker time), each kept for that member. One server per plan, never mixed (issue 1099): a KvK plan copies
// the server the owner set for the next KvK (D174), when set; otherwise the server where most members' newest
// places are. One row's server is never trusted alone (spike 950: a row's server can flip within minutes),
// and the set server is only read, never written or inferred. When the newest places tie, or none names a
// server, the officer is offered the choice; nothing is guessed. A member with no place in the read's 14 days,
// with a newest place on another server, or with a place the game's rules refuse (`canPlace`, issue 1076) gets
// no spot and is listed with why; when two places share tiles, the newer one is placed. The plan is a copy
// taken at that moment: later reads never change it. Its spots are numbered in reading order. The roster's
// undated place is never used (D163 amendment 2026-11-30g).
import type { Db } from "../db";
import { foughtEvents } from "../repo/events";
import { nextKvk, type ScheduleConfig } from "../schedule";
import type { MapPlanKind, MapPlanSpot, MapPlanStart, PlanServerBy } from "../schema-map-plans";
import type { WorkspaceAccess } from "./access";
import { nowMembers, type NowMember } from "./map-now";
import { canPlace, numbered } from "./map-plan-rules";
import { rosterOf } from "./roll-call";

/** A server the officer may pick, and how many of the roster's newest places are on it. */
export interface ServerOption {
  server: number;
  members: number;
}

/** The server a plan copies and how it was picked, or the servers to offer when the rule picks none (all
 * tied at the top; empty when no newest place names a server). */
export type PlanServer = { server: number | null; by: PlanServerBy } | { choose: ServerOption[] };

/** The servers the roster's (`uids`) newest places name, each with its number of members, the most first. */
function serversOf(uids: readonly number[], members: readonly NowMember[]): ServerOption[] {
  const onRoster = new Set(uids);
  const counts = new Map<number, number>();
  for (const m of members) {
    const sid = onRoster.has(m.uid) ? m.trail.at(-1)?.sid : null;
    if (typeof sid === "number") counts.set(sid, (counts.get(sid) ?? 0) + 1);
  }
  return [...counts]
    .map(([server, n]) => ({ server, members: n }))
    .sort((a, b) => b.members - a.members || a.server - b.server);
}

/** The one server to copy (issue 1099): `set` (the next KvK's, for a KvK plan) when there is one, else the
 * server most of the roster's newest places name; on a tie or with none named, the officer's `chosen` one
 * when it is among those offered ("none" only when none is named), else the choice to offer. */
export function pickServer(
  uids: readonly number[],
  members: readonly NowMember[],
  set: number | null,
  chosen?: number | "none",
): PlanServer {
  if (set !== null) return { server: set, by: "set" };
  const options = serversOf(uids, members);
  const [first, second] = options;
  if (first && (!second || second.members < first.members))
    return { server: first.server, by: "most" };
  const choose = options.filter((o) => o.members === first?.members);
  if (chosen === "none" && choose.length === 0) return { server: null, by: "chosen" };
  if (typeof chosen === "number" && choose.some((o) => o.server === chosen))
    return { server: chosen, by: "chosen" };
  return { choose };
}

/** The spots and the start's record for the plan's roster (`uids`, in its order) from the members' read, on
 * the one server picked (a place naming no server is kept, as it cannot be told apart). */
export function startFromPlaces(
  uids: readonly number[],
  members: readonly NowMember[],
  { server, by }: { server: number | null; by: PlanServerBy },
): { spots: MapPlanSpot[]; start: MapPlanStart } {
  const byUid = new Map(members.map((m) => [m.uid, m.trail.at(-1)]));
  const why = new Map<number, MapPlanStart["left"][number]["why"]>();
  const placed: (Omit<MapPlanSpot, "n"> & { at: number })[] = [];
  const newestFirst = uids
    .map((uid) => ({ uid, place: byUid.get(uid) }))
    .sort((a, b) => (b.place?.at.getTime() ?? 0) - (a.place?.at.getTime() ?? 0));
  for (const { uid, place } of newestFirst) {
    if (!place) why.set(uid, "none");
    else if (place.sid !== null && place.sid !== server) why.set(uid, "away");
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
      server,
      by,
    },
  };
}

/** The server the owner set for the next KvK (D174), or null when that KvK has no row yet or no server. */
async function setServer(db: Db, now: Date, cfg: ScheduleConfig): Promise<number | null> {
  const at = nextKvk(now, cfg).eventAtUtc;
  const [row] = await foughtEvents(db, at, 1);
  return row && row.at.getTime() === at.getTime() ? row.server : null;
}

/** The own alliance's newest roster's members at their current places on one server, as a new plan's spots;
 * or the servers to offer when the rule picks none. Only a KvK plan reads the next KvK's set server. */
export async function planFromPlaces(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  {
    kind,
    chosen,
    cfg,
  }: { kind: MapPlanKind; chosen?: number | "none" | undefined; cfg: ScheduleConfig },
) {
  const [roster, { members }, set] = await Promise.all([
    rosterOf(db, access),
    nowMembers(db, access, now),
    kind === "kvk" ? setServer(db, now, cfg) : null,
  ]);
  const uids = roster.map((m) => m.uid);
  const pick = pickServer(uids, members, set, chosen);
  return "choose" in pick ? pick : startFromPlaces(uids, members, pick);
}
