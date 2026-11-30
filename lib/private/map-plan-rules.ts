// A map plan's rules (issue 1029, D176), with no database: what the editor and the route both check. A spot is
// a 3 × 3 footprint centred on a tile of the 1–1000 grid; two spots never overlap, and a member is kept in one
// spot at most. The route's input is parsed here too, so the editor and the server follow one rule.
import { z } from "zod";

import { GRID, PLACE_TILES } from "@/config/kvk-map";

import type { MapPlanKind, MapPlanSpot } from "../schema-map-plans";

/** The plan types, in the order the editor offers them. */
export const MAP_PLAN_KINDS = ["day", "kvk"] as const satisfies readonly MapPlanKind[];
/** A plan's name, in characters. */
export const PLAN_NAME_MAX = 60;
/** Spots in one plan: room for a full alliance and its free spots. */
export const PLAN_SPOTS_MAX = 200;

/** Whether two spots' footprints share a tile. */
export const overlaps = (a: Pick<MapPlanSpot, "x" | "y">, b: Pick<MapPlanSpot, "x" | "y">) =>
  Math.abs(a.x - b.x) < PLACE_TILES && Math.abs(a.y - b.y) < PLACE_TILES;

/** The spots that overlap another, by index. */
export function overlapping(spots: Pick<MapPlanSpot, "x" | "y">[]): Set<number> {
  const out = new Set<number>();
  spots.forEach((a, i) =>
    spots.forEach((b, j) => {
      if (i < j && overlaps(a, b)) out.add(i).add(j);
    }),
  );
  return out;
}

const id = z.number().int().positive();
const tile = z.number().int().min(GRID.first).max(GRID.last);
const name = z.string().trim().min(1).max(PLAN_NAME_MAX);
const spot = z.object({ x: tile, y: tile, uid: id.nullable() }).strict();
const kept = (spots: MapPlanSpot[]) => spots.flatMap((s) => (s.uid === null ? [] : [s.uid]));

/** The route's writes: make a plan, save its name and spots over `rev`, delete it, or undo that delete. */
export const mapPlanInput = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("create"),
      requestId: z.uuid(),
      kind: z.enum(MAP_PLAN_KINDS),
      name,
    })
    .strict(),
  z
    .object({
      action: z.literal("save"),
      id,
      rev: z.number().int().min(1),
      name,
      items: z
        .array(spot)
        .max(PLAN_SPOTS_MAX)
        .refine((s) => overlapping(s).size === 0, "overlap")
        .refine((s) => new Set(kept(s)).size === kept(s).length, "kept_twice"),
    })
    .strict(),
  z.object({ action: z.literal("delete"), id, requestId: z.uuid() }).strict(),
  z.object({ action: z.literal("undo"), id, requestId: z.uuid() }).strict(),
]);
export type MapPlanInput = z.infer<typeof mapPlanInput>;
