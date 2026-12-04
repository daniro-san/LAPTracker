// The desk's map plans (issue 1029, D176), split from lib/schema.ts for its size and re-exported there. A plan
// is the officers' current version of a placement on the game's grid: its type, its name and its spots, each a
// 3 × 3 footprint, free or kept for one member of the own alliance. No history: a save replaces the spots.
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { workspaces, workspaceUsers } from "./schema";
import { sameWorkspace } from "./schema-same-workspace";

const tstz = (name: string) => timestamp(name, { withTimezone: true });

/** One spot of a plan: a place on the 1–1000 grid, free (`uid` null) or kept for a member, and its number,
 * which it keeps for the life of the plan (issue 1118). A spot stored before then has none: the view
 * (lib/private/map-plan.ts) numbers such a plan in reading order, as it showed then. */
export interface MapPlanSpot {
  x: number;
  y: number;
  uid: number | null;
  n: number;
}

/** Why a member was not given a spot when the plan started from members' places (issue 1092): no known
 * place, a place on another server, or one the game's placement rules refuse (`Blocked`). */
export type PlanLeftWhy = "none" | "away" | "spot" | "castle" | "city" | "off";

/** How the one server a plan copies was picked (issue 1099): set by the owner for the next KvK (D174), the
 * server where most members' newest places are, or chosen by the officer when those tie or name none. */
export type PlanServerBy = "set" | "most" | "chosen";

/** A plan started from members' places (issue 1092): the oldest and newest tracker time of the places copied
 * (ISO; null when none was), and who was not placed, with why. Null for a plan started empty. Since issue
 * 1099 it also names the one server copied and how it was picked; a plan from before then has neither, and
 * `server` is null when the officer started with no server named. */
export interface MapPlanStart {
  oldest: string | null;
  newest: string | null;
  left: { uid: number; why: PlanLeftWhy }[];
  server?: number | null;
  by?: PlanServerBy;
}

/** The plan types (owner, #1029): day-to-day placement and KvK placement. A new type is a value here, in the
 * check below and in `MAP_PLAN_KINDS` (lib/private/map-plan-rules.ts, which the editor reads). */
export type MapPlanKind = "day" | "kvk";

/**
 * A map plan (D176): `start` when it began from members' places (issue 1092), `rev` for the 409 check, the
 * highest spot number given (`top_number`, issue 1135), who made it and who saved it last and when, the create sheet's
 * request id (D100), and the one soft delete (D123) with the officer's Undo.
 */
export const mapPlans = pgTable(
  "map_plans",
  {
    id: serial("id").primaryKey(),
    workspaceId: integer("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    kind: text("kind").$type<MapPlanKind>().notNull(),
    name: text("name").notNull(),
    items: jsonb("items").$type<MapPlanSpot[]>().notNull().default([]),
    start: jsonb("start").$type<MapPlanStart>(),
    rev: integer("rev").notNull().default(1),
    /** The highest spot number the plan has given (issue 1135): a new spot takes the next one, so a removed
     * number is never given again until an officer renumbers. Null for a plan saved before then, or only by
     * an older deploy, which never writes it; it is read as at least the highest `n` in `items`
     * (`topNumber` in lib/private/map-plan-rules.ts). */
    topNumber: integer("top_number"),
    createdBy: integer("created_by"),
    createdAt: tstz("created_at").notNull().defaultNow(),
    updatedBy: integer("updated_by"),
    updatedAt: tstz("updated_at").notNull().defaultNow(),
    requestId: text("request_id").notNull(),
    deletedAt: tstz("deleted_at"),
    deletedBy: integer("deleted_by"),
    deleteRequestId: text("delete_request_id"),
  },
  (t) => [
    index("map_plans_workspace_idx").on(t.workspaceId),
    uniqueIndex("map_plans_request_unique").on(t.workspaceId, t.requestId),
    check("map_plans_kind_check", sql`${t.kind} in ('day', 'kvk')`),
    sameWorkspace(
      "map_plans_created_by_ws_fk",
      t.workspaceId,
      t.createdBy,
      workspaceUsers,
      "set null",
    ),
    sameWorkspace(
      "map_plans_updated_by_ws_fk",
      t.workspaceId,
      t.updatedBy,
      workspaceUsers,
      "set null",
    ),
    sameWorkspace(
      "map_plans_deleted_by_ws_fk",
      t.workspaceId,
      t.deletedBy,
      workspaceUsers,
      "set null",
    ),
  ],
);
