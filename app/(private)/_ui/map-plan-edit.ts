// The map planner's editing steps (issue 1029, D176), with no React: where a tap lands, which spot it hits, and
// each change to the plan's spots. A spot is a 3 × 3 footprint on the 1–1000 grid; a change that would overlap
// another spot or pass PLAN_SPOTS_MAX is refused with a notice and changes nothing. A member is kept in one
// spot at most: keeping them in another frees the first. Spots are numbered in reading order (top row first,
// then left to right), the same on the screen and in the PNG.
import { GRID, PLACE_TILES } from "@/config/kvk-map";
import { overlaps, PLAN_SPOTS_MAX } from "@/lib/private/map-plan-rules";
import type { MapPlanSpot } from "@/lib/schema-map-plans";

import { HALF, HIT_PX, projectIn, type Camera, type Size } from "./kvk-map-true-scale";

export type Spot = MapPlanSpot;

/** From one spot to the next in a neat row: footprints side by side, no gap. */
export const PLACE_STEP = PLACE_TILES;

export interface PlanState {
  name: string;
  spots: Spot[];
  /** The selected spot, by index in `spots`. */
  selected: number | null;
  /** "Add spots" is on: a tap on the map's empty ground places one. */
  adding: boolean;
  /** Why the last change was refused. */
  notice: "overlap" | "full" | null;
}

export type PlanAction =
  | { type: "tap"; at: { x: number; y: number }; hit: number | null }
  | { type: "add"; at: { x: number; y: number } }
  | { type: "select"; i: number }
  | { type: "move"; i: number; x: number; y: number }
  | { type: "keep"; i: number; uid: number | null }
  | { type: "remove"; i: number }
  | { type: "adding"; on: boolean }
  | { type: "name"; name: string };

const onGrid = (n: number) => Math.min(GRID.last, Math.max(GRID.first, Math.round(n)));

/** The tile under a point of the plot, in pixels: the nearest one on the grid. */
export function tileAt(cam: Camera, { w, h }: Size, px: number, py: number) {
  return { x: onGrid(cam.cx + (px - w / 2) / cam.s), y: onGrid(cam.cy - (py - h / 2) / cam.s) };
}

/** The spot a tap at (px, py) hits: the nearest whose footprint, or tap target when the footprint is smaller,
 * holds the point; null when none does. */
export function hitAt(spots: Spot[], cam: Camera, size: Size, px: number, py: number) {
  const at = projectIn(cam, size);
  const reach = Math.max(HALF * cam.s, HIT_PX / 2);
  let best: { i: number; d: number } | null = null;
  spots.forEach((s, i) => {
    const p = at(s.x, s.y);
    const [dx, dy] = [Math.abs(p.cx - px), Math.abs(p.cy - py)];
    const d = Math.hypot(dx, dy);
    if (dx <= reach && dy <= reach && (!best || d < best.d)) best = { i, d };
  });
  return (best as { i: number } | null)?.i ?? null;
}

const clash = (spots: Spot[], at: { x: number; y: number }, except: number | null = null) =>
  spots.some((s, i) => i !== except && overlaps(s, at));

const refused = (state: PlanState, notice: PlanState["notice"]): PlanState => ({
  ...state,
  notice,
});

/** A new free spot at `at`, selected; refused when the plan is full or it would overlap a spot. */
function added(s: PlanState, to: { x: number; y: number }): PlanState {
  const at = { x: onGrid(to.x), y: onGrid(to.y) };
  if (s.spots.length >= PLAN_SPOTS_MAX) return refused(s, "full");
  if (clash(s.spots, at)) return refused(s, "overlap");
  return { ...s, spots: [...s.spots, { ...at, uid: null }], selected: s.spots.length };
}

export function planStep(state: PlanState, a: PlanAction): PlanState {
  const s = { ...state, notice: null };
  switch (a.type) {
    case "tap":
      if (a.hit !== null) return { ...s, selected: a.hit };
      return s.adding ? added(s, a.at) : { ...s, selected: null };
    case "add":
      return added(s, a.at);
    case "select":
      return { ...s, selected: a.i };
    case "move": {
      const at = { x: onGrid(a.x), y: onGrid(a.y) };
      if (clash(s.spots, at, a.i)) return refused(s, "overlap");
      return { ...s, spots: s.spots.map((p, i) => (i === a.i ? { ...p, ...at } : p)) };
    }
    case "keep":
      return {
        ...s,
        spots: s.spots.map((p, i) =>
          i === a.i
            ? { ...p, uid: a.uid }
            : a.uid !== null && p.uid === a.uid
              ? { ...p, uid: null }
              : p,
        ),
      };
    case "remove":
      return { ...s, spots: s.spots.filter((_, i) => i !== a.i), selected: null };
    case "adding":
      return { ...s, adding: a.on };
    case "name":
      return { ...s, name: a.name };
  }
}

/** The spots' indexes in reading order: the top row first (Y grows upward), then left to right. Its place in
 * this list, from 1, is a spot's number. */
export const readingOrder = (spots: Spot[]) =>
  spots
    .map((_, i) => i)
    .sort((a, b) => {
      const [p, q] = [spots[a] as Spot, spots[b] as Spot];
      return q.y - p.y || p.x - q.x;
    });
