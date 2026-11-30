// The officers' KvK map at true scale (issue 928, map A2, behind the `kvk-map-a2` flag), with no React: the
// camera (the view's centre in tiles and its scale in pixels per tile, the same on X and Y), its limits,
// Fit and Find, the castle's arrow and "map views away", and the marks. Places, the castle and its turrets
// are drawn at their footprint in tiles, so they grow with the zoom; marks, labels and tap targets keep the
// phone's pixel size (the square plot's sizes in kvk-map-art-size.ts, times PX). Nothing here is computed
// from how near the castle a member is: the castle's line measures the view, never a member (D163 amendment
// 2026-11-30b). A chosen member's place is kept in view from reading to reading (issue 1044).
import { CASTLE_ZONE, GRID, PLACE_TILES } from "@/config/kvk-map";

import { RING } from "./kvk-map-art-size";
import {
  edgesOf,
  HIT,
  inGrid,
  passes,
  type Box,
  type Filters,
  type Marker,
  type Point,
  type SceneData,
  type SceneDot,
} from "./kvk-map-view";

/** Pixels per plot unit of the square plot at 360 px: every mark, label and tap target keeps that size. */
export const PX = 2.93;
/** A tap target, in pixels: two marks are never nearer than this. */
export const HIT_PX = HIT * PX;
/** The closest zoom shows this many tiles across the plot's shorter side. */
const CLOSEST_TILES = 15;
/** Find frames its member in this many tiles across the shorter side. */
const FIND_TILES = 40;
/** Fit's margin round what it frames, in pixels: room for a label beside an edge mark. */
const PAD = 12 * PX;
/** The castle's arrow stays this far inside the plot's edge, in pixels. */
const ARROW_INSET = 22;

/** The grid's outer edges, in tiles: tile n covers n − 0.5 to n + 0.5. */
export const EDGE = { lo: GRID.first - 0.5, hi: GRID.last + 0.5 } as const;
const MIDDLE = (EDGE.lo + EDGE.hi) / 2;

/** Half a place's side, in tiles. */
export const HALF = PLACE_TILES / 2;
/** The turrets round the castle's point, in tiles. */
export const TURRETS = CASTLE_ZONE.filter((p) => p.name !== "castle").map((p) => ({
  dx: p.x - CASTLE_ZONE[0].x,
  dy: p.y - CASTLE_ZONE[0].y,
}));
/** From the castle's point to the outer edge of its turrets, in tiles: 10.5 (21 × 21 tiles). */
export const CASTLE_HALF =
  Math.max(...TURRETS.map((t) => Math.max(Math.abs(t.dx), Math.abs(t.dy)))) + HALF;

export interface Size {
  w: number;
  h: number;
}
/** The view: its centre in tiles and its scale in pixels per tile, on both axes. */
export interface Camera {
  cx: number;
  cy: number;
  s: number;
}

/** The widest zoom shows the whole grid on the plot's shorter side with Fit's margin round it, so a place on
 * the grid's edge is drawn whole; the closest, CLOSEST_TILES. */
export function limitsOf({ w, h }: Size) {
  const short = Math.min(w, h);
  return { min: (short - 2 * PAD) / (EDGE.hi - EDGE.lo), max: short / CLOSEST_TILES };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** The one rule every view follows: the scale inside the limits, and the grid filling the plot on an axis
 * where it is wider than the plot, else centred on it (the sides beyond it are not the game's map). */
export function clampCam(cam: Camera, size: Size): Camera {
  const { min, max } = limitsOf(size);
  const s = clamp(cam.s, min, max);
  const on = (c: number, px: number) => {
    const half = px / 2 / s;
    return 2 * half >= EDGE.hi - EDGE.lo ? MIDDLE : clamp(c, EDGE.lo + half, EDGE.hi - half);
  };
  return { cx: on(cam.cx, size.w), cy: on(cam.cy, size.h), s };
}

/** Tiles to plot pixels; Y grows upward on the game's grid. */
export const projectIn =
  (cam: Camera, { w, h }: Size) =>
  (x: number, y: number): Point => ({
    cx: w / 2 + (x - cam.cx) * cam.s,
    cy: h / 2 - (y - cam.cy) * cam.s,
  });

/** d3-zoom's transform draws (x, −y) in tiles at k·(x, −y) + (x, y) pixels; the camera is the same view. */
export const toTransform = (cam: Camera, { w, h }: Size) => ({
  k: cam.s,
  x: w / 2 - cam.cx * cam.s,
  y: h / 2 + cam.cy * cam.s,
});
export const fromTransform = (t: { k: number; x: number; y: number }, { w, h }: Size): Camera => ({
  cx: (w / 2 - t.x) / t.k,
  cy: (t.y - h / 2) / t.k,
  s: t.k,
});

/** What Fit frames: the castle, the places (members', or a plan's spots) and the other alliances' centres. */
export type Framed = Pick<SceneData, "castle"> & {
  dots: readonly { x: number; y: number }[];
  clusters: readonly { x: number; y: number }[];
};

/** Fit: centred on the castle, every member's footprint, the castle with its turrets and the other
 * alliances' centres inside the grid in view, on both axes, at one scale. */
export function fitOf(data: Framed, size: Size): Camera {
  const { x, y } = data.castle;
  const centres = data.clusters.map((c) => ({ x: inGrid(c.x), y: inGrid(c.y) }));
  const points = [...data.dots, ...centres];
  const rx = Math.max(CASTLE_HALF, ...points.map((p) => Math.abs(p.x - x) + HALF));
  const ry = Math.max(CASTLE_HALF, ...points.map((p) => Math.abs(p.y - y) + HALF));
  const s = Math.min((size.w - 2 * PAD) / (2 * rx), (size.h - 2 * PAD) / (2 * ry));
  return clampCam({ cx: x, cy: y, s }, size);
}

/** Find: the member in the middle, FIND_TILES across the shorter side. */
export const foundAt = (p: { x: number; y: number }, size: Size): Camera =>
  clampCam({ cx: p.x, cy: p.y, s: Math.min(size.w, size.h) / FIND_TILES }, size);

/** The view that keeps places on the plot (issue 1044): null when they are all inside Fit's margin, else
 * centred on them at the same scale, or zoomed out as far as they need. A chosen member's new place at
 * another reading; an older place tapped, with the member's newest one. */
export function keptInView(
  cam: Camera,
  size: Size,
  places: readonly { x: number; y: number }[],
): Camera | null {
  const at = projectIn(cam, size);
  const inside = places.every((p) => {
    const { cx, cy } = at(p.x, p.y);
    return cx >= PAD && cx <= size.w - PAD && cy >= PAD && cy <= size.h - PAD;
  });
  if (inside || places.length === 0) return null;
  const [xs, ys] = [places.map((p) => p.x), places.map((p) => p.y)];
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.min(
    cam.s,
    (size.w - 2 * PAD) / (x2 - x1 + 2 * HALF),
    (size.h - 2 * PAD) / (y2 - y1 + 2 * HALF),
  );
  return clampCam({ cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, s }, size);
}

/** Two views are the same when they differ by less than a pixel. */
export const sameView = (a: Camera, b: Camera, size: Size) => {
  const [p, q] = [toTransform(a, size), toTransform(b, size)];
  return Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) < 1 && Math.abs(a.s / b.s - 1) < 0.001;
};

/** What + and − can still do, and whether the view is Fit's. */
export function zoomOf(cam: Camera, fit: Camera, size: Size) {
  const { min, max } = limitsOf(size);
  return { fit: sameView(cam, fit, size), canIn: cam.s < max * 0.999, canOut: cam.s > min * 1.001 };
}

/** The plot's edges in map squares, inside the grid, as the words under it name them. */
export function edgesIn(cam: Camera, size: Size) {
  const across = edgesOf({ cx: cam.cx, cy: cam.cy, span: size.w / cam.s });
  const down = edgesOf({ cx: cam.cx, cy: cam.cy, span: size.h / cam.s });
  return { x1: across.x1, x2: across.x2, y1: down.y1, y2: down.y2 };
}

/** The grid on the plot, in pixels: where the game's map is. */
export function gridBox(cam: Camera, size: Size): Box {
  const at = projectIn(cam, size);
  const [a, b] = [at(EDGE.lo, EDGE.hi), at(EDGE.hi, EDGE.lo)];
  return { x: a.cx, y: a.cy, w: b.cx - a.cx, h: b.cy - a.cy };
}

/** Where a label may go: on the plot and on the grid, so no label crosses the grid's edge. */
export function labelRoom(cam: Camera, size: Size): Box {
  const g = gridBox(cam, size);
  const [x1, y1] = [Math.max(0, g.x), Math.max(0, g.y)];
  const [x2, y2] = [Math.min(size.w, g.x + g.w), Math.min(size.h, g.y + g.h)];
  return { x: x1, y: y1, w: Math.max(0, x2 - x1), h: Math.max(0, y2 - y1) };
}

/** The castle off the plot: the arrow's point and direction at the plot's edge, and how many map views
 * away it is. */
export interface CastleAway {
  at: Point;
  /** The arrow's direction, in degrees clockwise from pointing right. */
  angle: number;
  views: number;
}

/**
 * The castle's arrow and line (D163 amendment 2026-11-30b). The castle is in view while any part of it with
 * its turrets is on the plot: then nothing more is drawn or said. Off the plot, the arrow sits where the line
 * from the plot's middle to the castle's point meets the plot's edge, inset, and the line says how many map
 * views away it is: the larger of the horizontal offset in plot widths and the vertical offset in plot
 * heights, rounded, at least 1. It measures the view, from the plot's middle, never a member.
 */
export function castleAway(cam: Camera, size: Size, castle: { x: number; y: number }) {
  const p = projectIn(cam, size)(castle.x, castle.y);
  const r = CASTLE_HALF * cam.s;
  const seen = p.cx + r >= 0 && p.cx - r <= size.w && p.cy + r >= 0 && p.cy - r <= size.h;
  if (seen) return null;
  const [dx, dy] = [p.cx - size.w / 2, p.cy - size.h / 2];
  const views = Math.max(Math.abs(dx) / size.w, Math.abs(dy) / size.h);
  const room = (half: number, d: number) =>
    d === 0 ? Infinity : Math.max(0, half - ARROW_INSET) / Math.abs(d);
  const t = Math.min(room(size.w / 2, dx), room(size.h / 2, dy));
  return {
    at: { cx: size.w / 2 + dx * t, cy: size.h / 2 + dy * t },
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    views: Math.max(1, Math.round(views)),
  } satisfies CastleAway;
}

/**
 * The castle's X and Y marks in the strips below and left of the plot (issue 928, reviews of 2026-11-29 and
 * 2026-11-30), in the plot's pixels: where its point is across and down the plot, or null where it is off the
 * plot on that axis. A group's mark can cover the small castle at Fit; these marks are outside the plot, so
 * no mark or label sits on them. They show while the castle is in view; off it, its arrow does instead.
 */
export function castleTicks(cam: Camera, size: Size, castle: { x: number; y: number }) {
  if (castleAway(cam, size, castle)) return null;
  const p = projectIn(cam, size)(castle.x, castle.y);
  const on = (v: number, max: number) => (v >= 0 && v <= max ? v : null);
  return { across: on(p.cx, size.w), down: on(p.cy, size.h) };
}

/** Which events d3-zoom takes: a mouse or pen drag with the main button, the wheel only with Ctrl or ⌘ (a
 * trackpad's pinch sends Ctrl), and two fingers. One finger and a plain wheel stay the page's, so scrolling
 * the page never gets stuck on the map; in the expanded layer (MapExpand.tsx), where there is no page to
 * scroll, one finger moves the map too. */
export function gestureOf(e: Event, expanded = false): boolean {
  if (e.type === "wheel") return (e as WheelEvent).ctrlKey || (e as WheelEvent).metaKey;
  if (e.type.startsWith("touch")) return (e as TouchEvent).touches.length >= (expanded ? 1 : 2);
  const m = e as MouseEvent;
  return m.button === 0 && !m.ctrlKey;
}

/** How far one wheel event zooms, in powers of 2: a mouse wheel's notch at most √2 times, a pinch smoothly. */
export const wheelOf = (e: Pick<WheelEvent, "deltaY" | "deltaMode">) =>
  clamp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.01), -0.5, 0.5);

const far = (a: Point, b: Point) => Math.hypot(a.cx - b.cx, a.cy - b.cy);

/**
 * The marks at a view (review of map A2, fix 1): first, in name order, each member joins the nearest mark
 * closer than a tap target, else starts one. Then each group's mark moves to its member nearest the group's
 * average place, if it stays a tap target from every other mark; each member then joins the nearest mark, and
 * one a tap target or more from every mark starts its own. A mark is always at a member's own stored place,
 * two marks are never nearer than a tap target, and the castle never picks a group. `members` are indexes in
 * `dots`, in name order; the mark is drawn at `cx`, `cy`.
 */
export function marksOf(data: SceneData, cam: Camera, size: Size, filters: Filters): Marker[] {
  const at = projectIn(cam, size);
  const shown = data.dots.flatMap((d, i) => (passes(d, filters, data) ? [i] : []));
  const p = new Map(
    shown.map((i) => {
      const d = data.dots[i] as SceneDot;
      return [i, at(d.x, d.y)];
    }),
  );
  const pos = (i: number) => p.get(i) as Point;
  // 1. Seeds, in name order.
  const groups: number[][] = [];
  for (const i of shown) {
    const near = groups
      .map((g) => ({ g, d: far(pos(g[0] as number), pos(i)) }))
      .filter(({ d }) => d < HIT_PX)
      .sort((a, b) => a.d - b.d)[0];
    if (near) near.g.push(i);
    else groups.push([i]);
  }
  // 2. Each group's mark at its member nearest the group's average place, when it keeps its distance.
  const anchors = groups.map((g) => g[0] as number);
  groups.forEach((g, n) => {
    if (g.length < 2) return;
    const mean = {
      cx: g.reduce((a, i) => a + pos(i).cx, 0) / g.length,
      cy: g.reduce((a, i) => a + pos(i).cy, 0) / g.length,
    };
    const best = [...g].sort((a, b) => far(pos(a), mean) - far(pos(b), mean))[0] as number;
    const clear = anchors.every((o, m) => m === n || far(pos(o), pos(best)) >= HIT_PX);
    if (clear) anchors[n] = best;
  });
  // 3. Each member to the nearest mark; one a tap target or more from every mark starts its own.
  const members = anchors.map((a) => [a]);
  for (const i of shown) {
    if (anchors.includes(i)) continue;
    const near = anchors
      .map((a, n) => ({ n, d: far(pos(a), pos(i)) }))
      .sort((a, b) => a.d - b.d)[0];
    if (near && near.d < HIT_PX) (members[near.n] as number[]).push(i);
    else {
      anchors.push(i);
      members.push([i]);
    }
  }
  const m = (RING / 2) * PX;
  return anchors
    .map((a, n) => ({ ...pos(a), members: (members[n] as number[]).sort((x, y) => x - y) }))
    .filter((k) => k.cx >= -m && k.cx <= size.w + m && k.cy >= -m && k.cy <= size.h + m);
}
