// The map plan's PNG: one part's map (owner's feedback, 2026-12-03), engraved as the A2 desk map: a double-ruled
// frame, a ruled band with a tick and the X of each column on top and the Y of each row on the left, the castle
// where it falls on the part, the spots as tinted plots, and "+" where plots meet.
import { CASTLE_HALF, HALF } from "./kvk-map-true-scale";
import type { Spot } from "./map-plan-edit";
import {
  drawCastle,
  drawFrame,
  drawSpot,
  line,
  type At,
  type Ctx,
  type Look,
} from "./map-plan-png-art";
import { WIDTH } from "./map-plan-png-lists";
import type { Frame, Sheet } from "./map-plan-sheets";

/** The frame's inset, and its ruled bands: the rows' Y on the left, the columns' X on top. */
export const INSET = 8;
export const BAND_L = 72;
export const BAND_T = 44;
const AXIS_PX = 24;

/** What the map needs of the plan. */
interface MapPlan {
  spots: Spot[];
  castle: { x: number; y: number };
  nameOf: (spot: Spot) => string | undefined;
}

const meets = (f: Frame, x1: number, x2: number, y1: number, y2: number) =>
  x1 < f.x2 && f.x1 < x2 && y1 < f.y2 && f.y1 < y2;

const mapSize = ({ frame: f, tile }: Sheet) => ({
  w: (f.x2 - f.x1) * tile,
  h: (f.y2 - f.y1) * tile,
});
export const mapBlockHeight = (sheet: Sheet) => mapSize(sheet).h + BAND_T + 2 * INSET;

/** A tick and its value at each of `values` that fits `gap` pixels from the last. */
function ticks(
  values: number[],
  place: (v: number) => number,
  gap: number,
  mark: (v: number, p: number) => void,
) {
  let last = -Infinity;
  for (const v of [...new Set(values)].sort((a, b) => a - b)) {
    const p = place(v);
    if (Math.abs(p - last) < gap) continue;
    mark(v, p);
    last = p;
  }
}

/** The ruled bands: a rule along the map's top and left, then a tick and the X of each of `xs` and the Y of
 * each of `ys` (a part's columns and rows; the war room's round numbers). */
export function drawBands(
  ctx: Ctx,
  look: Look,
  [xs, ys]: [number[], number[]],
  at: At,
  map: { left: number; top: number; w: number; h: number },
) {
  const { left, top, w, h } = map;
  ctx.strokeStyle = look.ink;
  line(ctx, left, top, left + w, top);
  line(ctx, left, top, left, top + h);
  ctx.fillStyle = look.ink;
  ctx.font = `700 ${AXIS_PX}px ${look.font}`;
  ctx.textAlign = "center";
  ticks(
    xs,
    (v) => at(v, 0).px,
    56,
    (v, p) => {
      line(ctx, p, top, p, top - 8, 2);
      ctx.fillText(String(v), p, top - BAND_T / 2);
    },
  );
  ctx.textAlign = "right";
  ticks(
    ys,
    (v) => at(0, v).py,
    AXIS_PX + 4,
    (v, p) => {
      line(ctx, left, p, left - 8, p, 2);
      ctx.fillText(String(v), left - 14, p);
    },
  );
}

/** Light diagonal hatching over the map's open ground, as A2 hatches ground no spot stands on. */
export function drawHatch(
  ctx: Ctx,
  look: Look,
  map: { left: number; top: number; w: number; h: number },
) {
  ctx.save();
  ctx.strokeStyle = look.ink;
  ctx.globalAlpha = 0.14;
  for (let d = -map.h; d < map.w; d += 14)
    line(ctx, map.left + d, map.top + map.h, map.left + d + map.h, map.top);
  ctx.restore();
}

/** "+" at each corner of the spots, as the A2 map marks where its plots meet. */
function drawCrosses(ctx: Ctx, look: Look, spots: Spot[], at: At) {
  ctx.strokeStyle = look.ink;
  const corners = new Set(
    spots.flatMap((s) =>
      [-HALF, HALF].flatMap((dx) => [-HALF, HALF].map((dy) => `${s.x + dx},${s.y + dy}`)),
    ),
  );
  for (const k of corners) {
    const [x, y] = k.split(",").map(Number) as [number, number];
    const p = at(x, y);
    line(ctx, p.px - 7, p.py, p.px + 7, p.py, 1.5);
    line(ctx, p.px, p.py - 7, p.px, p.py + 7, 1.5);
  }
}

/** One part's map from `top`, in its frame: the castle where it falls on the part, every drawn spot on it (a
 * neighbouring part's too, as it is there), "+" where plots meet, and the ruled bands. */
export function drawMap(
  ctx: Ctx,
  look: Look,
  plan: MapPlan,
  sheet: Sheet,
  drawn: number[],
  top: number,
) {
  const { frame: f, tile } = sheet;
  const { w, h } = mapSize(sheet);
  const fw = BAND_L + w + 2 * INSET;
  const fx = (WIDTH - fw) / 2;
  const map = { left: fx + INSET + BAND_L, top: top + INSET + BAND_T, w, h };
  const at: At = (x, y) => ({ px: map.left + (x - f.x1) * tile, py: map.top + (f.y2 - y) * tile });
  drawFrame(ctx, look, fx, top, fw, h + BAND_T + 2 * INSET);
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(map.left, map.top, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(map.left, map.top, w, h);
  ctx.clip();
  drawHatch(ctx, look, map);
  const c = plan.castle;
  if (meets(f, c.x - CASTLE_HALF, c.x + CASTLE_HALF, c.y - CASTLE_HALF, c.y + CASTLE_HALF))
    drawCastle(ctx, look, at, c, tile);
  const shown = drawn
    .map((i) => plan.spots[i] as Spot)
    .filter((s) => meets(f, s.x - HALF, s.x + HALF, s.y - HALF, s.y + HALF));
  // A neighbouring part's spot shows as its ground only: it is there, and its own part names it.
  const own = new Set(sheet.spots.map((i) => plan.spots[i]));
  for (const s of shown) {
    const p = at(s.x - HALF, s.y + HALF);
    const box = [p.px, p.py, 2 * HALF * tile] as const;
    if (own.has(s)) drawSpot(ctx, look, s, box, plan.nameOf(s));
    else {
      ctx.fillStyle = s.uid === null ? (look.map["--map-sheet"] ?? look.paper) : look.ground;
      ctx.fillRect(...box, box[2]);
    }
  }
  drawCrosses(ctx, look, shown, at);
  ctx.restore();
  const part = sheet.spots.map((i) => plan.spots[i] as Spot);
  drawBands(ctx, look, [part.map((s) => s.x), part.map((s) => s.y)], at, map);
  return mapBlockHeight(sheet);
}
