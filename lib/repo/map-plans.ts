// map_plans (D176): the desk's map plans. Plain reads and writes inside one workspace, live rows only; the
// rules are in lib/private/map-plan.ts, the delete and its Undo in lib/repo/trash.ts (D123).
import { and, desc, eq, sql, type SQL } from "drizzle-orm";

import type { Db } from "../db";
import {
  mapPlans,
  workspaceUsers,
  type MapPlanKind,
  type MapPlanSpot,
  type MapPlanStart,
} from "../schema";
import { live } from "./trash";

export type MapPlanRow = typeof mapPlans.$inferSelect;

const at = (workspaceId: number, id: number) =>
  and(eq(mapPlans.workspaceId, workspaceId), eq(mapPlans.id, id), live(mapPlans));

/** The workspace's live plans, the last saved first, with the name of who saved each last. */
export async function listMapPlans(db: Db, workspaceId: number) {
  return db
    .select({
      id: mapPlans.id,
      kind: mapPlans.kind,
      name: mapPlans.name,
      items: mapPlans.items,
      updatedAt: mapPlans.updatedAt,
      updatedBy: workspaceUsers.displayName,
    })
    .from(mapPlans)
    .leftJoin(workspaceUsers, eq(workspaceUsers.id, mapPlans.updatedBy))
    .where(and(eq(mapPlans.workspaceId, workspaceId), live(mapPlans)))
    .orderBy(desc(mapPlans.updatedAt), desc(mapPlans.id));
}

/** One live plan of the workspace, with the name of who saved it last; null when it has none by that id. */
export async function findMapPlan(db: Db, workspaceId: number, id: number) {
  const [row] = await db
    .select({ plan: mapPlans, updatedBy: workspaceUsers.displayName })
    .from(mapPlans)
    .leftJoin(workspaceUsers, eq(workspaceUsers.id, mapPlans.updatedBy))
    .where(at(workspaceId, id));
  return row ?? null;
}

/** Makes a plan, with no spots or those it starts from; a retry under the same request id answers the plan it
 * made (D100). */
export async function insertMapPlan(
  db: Db,
  plan: {
    workspaceId: number;
    kind: MapPlanKind;
    name: string;
    requestId: string;
    items?: MapPlanSpot[];
    start?: MapPlanStart;
  },
  by: number,
  now: Date,
): Promise<number> {
  const stamp = { createdBy: by, createdAt: now, updatedBy: by, updatedAt: now };
  await db
    .insert(mapPlans)
    .values({ ...plan, ...stamp })
    .onConflictDoNothing();
  const [row] = await db
    .select({ id: mapPlans.id })
    .from(mapPlans)
    .where(and(eq(mapPlans.workspaceId, plan.workspaceId), eq(mapPlans.requestId, plan.requestId)));
  return row?.id as number;
}

/** The highest number stored when a save names none (a page from before issue 1135): kept, or raised to
 * `atLeast`, never lowered. */
export const topAtLeast = (atLeast: number): SQL<number> =>
  sql`greatest(coalesce(${mapPlans.topNumber}, 0), ${atLeast})`;

/** Replaces the name, the spots and the highest number given while the plan is still at `rev`; null when it
 * is not (stale or gone). */
export async function writeMapPlan(
  db: Db,
  key: { workspaceId: number; id: number },
  rev: number,
  plan: { name: string; items: MapPlanSpot[]; topNumber: number | SQL<number> },
  by: number,
  now: Date,
): Promise<MapPlanRow | null> {
  const [row] = await db
    .update(mapPlans)
    .set({ ...plan, rev: rev + 1, updatedBy: by, updatedAt: now })
    .where(and(at(key.workspaceId, key.id), eq(mapPlans.rev, rev)))
    .returning();
  return row ?? null;
}
