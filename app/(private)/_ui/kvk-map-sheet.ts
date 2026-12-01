// The engraved true-scale map's sheet (issue 928, map A2), with no React: the grid's step and lines, the
// graduated border, the rulers' numbers, the scale bar and the mud's square, all in the plot's pixels at a
// view. Nothing here depends on a member. KvkMapFrame.tsx draws them.
import { GRID, MUD } from "@/config/kvk-map";

import { gridBox, projectIn, PX, type Camera, type Size } from "./kvk-map-true-scale";
import type { Box } from "./kvk-map-view";

/** The grid's lines are coarse on purpose (a fine grid would make an old place look exact): the first step
 * at least 50 pixels apart. */
export function gridStep(cam: Camera): number {
  return [2, 5, 10, 20, 50, 100, 200, 250].find((n) => n * cam.s >= 50) ?? 500;
}

/** The scale bar: the largest round number of map coordinates at most 88 pixels long, and its length. It
 * depends on the zoom alone, never on a member. */
export function scaleBar(cam: Camera) {
  const n = [500, 200, 100, 50, 20, 10, 5, 2, 1].find((k) => k * cam.s <= 88) ?? 1;
  return { n, px: n * cam.s };
}

/** The rulers' numbers: each step of the grid that is on the plot, with its place in pixels. */
export function rulerOf(cam: Camera, size: Size) {
  const step = gridStep(cam);
  const at = projectIn(cam, size);
  const across: { n: number; px: number }[] = [];
  const down: { n: number; px: number }[] = [];
  for (let n = step; n < GRID.last; n += step) {
    const p = at(n, n);
    if (p.cx >= 0 && p.cx <= size.w) across.push({ n, px: p.cx });
    if (p.cy >= 0 && p.cy <= size.h) down.push({ n, px: p.cy });
  }
  return { step, across, down };
}

/** The mud's square (MUD, config/kvk-map.ts) on the plot, in pixels, to its tiles' outer edges. */
export function mudBox(cam: Camera, size: Size): Box {
  const at = projectIn(cam, size);
  const [a, b] = [at(MUD.lo - 0.5, MUD.hi + 0.5), at(MUD.hi + 0.5, MUD.lo - 0.5)];
  return { x: a.cx, y: a.cy, w: b.cx - a.cx, h: b.cy - a.cy };
}

/** The sheet's border round the grid, in the square plot's units (times PX): the paper's edge, the thin
 * line, and the two lines the graduated bars run between. */
export const BORDER = { sheet: 4.4, thin: 3.9, outer: 2.9, inner: 1.5 } as const;

const r = (n: number) => Math.round(n * 10) / 10;

/** The sheet's lines at a view, as path data: the coarse grid inside the grid's edge, a small cross where its
 * lines meet, and the graduated border's bars, one on every other half step. Only what is near the plot. */
export function sheetPaths(cam: Camera, size: Size) {
  const to = projectIn(cam, size);
  const g = gridBox(cam, size);
  const ruler = rulerOf(cam, size);
  const [top, bottom] = [Math.max(g.y, -8), Math.min(g.y + g.h, size.h + 8)];
  const [left, right] = [Math.max(g.x, -8), Math.min(g.x + g.w, size.w + 8)];
  const grid = [
    ...ruler.across.map((t) => `M${r(t.px)} ${r(top)}V${r(bottom)}`),
    ...ruler.down.map((t) => `M${r(left)} ${r(t.px)}H${r(right)}`),
  ].join("");
  const cross = (x: number, y: number) =>
    `M${r(x - PX)} ${r(y)}h${r(2 * PX)}m${r(-PX)} ${r(-PX)}v${r(2 * PX)}`;
  const crosses = ruler.across.flatMap((a) => ruler.down.map((d) => cross(a.px, d.px))).join("");
  const half = ruler.step / 2;
  const [o, i] = [BORDER.outer * PX, BORDER.inner * PX];
  const bars: string[] = [];
  for (let n = 0; n < GRID.last; n += 2 * half) {
    const end = Math.min(GRID.last, n + half);
    const [a, b] = [to(Math.max(GRID.first, n), Math.max(GRID.first, n)), to(end, end)];
    if (b.cx >= -8 && a.cx <= size.w + 8)
      bars.push(
        `M${r(a.cx)} ${r(g.y - o)}H${r(b.cx)}V${r(g.y - i)}H${r(a.cx)}Z`,
        `M${r(a.cx)} ${r(g.y + g.h + i)}H${r(b.cx)}V${r(g.y + g.h + o)}H${r(a.cx)}Z`,
      );
    if (a.cy >= -8 && b.cy <= size.h + 8)
      bars.push(
        `M${r(g.x - o)} ${r(b.cy)}V${r(a.cy)}H${r(g.x - i)}V${r(b.cy)}Z`,
        `M${r(g.x + g.w + i)} ${r(b.cy)}V${r(a.cy)}H${r(g.x + g.w + o)}V${r(b.cy)}Z`,
      );
  }
  return { grid, crosses, bars: bars.join("") };
}

/** Where a label may go (the approved prototype's rule): anywhere on the plot, the hatched desk beside the
 * grid included, but never on the sheet's border, where a card would cut its lines. */
export function labelRoom(cam: Camera, size: Size): { box: Box; avoid: Box[] } {
  const g = gridBox(cam, size);
  const [b, t] = [BORDER.sheet * PX, 0.4];
  const avoid = [
    { x: g.x - b, y: g.y - b, w: g.w + 2 * b, h: b + t },
    { x: g.x - b, y: g.y + g.h - t, w: g.w + 2 * b, h: b + t },
    { x: g.x - b, y: g.y - b, w: b + t, h: g.h + 2 * b },
    { x: g.x + g.w - t, y: g.y - b, w: b + t, h: g.h + 2 * b },
  ];
  return { box: { x: 0, y: 0, w: size.w, h: size.h }, avoid };
}
