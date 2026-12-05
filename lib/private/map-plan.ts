// The desk's map plans (issue 1029, D176): the list, one plan's editor view, and the officers' writes. Only
// the workspace's own plans, and only the own alliance's members (D71, D163): a spot is kept for a member of
// the newest roster, by uid, and the view names them by their public name. A member who left the roster
// leaves the spot free in the view. A plan saved before spots kept their numbers (issue 1118), or by an older
// page, has spots with no number: the view numbers them in reading order, as they showed then. The view also
// gives the highest number the plan ever gave (issue 1135), so a new spot never takes a removed one's. A plan may start from the members' current places (issue 1092,
// map-plan-start.ts), a copy taken then. The view also carries the other tracked alliances' centres and sizes
// (issue 1093: `mapClusters`, the desk map's read, averaged in the database), never one of their members.
// Every officer of the workspace sees and edits every plan. No history: a
// save replaces the spots over `rev` (409 when another officer saved first); a delete is the one soft delete
// with Undo (D123). Plans, names and spots never go to logs, analytics, Discord, AI or a shared cache.
import { CASTLE } from "../../config/kvk-map";
import type { Db } from "../db";
import { mapClusters, type MapCluster } from "../repo/map-clusters";
import {
  findMapPlan,
  insertMapPlan,
  listMapPlans,
  topAtLeast,
  writeMapPlan,
} from "../repo/map-plans";
import { softDelete, undoDelete } from "../repo/trash";
import type { ScheduleConfig } from "../schedule";
import {
  mapPlans,
  type MapPlanKind,
  type MapPlanSpot,
  type PlanLeftWhy,
  type PlanServerBy,
} from "../schema";
import type { WorkspaceAccess } from "./access";
import { numbered, topNumber, type MapPlanInput } from "./map-plan-rules";
import { planFromPlaces, type ServerOption } from "./map-plan-start";
import { rosterOf } from "./roll-call";

type Input<A extends MapPlanInput["action"]> = Extract<MapPlanInput, { action: A }>;

/** A plan as the list shows it. */
export interface MapPlanSummary {
  id: number;
  kind: MapPlanKind;
  name: string;
  spots: number;
  updatedAt: Date;
  updatedBy: string | null;
}

export interface MapPlanView extends Omit<MapPlanSummary, "spots"> {
  rev: number;
  spots: MapPlanSpot[];
  /** The highest spot number the plan has given: a new spot takes the next one (issue 1135). */
  top: number;
  /** The newest roster, in name order, public names only. */
  members: { uid: number; name: string }[];
  /** The castle's point, the same on every server (config/kvk-map.ts). */
  castle: { x: number; y: number };
  /** A plan started from members' places: their tracker times' range, who of the roster got no spot, with
   * why, in name order, and the one server copied with how it was picked (issue 1099; both null for a plan
   * from before then). Null for a plan started empty. */
  start: {
    oldest: Date | null;
    newest: Date | null;
    left: { uid: number; name: string; why: PlanLeftWhy }[];
    server: number | null;
    by: PlanServerBy | null;
  } | null;
  /** The other tracked alliances' centres (tag, members, mean place), and their rosters' newest time. */
  clusters: MapCluster[];
  clustersAt: Date | null;
}

export async function mapPlanList(db: Db, access: WorkspaceAccess): Promise<MapPlanSummary[]> {
  const rows = await listMapPlans(db, access.workspaceId);
  return rows.map(({ items, ...row }) => ({ ...row, spots: items.length }));
}

const byName = (a: { uid: number; name: string }, b: { uid: number; name: string }) =>
  a.name.localeCompare(b.name, "en") || a.uid - b.uid;

/** The spots as stored, numbered in reading order when any has no number (a plan from before issue 1118). */
const numberedOnce = (spots: MapPlanSpot[]): MapPlanSpot[] =>
  spots.some((s) => typeof s.n !== "number") ? numbered(spots) : spots;

const dateOf = (iso: string | null) => (iso === null ? null : new Date(iso));

/** One plan's editor view on server day `today`, or null when the workspace has no live plan by that id. */
export async function mapPlanView(
  db: Db,
  access: WorkspaceAccess,
  id: number,
  today: string,
): Promise<MapPlanView | null> {
  const [found, roster, others] = await Promise.all([
    findMapPlan(db, access.workspaceId, id),
    rosterOf(db, access),
    mapClusters(db, { not: access.unionId }, today),
  ]);
  if (!found) return null;
  const { plan } = found;
  const spots = numberedOnce(plan.items);
  const onRoster = new Set(roster.map((m) => m.uid));
  const names = new Map(roster.map((m) => [m.uid, m.name]));
  return {
    id: plan.id,
    kind: plan.kind,
    name: plan.name,
    rev: plan.rev,
    updatedAt: plan.updatedAt,
    updatedBy: found.updatedBy,
    spots: spots.map((s) => ({
      ...s,
      uid: s.uid !== null && onRoster.has(s.uid) ? s.uid : null,
    })),
    top: topNumber(plan.topNumber, spots),
    members: roster.map((m) => ({ uid: m.uid, name: m.name })).sort(byName),
    castle: CASTLE,
    start: plan.start && {
      oldest: dateOf(plan.start.oldest),
      newest: dateOf(plan.start.newest),
      left: plan.start.left
        .flatMap((l) => (names.has(l.uid) ? [{ ...l, name: names.get(l.uid) as string }] : []))
        .sort(byName),
      server: plan.start.server ?? null,
      by: plan.start.by ?? null,
    },
    clusters: others.clusters,
    clustersAt: others.at,
  };
}

/** Makes a plan, empty or from the members' current places at `now` on one server (issue 1099); answers its
 * id (the same one again for a retry of the same request), or the servers to choose from when the rule picks
 * none, and then makes nothing. */
export async function createMapPlan(
  db: Db,
  access: WorkspaceAccess,
  input: Input<"create">,
  now: Date,
  cfg: ScheduleConfig,
): Promise<{ id: number } | { choose: ServerOption[] }> {
  const from =
    input.from === "places"
      ? await planFromPlaces(db, access, now, { kind: input.kind, chosen: input.server, cfg })
      : null;
  if (from && "choose" in from) return from;
  const plan = {
    workspaceId: access.workspaceId,
    kind: input.kind,
    name: input.name,
    requestId: input.requestId,
    ...(from && { items: from.spots, start: from.start }),
  };
  return { id: await insertMapPlan(db, plan, access.user.id, now) };
}

export type MapPlanSave =
  { ok: true; rev: number } | { ok: false; code: "not_found" | "invalid" | "stale" };

/** Saves the name and the spots over `rev`; each kept spot's uid must be on the newest roster. The highest
 * number given is the editor's `top` (lowered only by Renumber), never below a spot's number; a page from
 * before issue 1135 sends none, and the stored one then only grows. */
export async function saveMapPlan(
  db: Db,
  access: WorkspaceAccess,
  input: Input<"save">,
  now: Date,
): Promise<MapPlanSave> {
  const roster = new Set((await rosterOf(db, access)).map((m) => m.uid));
  if (input.items.some((s) => s.uid !== null && !roster.has(s.uid))) {
    return { ok: false, code: "invalid" };
  }
  const key = { workspaceId: access.workspaceId, id: input.id };
  const top = topNumber(input.top ?? null, input.items);
  const plan = {
    name: input.name,
    items: input.items,
    topNumber: input.top === undefined ? topAtLeast(top) : top,
  };
  const row = await writeMapPlan(db, key, input.rev, plan, access.user.id, now);
  if (row) return { ok: true, rev: row.rev };
  const live = await findMapPlan(db, access.workspaceId, input.id);
  return { ok: false, code: live ? "stale" : "not_found" };
}

/** Deletes the plan (D123), or with `undo` takes the officer's own delete back within UNDO_MS. */
export async function removeMapPlan(
  db: Db,
  access: WorkspaceAccess,
  input: Input<"delete"> | Input<"undo">,
  now: Date,
): Promise<boolean> {
  const { id, requestId } = input;
  const trash = { workspaceId: access.workspaceId, id, userId: access.user.id, requestId, now };
  return input.action === "undo"
    ? undoDelete(db, mapPlans, trash)
    : softDelete(db, mapPlans, trash);
}
