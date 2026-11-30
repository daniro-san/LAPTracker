// The officers' KvK map at true scale (issue 928, map A2, behind the `kvk-map-a2` flag), with no React: the
// camera (the view's centre in tiles and its scale in pixels per tile, the same on X and Y), its limits,
// Fit and Find, the castle's arrow and "map views away", and the marks. Places, the castle and its turrets
// are drawn at their footprint in tiles, so they grow with the zoom; marks, labels and tap targets keep the
// phone's pixel size (the square plot's sizes in kvk-map-art-size.ts, times PX). Nothing here is computed
// from how near the castle a member is: the castle's line measures the view, never a member (D163 amendment
// 2026-11-30b). A chosen member's place is kept in view from reading to reading (issue 1044).
import { CASTLE_ZONE, GRID, PLACE_TILES } from "@/config/kvk-map";
import { inTheMud } from "@/lib/kvk-mud";

import { ENGRAVED, RING } from "./kvk-map-art-size";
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
/** The closest zoom shows this many tiles across a 360 px phone's plot (the approved prototype's): about 29
 * pixels a tile, on every plot, so bases 3 tiles apart stand apart there. */
const CLOSEST_TILES = 10;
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
 * the grid's edge is drawn whole; the closest, CLOSEST_TILES across a phone's plot, at most. */
export function limitsOf({ w, h }: Size) {
  const short = Math.min(w, h);
  return {
    min: (short - 2 * PAD) / (EDGE.hi - EDGE.lo),
    max: Math.min(short, 100 * PX) / CLOSEST_TILES,
  };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const far = (a: Point, b: Point) => Math.hypot(a.cx - b.cx, a.cy - b.cy);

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

/** The scale at which Fit shows a point's footprint, centred on the castle. */
const scaleFor = (p: { x: number; y: number }, c: { x: number; y: number }, size: Size) =>
  Math.min(
    (size.w - 2 * PAD) / (2 * Math.max(CASTLE_HALF, Math.abs(p.x - c.x) + HALF)),
    (size.h - 2 * PAD) / (2 * Math.max(CASTLE_HALF, Math.abs(p.y - c.y) + HALF)),
  );

/** Fit of everything: centred on the castle, every footprint, the castle with its turrets and the other
 * alliances' centres inside the grid in view, on both axes, at one scale. */
export function fitAllOf(data: Framed, size: Size): Camera {
  const centres = data.clusters.map((c) => ({ x: inGrid(c.x), y: inGrid(c.y) }));
  const s = Math.min(
    scaleFor(data.castle, data.castle, size),
    ...[...data.dots, ...centres].map((p) => scaleFor(p, data.castle, size)),
  );
  return clampCam({ ...{ cx: data.castle.x, cy: data.castle.y }, s }, size);
}

/** Fit to most: it always holds this share of the members (and every other alliance's centre), and leaves
 * out the rest only when holding them too would make the view more than FAR_WIDER times as wide. */
const MOST = 0.9;
const FAR_WIDER = 2;

/**
 * Fit (D163 amendment 2026-11-30f): centred on the castle, at the scale that holds MOST of the members, the
 * castle and every other alliance's centre, unless holding every member is at most FAR_WIDER times as wide:
 * then all of them. So
 * one member far from the rest never shrinks everyone else into one mark; those left out are past the edge
 * (`pastEdgeOf`). Never a member's distance: only how wide the view must be.
 */
export function fitOf(data: Framed, size: Size): Camera {
  const all = fitAllOf(data, size);
  const needs = data.dots.map((p) => scaleFor(p, data.castle, size)).sort((a, b) => b - a);
  const kept = needs[Math.ceil(MOST * needs.length) - 1];
  if (kept === undefined) return all;
  // Every other alliance's centre stays in view: Fit never leaves an alliance out with no arrow.
  const centres = data.clusters.map((c) =>
    scaleFor({ x: inGrid(c.x), y: inGrid(c.y) }, data.castle, size),
  );
  const s = Math.min(scaleFor(data.castle, data.castle, size), kept, ...centres);
  return s > FAR_WIDER * all.s ? clampCam({ cx: data.castle.x, cy: data.castle.y, s }, size) : all;
}

/** The members (indexes in `dots`) whose footprint is not wholly on the plot at `cam`. */
export function offPlot(data: Framed, cam: Camera, size: Size): number[] {
  const at = projectIn(cam, size);
  const r = HALF * cam.s;
  return data.dots.flatMap((d, i) => {
    const p = at(d.x, d.y);
    return p.cx - r < 0 || p.cx + r > size.w || p.cy - r < 0 || p.cy + r > size.h ? [i] : [];
  });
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
  return { ...edgeAt(p, size), views: Math.max(1, Math.round(views)) } satisfies CastleAway;
}

/** Where the line from the plot's middle to a point off the plot meets its edge, inset, and its direction in
 * degrees clockwise from pointing right. */
function edgeAt(p: Point, size: Size, inset = ARROW_INSET) {
  const [dx, dy] = [p.cx - size.w / 2, p.cy - size.h / 2];
  const room = (half: number, d: number) =>
    d === 0 ? Infinity : Math.max(0, half - inset) / Math.abs(d);
  const t = Math.min(room(size.w / 2, dx), room(size.h / 2, dy));
  return {
    at: { cx: size.w / 2 + dx * t, cy: size.h / 2 + dy * t },
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

/** Members past the plot's edge, as marks at the edge: each holds the members whose edge points are nearer
 * than a tap target, in name order, with the direction of their first. Says how many, never how far. */
export function pastEdgeOf(data: Framed, cam: Camera, size: Size, members: number[]) {
  const at = projectIn(cam, size);
  const marks: { at: Point; angle: number; members: number[] }[] = [];
  for (const i of members) {
    const d = data.dots[i];
    if (!d) continue;
    const e = edgeAt(at(d.x, d.y), size, HIT_PX / 2);
    const near = marks.find((m) => far(m.at, e.at) < HIT_PX);
    if (near) near.members.push(i);
    else marks.push({ ...e, members: [i] });
  }
  return marks;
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

/** The castle's picture's side in pixels: its symbol's zoomed out, growing round the same point so its
 * drawing covers its 21 × 21 tiles up close, with no jump where one takes over from the other. */
export const castleSide = (cam: Camera) =>
  Math.max(ENGRAVED.castleSymbol * PX, 2 * CASTLE_HALF * cam.s) / ENGRAVED.castleSpan;

/** A turret's side in pixels, by the castle's rule: its symbol, then its 3 × 3 tiles. Null while the castle is
 * still a symbol: the symbol stands for the castle with its turrets, so none sits on it. */
export const turretSide = (cam: Camera) =>
  2 * CASTLE_HALF * cam.s < ENGRAVED.castleSymbol * PX
    ? null
    : Math.max(ENGRAVED.turretSymbol * PX, PLACE_TILES * cam.s);

/** A turret's word, from its name in config/kvk-map.ts ("north turret" → north). */
export type TurretName = "north" | "south" | "east" | "west";
const turretOf = (name: string) => name.split(" ")[0] as TurretName;

/** The turrets on the plot (CASTLE_ZONE's points, config/kvk-map.ts): each one's name and point in pixels,
 * and their side; null while the castle is a symbol. One rule for their drawing, targets and name tag. */
export function turretsAt(cam: Camera, size: Size) {
  const side = turretSide(cam);
  if (side === null) return null;
  const to = projectIn(cam, size);
  const at = CASTLE_ZONE.slice(1).map((t) => ({ name: turretOf(t.name), ...to(t.x, t.y) }));
  return { side, at };
}

/** A base's ground is drawn at its 3 × 3 tiles once it is as wide as a tap target, so bases side by side
 * touch; null before. */
export const groundSide = (cam: Camera) =>
  PLACE_TILES * cam.s >= HIT_PX ? PLACE_TILES * cam.s : null;

/** How much of the plot an opened group's members fill, on the side that fills first. */
const FILL = 0.66;

/**
 * Where tapping a group goes (the approved prototype's rule): the view its members fill, closer than now
 * and no closer than the closest zoom, when that parts them into two marks or more. Null when no closer view
 * parts them: their list opens instead.
 */
export function openedAt(
  data: SceneData,
  members: number[],
  cam: Camera,
  size: Size,
  filters: Filters,
): Camera | null {
  const at = members.flatMap((i) => data.dots[i] ?? []);
  if (at.length < 2) return null;
  const [xs, ys] = [at.map((d) => d.x), at.map((d) => d.y)];
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const fill = (px: number, tiles: number) => (tiles === 0 ? Infinity : (px * FILL) / tiles);
  const s = Math.min(limitsOf(size).max, fill(size.w, x2 - x1), fill(size.h, y2 - y1));
  if (s <= cam.s * 1.001) return null;
  const next = clampCam({ cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, s }, size);
  const parts = marksOf(data, next, size, filters).filter((m) =>
    m.members.some((i) => members.includes(i)),
  );
  return parts.length >= 2 ? next : null;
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

type Pos = (i: number) => Point;

/** 1. Seeds, in name order: each member joins the nearest group closer than a tap target whose first member
 * is on the same side of the mud's edge, else starts one. */
function seedsOf(shown: number[], pos: Pos, side: (i: number) => boolean): number[][] {
  const groups: number[][] = [];
  for (const i of shown) {
    const near = groups
      .filter((g) => side(g[0] as number) === side(i))
      .map((g) => ({ g, d: far(pos(g[0] as number), pos(i)) }))
      .filter(({ d }) => d < HIT_PX)
      .sort((a, b) => a.d - b.d)[0];
    if (near) near.g.push(i);
    else groups.push([i]);
  }
  return groups;
}

/** 2. Each group's mark at its member nearest the group's average place, when it keeps its distance. */
function anchorsOf(groups: number[][], pos: Pos): number[] {
  const anchors = groups.map((g) => g[0] as number);
  groups.forEach((g, n) => {
    if (g.length < 2) return;
    const mean = {
      cx: g.reduce((a, i) => a + pos(i).cx, 0) / g.length,
      cy: g.reduce((a, i) => a + pos(i).cy, 0) / g.length,
    };
    const best = [...g].sort((a, b) => far(pos(a), mean) - far(pos(b), mean))[0] as number;
    if (anchors.every((o, m) => m === n || far(pos(o), pos(best)) >= HIT_PX)) anchors[n] = best;
  });
  return anchors;
}

/** The castle's drawn box in pixels: what no mark may cover (review of 2026-11-30, item 2). */
export function castleBox(cam: Camera, size: Size, castle: { x: number; y: number }): Box {
  const c = projectIn(cam, size)(castle.x, castle.y);
  const side = castleSide(cam);
  const [w, h] = [side * ENGRAVED.castleSpan, side * 0.9];
  return { x: c.cx - w / 2, y: c.cy - h / 2, w, h };
}

type Placed = Point & { members: number[]; side: boolean; place?: Point };

/** Whether a tap circle at `p` reaches the castle's box. */
const onCastle = (p: Point, box: Box) =>
  Math.hypot(
    p.cx - Math.max(box.x, Math.min(p.cx, box.x + box.w)),
    p.cy - Math.max(box.y, Math.min(p.cy, box.y + box.h)),
  ) <
  HIT_PX / 2;

/** Moves a ring to `to`, keeping where it belongs. */
const moveTo = (m: Placed, to: Point) => {
  m.place ??= { cx: m.cx, cy: m.cy };
  [m.cx, m.cy] = [to.cx, to.cy];
};

/** Rings split at the mud's edge (one each side) nearer than a tap target move apart, each towards its own
 * side by half the gap, or a ring by all of it beside a building, which never moves (panel, round 2). */
function apartAtMudEdge(marks: Placed[]) {
  for (const [i, a] of marks.entries())
    for (const b of marks.slice(i + 1)) {
      const d = far(a, b);
      const rings = [a, b].filter((m) => m.members.length > 1);
      if (a.side === b.side || d >= HIT_PX || rings.length === 0) continue;
      const [ux, uy] = d === 0 ? [0, 1] : [(a.cx - b.cx) / d, (a.cy - b.cy) / d];
      const step = (HIT_PX - d) / rings.length;
      for (const m of rings) {
        const k = m === a ? step : -step;
        moveTo(m, { cx: m.cx + ux * k, cy: m.cy + uy * k });
      }
    }
}

/** Where a ring may stand round the castle's box: every 15°, just clear of it, then a step further out each
 * time. */
function aroundCastle(box: Box): Point[] {
  const r = HIT_PX / 2;
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
  return [0, 1, 2, 3, 4, 6, 8].flatMap((k) =>
    Array.from({ length: 24 }, (_, n) => {
      const a = (n * Math.PI) / 12;
      const [ux, uy] = [Math.cos(a), Math.sin(a)];
      // Just past the box's edge along this direction, then the tap circle's radius and k half-steps more.
      const edge = Math.min(
        ux === 0 ? Infinity : box.w / 2 / Math.abs(ux),
        uy === 0 ? Infinity : box.h / 2 / Math.abs(uy),
      );
      const out = edge + r + (k * HIT_PX) / 2;
      return { cx: cx + ux * out, cy: cy + uy * out };
    }),
  );
}

/** A ring whose tap circle would reach the castle's drawing goes to the nearest point round it, on the plot,
 * that is clear of the castle and a tap target from every other mark (panel, round 2). A building never moves,
 * and nor does a ring holding a place inside the castle's own square (D163). */
function offCastle(marks: Placed[], box: Box, size: Size, inside: (m: Placed) => boolean) {
  const r = HIT_PX / 2;
  const spots = aroundCastle(box).filter(
    (q) => q.cx >= r && q.cx <= size.w - r && q.cy >= r && q.cy <= size.h - r && !onCastle(q, box),
  );
  for (const m of marks) {
    if (m.members.length < 2 || inside(m) || !onCastle(m, box)) continue;
    const p = { cx: m.cx, cy: m.cy };
    const free = (q: Point) => marks.every((o) => o === m || far(o, q) >= HIT_PX);
    const near = [...spots].sort((a, b) => far(a, p) - far(b, p));
    const best = near.find(free) ?? near[0];
    if (best) moveTo(m, best);
  }
}

/**
 * The marks at a view (review of map A2, fix 1; panel review of 2026-11-30, items 2 and 3): first, in name
 * order, each member joins the nearest mark closer than a tap target on the same side of the mud's edge,
 * else starts one. Then each group's mark moves to its member nearest the group's average place, if it stays
 * a tap target from every other mark; each member then joins the nearest mark on its side of the mud's edge,
 * and one a tap target or more from it starts its own. So a group never mixes members in the mud with
 * members outside it. A building is always at its member's own stored place. A ring may stand off its place,
 * with `place` where it belongs: away from a ring across the mud's edge, or just outside the castle's
 * drawing, always a tap target from every other mark. The castle never picks a group.
 * `members` are indexes in `dots`, in name order.
 */
export function marksOf(data: SceneData, cam: Camera, size: Size, filters: Filters): Marker[] {
  const at = projectIn(cam, size);
  const shown = data.dots.flatMap((d, i) => (passes(d, filters, data) ? [i] : []));
  const p = new Map(
    shown.map((i) => [i, at((data.dots[i] as SceneDot).x, (data.dots[i] as SceneDot).y)]),
  );
  const pos: Pos = (i) => p.get(i) as Point;
  const side = (i: number) => inTheMud(data.dots[i] as SceneDot);
  const anchors = anchorsOf(seedsOf(shown, pos, side), pos);
  // 3. Each member to the nearest mark on its side of the mud's edge.
  const members = anchors.map((a) => [a]);
  for (const i of shown) {
    if (anchors.includes(i)) continue;
    const near = anchors
      .map((a, n) => ({ n, d: side(a) === side(i) ? far(pos(a), pos(i)) : Infinity }))
      .sort((a, b) => a.d - b.d)[0];
    if (near && near.d < HIT_PX) (members[near.n] as number[]).push(i);
    else {
      anchors.push(i);
      members.push([i]);
    }
  }
  const placed: Placed[] = anchors.map((a, n) => ({
    ...pos(a),
    members: (members[n] as number[]).sort((x, y) => x - y),
    side: side(a),
  }));
  apartAtMudEdge(placed);
  // A ring holding a place inside the castle's own square stays where it is (D163).
  const inCastle = (k: Placed) =>
    k.members.some((i) => {
      const d = data.dots[i] as SceneDot;
      return Math.max(Math.abs(d.x - data.castle.x), Math.abs(d.y - data.castle.y)) <= CASTLE_HALF;
    });
  offCastle(placed, castleBox(cam, size, data.castle), size, inCastle);
  const m = (RING / 2) * PX;
  return placed
    .map(({ side: _, ...k }) => k)
    .filter((k) => k.cx >= -m && k.cx <= size.w + m && k.cy >= -m && k.cy <= size.h + m);
}
