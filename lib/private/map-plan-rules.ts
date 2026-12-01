// A map plan's rules (issue 1029, D176), with no database: what the editor and the route both check. A spot is
// a 3 × 3 footprint centred on a tile of the 1–1000 grid, placed by the game's rules (issue 1076): its whole
// footprint on the grid, off the castle's square with its turrets, off every 13 × 13 city and off every other
// spot; touching is allowed, and so is the mud. A member is kept in one spot at most. The route's input is
// parsed here too, so the editor and the server follow one rule.
import { z } from "zod";

import { CITIES, CITY_TILES } from "@/config/kvk-cities";
import { CASTLE_ZONE, GRID, PLACE_TILES } from "@/config/kvk-map";

import type { MapPlanKind, MapPlanSpot } from "../schema-map-plans";

/** The plan types, in the order the editor offers them. */
export const MAP_PLAN_KINDS = ["day", "kvk"] as const satisfies readonly MapPlanKind[];
/** How a new plan starts, in the order the form offers them: empty, or from members' current places (issue
 * 1092, lib/private/map-plan-start.ts). */
export const MAP_PLAN_STARTS = ["empty", "places"] as const;
/** A plan's name, in characters. */
export const PLAN_NAME_MAX = 60;
/** Spots in one plan: room for a full alliance and its free spots. */
export const PLAN_SPOTS_MAX = 200;

type Tile = Pick<MapPlanSpot, "x" | "y">;

/** Why the game refuses a spot there: its footprint is on another spot, on the castle's square, on a city, or
 * off the map. */
export type Blocked = "spot" | "castle" | "city" | "off";

/** From a footprint's centre tile to its edge tile: a spot's, and a turret's, the same size. */
export const SPOT = (PLACE_TILES - 1) / 2;
const CITY = (CITY_TILES - 1) / 2;
/** The castle's square with its turrets, tiles 490–510 on both axes: the turrets' outer edges. */
export const CASTLE_SQUARE = {
  lo: Math.min(...CASTLE_ZONE.map((p) => p.x)) - SPOT,
  hi: Math.max(...CASTLE_ZONE.map((p) => p.x)) + SPOT,
};

/** Whether a spot at `a` shares a tile with a square `half` tiles from its centre `b` to its edge. */
const meets = (a: Tile, b: Tile, half: number) =>
  Math.abs(a.x - b.x) <= SPOT + half && Math.abs(a.y - b.y) <= SPOT + half;

/** Whether two spots' footprints share a tile; side by side, they only touch. */
export const overlaps = (a: Tile, b: Tile) => meets(a, b, SPOT);

/** Why a spot at `at` breaks the game's placement rules beside `spots` (the one at index `except` left out,
 * when it is the spot being moved), or null when the game allows it. */
export function canPlace(
  at: Tile,
  spots: readonly Tile[],
  except: number | null = null,
): Blocked | null {
  const onGrid = (n: number) => n - SPOT >= GRID.first && n + SPOT <= GRID.last;
  if (!onGrid(at.x) || !onGrid(at.y)) return "off";
  const inCastle = (n: number) => n + SPOT >= CASTLE_SQUARE.lo && n - SPOT <= CASTLE_SQUARE.hi;
  if (inCastle(at.x) && inCastle(at.y)) return "castle";
  if (CITIES.some((c) => meets(at, c, CITY))) return "city";
  if (spots.some((s, i) => i !== except && overlaps(s, at))) return "spot";
  return null;
}

/** Each spot's reason, by index, or null where the game allows it: a saved plan from before these rules
 * opens with its blocked spots marked, and none can be saved. */
export const blockedSpots = (spots: readonly Tile[]): (Blocked | null)[] =>
  spots.map((s, i) => canPlace(s, spots, i));

const id = z.number().int().positive();
const tile = z.number().int().min(GRID.first).max(GRID.last);
const name = z.string().trim().min(1).max(PLAN_NAME_MAX);
const spot = z.object({ x: tile, y: tile, uid: id.nullable() }).strict();
const kept = (spots: MapPlanSpot[]) => spots.flatMap((s) => (s.uid === null ? [] : [s.uid]));

/** The route's writes: make a plan (empty or from members' current places), save its name and spots over `rev`, delete it, or undo that delete. */
export const mapPlanInput = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("create"),
      requestId: z.uuid(),
      kind: z.enum(MAP_PLAN_KINDS),
      name,
      from: z.enum(MAP_PLAN_STARTS).default("empty"),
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
        .refine((s) => blockedSpots(s).every((b) => b === null), "blocked")
        .refine((s) => new Set(kept(s)).size === kept(s).length, "kept_twice"),
    })
    .strict(),
  z.object({ action: z.literal("delete"), id, requestId: z.uuid() }).strict(),
  z.object({ action: z.literal("undo"), id, requestId: z.uuid() }).strict(),
]);
export type MapPlanInput = z.infer<typeof mapPlanInput>;
