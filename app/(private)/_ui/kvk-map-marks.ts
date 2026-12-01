// The true-scale KvK map's marks at a view (issue 928, map A2), with no React: members grouped into rings by
// tap targets, never across the mud's edge; rings kept clear of the castle's drawing and of each other; and
// where tapping a ring goes. A building always stands at its member's own place (D163). kvk-map-true-scale.ts
// holds the camera these are measured in.
import { inTheMud } from "@/lib/kvk-mud";

import { ENGRAVED, RING } from "./kvk-map-art-size";
import {
  CASTLE_HALF,
  castleSide,
  clampCam,
  far,
  gridBox,
  HIT_PX,
  limitsOf,
  projectIn,
  PX,
  type Camera,
  type Size,
} from "./kvk-map-true-scale";
import {
  passes,
  type Box,
  type Filters,
  type Marker,
  type Point,
  type SceneData,
  type SceneDot,
} from "./kvk-map-view";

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

/** The grid's sheet on the plot, in pixels: where a moved mark may stand. */
function sheetOf(cam: Camera, size: Size): Box {
  const g = gridBox(cam, size);
  const [x, y] = [Math.max(0, g.x), Math.max(0, g.y)];
  return { x, y, w: Math.min(size.w, g.x + g.w) - x, h: Math.min(size.h, g.y + g.h) - y };
}

/** A mark while it is placed: `home` is its member's place, `called` whether it was set off the castle (then
 * it has a callout back to `home`). */
type Placed = Point & { members: number[]; side: boolean; home: Point; called?: boolean };

/** From a point to the castle's box, in pixels; 0 inside it. */
export const toBox = (p: Point, box: Box) =>
  Math.hypot(
    p.cx - Math.max(box.x, Math.min(p.cx, box.x + box.w)),
    p.cy - Math.max(box.y, Math.min(p.cy, box.y + box.h)),
  );
const onCastle = (p: Point, box: Box) => toBox(p, box) < HIT_PX / 2;

/** Moves a ring to `to`. */
const moveTo = (m: Placed, to: Point) => {
  [m.cx, m.cy] = [to.cx, to.cy];
};

/** One pass: a ring nearer than a tap target to another mark moves away from it, by half the gap when both are
 * rings, or by all of it beside a building, which never moves. Rings split at the mud's edge (the only marks
 * grouping leaves that near) so move apart, each towards its own side (panel, round 2). Returns whether
 * anything moved. */
function apartOnce(marks: Placed[]): boolean {
  let moved = false;
  for (const [i, a] of marks.entries())
    for (const b of marks.slice(i + 1)) {
      const d = far(a, b);
      const rings = [a, b].filter((m) => m.members.length > 1);
      if (d >= HIT_PX || rings.length === 0) continue;
      const [ux, uy] = d === 0 ? [0, 1] : [(a.cx - b.cx) / d, (a.cy - b.cy) / d];
      // A hair past a tap target, so rounding never leaves them just inside it.
      const step = (HIT_PX + 0.05 - d) / rings.length;
      for (const m of rings) {
        const k = m === a ? step : -step;
        moveTo(m, { cx: m.cx + ux * k, cy: m.cy + uy * k });
      }
      moved = true;
    }
  return moved;
}

/** Repeats `apartOnce` until no ring is nearer than a tap target to another mark, or 12 passes. */
function settle(marks: Placed[]) {
  for (let n = 0; n < 12 && apartOnce(marks); n++);
}

/** Points round the castle's box, every 15°, each `gap` pixels past its edge along that direction. */
function aroundCastle(box: Box, gaps: number[]): Point[] {
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
  return gaps.flatMap((gap) =>
    Array.from({ length: 24 }, (_, n) => {
      const a = (n * Math.PI) / 12;
      const [ux, uy] = [Math.cos(a), Math.sin(a)];
      const edge = Math.min(
        ux === 0 ? Infinity : box.w / 2 / Math.abs(ux),
        uy === 0 ? Infinity : box.h / 2 / Math.abs(uy),
      );
      return { cx: cx + ux * (edge + gap), cy: cy + uy * (edge + gap) };
    }),
  );
}

/** How near a callout may pass another mark's point: about a building's or a ring's half width. */
export const MARK_BODY = 16;

/** The point MARK_BODY from `p` towards `q`: where a callout's line starts to count as passing marks. */
export const shortOf = (p: Point, q: Point): Point => {
  const d = far(p, q);
  const k = d === 0 ? 0 : Math.min(1, MARK_BODY / d);
  return { cx: p.cx + (q.cx - p.cx) * k, cy: p.cy + (q.cy - p.cy) * k };
};

/** From a point to the segment a–b, in pixels. */
export function toSegment(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b.cx - a.cx, b.cy - a.cy];
  const len = dx * dx + dy * dy;
  const t =
    len === 0 ? 0 : Math.max(0, Math.min(1, ((p.cx - a.cx) * dx + (p.cy - a.cy) * dy) / len));
  return Math.hypot(p.cx - (a.cx + t * dx), p.cy - (a.cy + t * dy));
}

/**
 * A ring whose tap circle would reach the castle's drawing (panel, rounds 2 to 4), in this order:
 * 1. it stands round the castle, at most a tap target beyond its box, on the sheet, a tap target from every
 *    other mark, its callout crossing no mark; on its place's side of the castle when its place is outside
 *    the box, and the nearest such spot to its place;
 * 2. else it joins the nearest ring on its side of the mud's edge that itself stands within that cap and
 *    within a tap target of its place (a ring already means "near each other at this zoom");
 * 3. else it docks against the castle's box (its centre on the edge), a tap target from every other mark;
 * 4. else it stays at the castle, where the settling left it (its place, or within a tap target of it, so it
 *    never stacks on a mark): the castle's tabs still mark the castle.
 * A building never moves, nor does a ring holding a place inside the castle's own square (D163). Returns the
 * marks, rings joined into others left out.
 */
function offCastle(
  marks: Placed[],
  box: Box,
  sheet: Box,
  inside: (m: Placed) => boolean,
  placeOf: (i: number) => Point,
): Placed[] {
  const r = HIT_PX / 2;
  const onSheet = (q: Point) =>
    q.cx >= sheet.x + r &&
    q.cx <= sheet.x + sheet.w - r &&
    q.cy >= sheet.y + r &&
    q.cy <= sheet.y + sheet.h - r;
  // Clear of the castle and at most a tap target beyond its box, measured to the box itself.
  const round = aroundCastle(box, [r, r + HIT_PX / 4, r + HIT_PX / 2, HIT_PX]).filter(
    (q) => onSheet(q) && toBox(q, box) >= r && toBox(q, box) <= HIT_PX,
  );
  // Against the castle's box: its centre on the edge, so it covers at most the width of half the ring.
  const docks = aroundCastle(box, [0]);
  let left = [...marks];
  for (const m of marks) {
    // By where its members are: a ring the settling pushed off the castle is still placed by these rules.
    const p = m.home;
    if (m.members.length < 2 || inside(m) || !onCastle(p, box)) continue;
    const others = left.filter((o) => o !== m);
    // Never more than two tap targets from any of its members' places (panel, round 4).
    const near = (q: Point, list: number[]) => list.every((i) => far(placeOf(i), q) <= 2 * HIT_PX);
    const apart = (q: Point) => near(q, m.members) && others.every((o) => far(o, q) >= HIT_PX);
    // The line, short of its "+" (a mark across the mud's edge may stand right by the place itself).
    const clearLine = (q: Point) =>
      others.every((o) => toSegment(o, q, shortOf(p, q)) >= MARK_BODY);
    // On the place's side of the castle when the place is outside its box: never across the castle.
    const c = { cx: box.x + box.w / 2, cy: box.y + box.h / 2 };
    const side = (q: Point) =>
      toBox(p, box) === 0 || (q.cx - c.cx) * (p.cx - c.cx) + (q.cy - c.cy) * (p.cy - c.cy) > 0;
    const byNear = (list: Point[]) => list.filter(side).sort((a, b) => far(a, p) - far(b, p));
    const spot = byNear(round).find((q) => apart(q) && clearLine(q));
    if (spot) {
      moveTo(m, spot);
      m.called = true;
      continue;
    }
    const join = others
      .filter(
        (o) =>
          o.members.length > 1 &&
          o.side === m.side &&
          toBox(o, box) <= HIT_PX &&
          far(o, p) <= HIT_PX &&
          near(o, m.members),
      )
      .sort((a, b) => far(a, p) - far(b, p))[0];
    if (join) {
      join.members = [...join.members, ...m.members].sort((x, y) => x - y);
      left = left.filter((o) => o !== m);
      continue;
    }
    const dock = byNear(docks).find(apart);
    if (dock) {
      moveTo(m, dock);
      m.called = true;
      continue;
    }
    // Nowhere free: it stays at the castle, where the settling left it (its place, or at most a tap target
    // from it, so it never stacks on a mark), and is never joined to a ring far away (panel, round 4).
  }
  return left;
}

/**
 * The marks at a view (review of map A2, fix 1; panel review of 2026-11-30, items 2 and 3): first, in name
 * order, each member joins the nearest mark closer than a tap target on the same side of the mud's edge,
 * else starts one. Then each group's mark moves to its member nearest the group's average place, if it stays
 * a tap target from every other mark; each member then joins the nearest mark on its side of the mud's edge,
 * and one a tap target or more from it starts its own. So a group never mixes members in the mud with
 * members outside it. A building is always at its member's own stored place. A ring may stand off its place,
 * always a tap target from every other mark: nudged at most a tap target away from a mark across the mud's
 * edge, or set just outside the castle's drawing, with `place` where it belongs (its callout). The castle
 * never picks a group.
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
    home: pos(a),
  }));
  settle(placed);
  // A ring holding a place inside the castle's own square stays where it is (D163).
  const inCastle = (k: Placed) =>
    k.members.some((i) => {
      const d = data.dots[i] as SceneDot;
      return Math.max(Math.abs(d.x - data.castle.x), Math.abs(d.y - data.castle.y)) <= CASTLE_HALF;
    });
  const kept = offCastle(
    placed,
    castleBox(cam, size, data.castle),
    sheetOf(cam, size),
    inCastle,
    pos,
  );
  const m = (RING / 2) * PX;
  // Only a ring set off the castle has a callout: a nudge at the mud's edge is at most a tap target.
  return kept
    .map(({ cx, cy, members: list, home, called }) => ({
      cx,
      cy,
      members: list,
      ...(called ? { place: home } : {}),
    }))
    .filter((k) => k.cx >= -m && k.cx <= size.w + m && k.cy >= -m && k.cy <= size.h + m);
}

/**
 * The other alliances at a view, each centre's mark a tap target from every member's mark and from the
 * alliances placed before it (issue 1081): kept at its centre when that is free, else moved to the nearest
 * free spot within a tap target of it and, when its centre is on the grid's sheet, on the sheet (never
 * on the frame beyond the game's map); with no free spot there, to the one with the most room. It is drawn
 * over the marks either way and named in its tag or in the line under the map. Members' marks never move.
 * Returned in tiles, so the marks and their tags are drawn where they stand.
 */
export function othersAt(
  clusters: SceneData["clusters"],
  marks: Point[],
  cam: Camera,
  size: Size,
): SceneData["clusters"] {
  const to = projectIn(cam, size);
  const sheet = sheetOf(cam, size);
  const onSheet = (q: Point) => toBox(q, sheet) === 0;
  const kept: Point[] = [];
  return clusters.map((c) => {
    const p = to(c.x, c.y);
    // Every eighth of a tap target out to one, every 10°, nearest first.
    const spots = Array.from({ length: 8 }, (_, k) =>
      Array.from({ length: 36 }, (_, n) => {
        const [r, a] = [((k + 1) * HIT_PX) / 8, (n * Math.PI) / 18];
        return { cx: p.cx + r * Math.cos(a), cy: p.cy + r * Math.sin(a) };
      }),
    ).flat();
    const room = (q: Point) => Math.min(...[...marks, ...kept].map((o) => far(o, q)));
    const may = [p, ...spots]
      .filter((q) => !onSheet(p) || onSheet(q))
      .map((q) => ({ q, room: room(q) }));
    // With no free spot, the one with the most room, when that is an eighth of a tap target more than here.
    const most = may.reduce((b, m) => (m.room > b.room ? m : b));
    const at =
      may.find((m) => m.room >= HIT_PX)?.q ?? (most.room >= room(p) + HIT_PX / 8 ? most.q : p);
    kept.push(at);
    return {
      ...c,
      x: cam.cx + (at.cx - size.w / 2) / cam.s,
      y: cam.cy - (at.cy - size.h / 2) / cam.s,
    };
  });
}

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
