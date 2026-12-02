// The map planner's editing steps (issue 1029, D176), with no React: where a tap lands, which spot it hits, and
// each change to the plan's spots. A spot is a 3 × 3 footprint placed by the game's rules (canPlace, issue
// 1076): a tap, nudge or typed place the game refuses changes nothing and shows its footprint in red with the
// reason. Like picking a piece and then a tile in a tactics game, a selected spot's move is aimed with one tap
// (its footprint previews green) and made with a second tap on the same tile; or the piece is dragged (issue
// 1113) and dropped on its new tile, which is the same move. "Add member" keeps a member of the roster who is
// on no spot in a new one near the view's centre. A member is kept in one spot at
// most: keeping them in another frees the first. A spot keeps its number for the life of the plan (issue
// 1118), the same on the screen, in the list and in the PNG: moving it renumbers nothing, a new spot takes the
// number after the highest the plan ever gave (issue 1135), so a removed one, the highest too, leaves a gap
// that is never filled, and Renumber closes the gaps in the numbers' order.
import { PLACE_TILES } from "@/config/kvk-map";
import { canPlace, numbered, PLAN_SPOTS_MAX, type Blocked } from "@/lib/private/map-plan-rules";
import type { MapPlanSpot } from "@/lib/schema-map-plans";

import { HALF, HIT_PX, projectIn, type Camera, type Size } from "./kvk-map-true-scale";

export type Spot = MapPlanSpot;
type Tile = { x: number; y: number };

/** A footprint the officer aimed at: where, and why the game refuses it (null: allowed). `n` counts the aims,
 * so a refusal on the same tile shakes again. */
export interface Ghost extends Tile {
  why: Blocked | null;
  n: number;
}

export interface PlanState {
  name: string;
  spots: Spot[];
  /** The highest number the plan has given (issue 1135): a new spot takes the next one; only Renumber lowers
   * it. */
  top: number;
  /** Each spot's key, by index in `spots`: a moved spot glides to its new tile, and only a new one is set down. */
  keys: number[];
  /** The selected spot, by index in `spots`. */
  selected: number | null;
  /** "Add spots" is on: a tap on the map's empty ground places one. */
  adding: boolean;
  /** The last aimed footprint: red with its reason, or green while a selected spot's move waits for its second
   * tap. */
  ghost: Ghost | null;
  /** How many footprints have been aimed: each aim's `n`, so a refusal shakes again and the typed X and Y show
   * the spot's real place again. */
  aims: number;
  /** Why the last change was refused. */
  notice: Blocked | "full" | "noRoom" | null;
}

export type PlanAction =
  | { type: "tap"; at: Tile; hit: number | null }
  | { type: "add"; at: Tile }
  | { type: "place"; uid: number; at: Tile }
  | { type: "next"; i: number }
  | { type: "select"; i: number }
  | { type: "move"; i: number; x: number; y: number }
  | { type: "keep"; i: number; uid: number | null }
  | { type: "remove"; i: number }
  | { type: "renumber" }
  | { type: "adding"; on: boolean }
  | { type: "name"; name: string };

/** The tile under a point of the plot, in pixels: beyond the grid too, where the game refuses a spot. */
export function tileAt(cam: Camera, { w, h }: Size, px: number, py: number) {
  return {
    x: Math.round(cam.cx + (px - w / 2) / cam.s),
    y: Math.round(cam.cy - (py - h / 2) / cam.s),
  };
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

/** "Add a spot next to it" looks this many tiles round the spot at most. */
const NEAR_MAX = 60;

/** The free tile nearest `o`, `from` tiles away or more (by tiles, then by straight distance; to the right,
 * then lower, on a tie), where the game allows a spot; null when none is within NEAR_MAX. */
function freeNear(spots: Spot[], o: Tile, from: number): Tile | null {
  for (let d = from; d <= NEAR_MAX; d++) {
    const ring: Tile[] = d === 0 ? [o] : [];
    for (let k = -d; k <= d; k++)
      ring.push(
        { x: o.x + d, y: o.y + k },
        { x: o.x - d, y: o.y + k },
        ...(Math.abs(k) < d
          ? [
              { x: o.x + k, y: o.y + d },
              { x: o.x + k, y: o.y - d },
            ]
          : []),
      );
    const far = (t: Tile) => (t.x - o.x) ** 2 + (t.y - o.y) ** 2;
    const best = ring
      .filter((t) => canPlace(t, spots) === null)
      .sort((a, b) => far(a) - far(b) || b.x - a.x || a.y - b.y)[0];
    if (best) return best;
  }
  return null;
}

/** The free tile nearest the spot at index `i`, beside it: "Add a spot next to it". */
export const nextTo = (spots: Spot[], i: number) => freeNear(spots, spots[i] as Spot, PLACE_TILES);

/** The tile a dragged piece is over: the pointer at (px, py) less where the piece was grabbed (`grab`, in
 * pixels from its point), so the piece stays under the finger as it was picked up; and why the game refuses
 * the spot at `i` there (null: allowed). */
export function dragTo(
  view: { cam: Camera; size: Size },
  spots: Spot[],
  i: number,
  grab: { dx: number; dy: number },
  px: number,
  py: number,
) {
  const at = tileAt(view.cam, view.size, px - grab.dx, py - grab.dy);
  return { ...at, why: canPlace(at, spots, i) };
}

/** Within this many pixels of the plot's edge, a dragged piece pans the map along (issue 1118). */
const EDGE_PX = 40;
/** The pan at the edge itself, in pixels a frame, once held RAMP_FRAMES; it grows from nothing at EDGE_PX
 * in, and starts at a fifth of that speed, so a short hold moves the map a little. */
const PAN_PX = 8;
const RAMP_FRAMES = 48;

/** How far to pan the map this frame, in pixels, for a piece dragged with the pointer at (px, py) on a plot
 * of `size`, held near the edge `held` frames so far: towards the edge it is near, faster the nearer and the
 * longer held; nothing away from the edges. */
export function edgePan(px: number, py: number, { w, h }: Size, held: number) {
  const speed = PAN_PX * Math.min(1, 0.2 + (0.8 * held) / RAMP_FRAMES);
  const along = (n: number, max: number) => {
    const into = n < EDGE_PX ? n - EDGE_PX : n > max - EDGE_PX ? n - (max - EDGE_PX) : 0;
    return (Math.max(-EDGE_PX, Math.min(EDGE_PX, into)) / EDGE_PX) * speed;
  };
  return { dx: along(px, w), dy: along(py, h) };
}

/** The roster's members kept in no spot yet, in the roster's order: "Add member" lists them. */
export const absentMembers = <M extends { uid: number }>(members: M[], spots: Spot[]) => {
  const on = new Set(spots.map((s) => s.uid));
  return members.filter((m) => !on.has(m.uid));
};

/** The member `uid` kept in the spot at `i`; the spot that kept them before is freed. */
const kept = (spots: Spot[], i: number, uid: number | null) =>
  spots.map((p, j) =>
    j === i ? { ...p, uid } : uid !== null && p.uid === uid ? { ...p, uid: null } : p,
  );

const aim = (s: PlanState, at: Tile, why: Blocked | null): PlanState => ({
  ...s,
  ghost: { ...at, why, n: s.aims + 1 },
  aims: s.aims + 1,
  notice: why,
});

/** A new spot at `to`, kept for `uid` (null: free), selected and set down; refused when the plan is full or
 * the game refuses it. */
function added(s: PlanState, to: Tile, uid: number | null = null): PlanState {
  const at = { x: Math.round(to.x), y: Math.round(to.y) };
  if (s.spots.length >= PLAN_SPOTS_MAX) return { ...s, notice: "full" };
  const why = canPlace(at, s.spots);
  if (why) return aim(s, at, why);
  const n = Math.max(s.top, ...s.spots.map((p) => p.n)) + 1;
  return {
    ...s,
    spots: [...kept(s.spots, -1, uid), { ...at, uid, n }],
    top: n,
    keys: [...s.keys, Math.max(-1, ...s.keys) + 1],
    selected: s.spots.length,
  };
}

/** A member placed by "Add member": a spot kept for them on the free tile nearest `at` (the view's centre),
 * selected so it can be dragged where it goes; or the notice that there is no free place near. */
function placed(s: PlanState, uid: number, at: Tile): PlanState {
  const to = freeNear(s.spots, { x: Math.round(at.x), y: Math.round(at.y) }, 0);
  if (s.spots.length >= PLAN_SPOTS_MAX) return { ...s, notice: "full" };
  return to ? added({ ...s, adding: false }, to, uid) : { ...s, notice: "noRoom" };
}

/** A new spot on the free tile nearest the one at `i`, or the notice that there is none near. */
function addedNext(s: PlanState, i: number): PlanState {
  const at = nextTo(s.spots, i);
  return at ? added(s, at) : { ...s, notice: "noRoom" };
}

/** The spot at `i` moved to `to`. A spot the game allows stops at a blocked tile, which shows red; one that is
 * already blocked (a plan saved before these rules) may move anywhere, to be moved off its blocked place. */
function moved(s: PlanState, i: number, to: Tile): PlanState {
  const at = { x: Math.round(to.x), y: Math.round(to.y) };
  const why = canPlace(at, s.spots, i);
  if (why && canPlace(s.spots[i] as Spot, s.spots, i) === null) return aim(s, at, why);
  return { ...s, spots: s.spots.map((p, j) => (j === i ? { ...p, ...at } : p)) };
}

/** A tap. On a spot, it selects it; a second tap on the selected spot puts it down, as in a tactics game. On
 * empty ground: with Add spots on, a new spot; with a spot selected, its move aimed, or made when the same
 * allowed tile is tapped again; else nothing. */
function tapped(s: PlanState, at: Tile, hit: number | null, was: Ghost | null): PlanState {
  if (hit !== null) return { ...s, selected: hit === s.selected && !s.adding ? null : hit };
  if (s.adding) return added(s, at);
  if (s.selected === null) return s;
  const why = canPlace(at, s.spots, s.selected);
  if (!why && was?.why === null && was.x === at.x && was.y === at.y)
    return moved(s, s.selected, at);
  return aim({ ...s, ghost: was }, at, why);
}

export function planStep(state: PlanState, a: PlanAction): PlanState {
  const s = { ...state, notice: null, ghost: null };
  switch (a.type) {
    case "tap":
      return tapped(s, a.at, a.hit, state.ghost);
    case "add":
      return added(s, a.at);
    case "place":
      return placed(s, a.uid, a.at);
    case "next":
      return addedNext(s, a.i);
    case "select":
      return { ...s, selected: a.i };
    case "move":
      return moved(s, a.i, a);
    case "keep":
      return { ...s, spots: kept(s.spots, a.i, a.uid) };
    case "remove":
      return {
        ...s,
        spots: s.spots.filter((_, i) => i !== a.i),
        keys: s.keys.filter((_, i) => i !== a.i),
        selected: null,
      };
    case "renumber":
      return { ...s, spots: numbered(s.spots, byNumber(s.spots)), top: s.spots.length };
    case "adding":
      return { ...s, adding: a.on };
    case "name":
      return { ...s, name: a.name };
  }
}

/** The spots' indexes in the order of their numbers: the list and the PNG read in this order. */
export const byNumber = (spots: Spot[]) =>
  spots.map((_, i) => i).sort((a, b) => (spots[a] as Spot).n - (spots[b] as Spot).n);

/** The numbers from 1 to the highest the plan has given that no spot holds: what Renumber closes. */
export function gapsOf(spots: Spot[], top: number) {
  const taken = new Set(spots.map((s) => s.n));
  const last = Math.max(top, ...taken);
  return Array.from({ length: last }, (_, k) => k + 1).filter((n) => !taken.has(n));
}

/** The unused-numbers line names this many at most; the rest are counted. */
export const GAPS_SHOWN = 10;
