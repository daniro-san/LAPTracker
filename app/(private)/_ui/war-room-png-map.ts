// The war room's PNG map (issue 1029, D187 PR 5), with the plan PNG's own pieces (map-plan-png-*.ts, D176):
// the double-ruled frame, X and Y on ruled bands at round numbers, the hatched sheet, the grid, the mud's square, the
// castle and turrets, and the game's 86 cities with the planner's engraving (MapPlanPieces.tsx), every city no
// alliance plans drawn lighter. Each planned city has a dashed frame (a plan, never a holding), seal red when
// contested, and its tags in a cartouche placed by the map's one tag rule (`labelsOf`): never over a city, the
// castle or another tag. A city with no free spot keeps its frame without a tag; the list under the map names
// it. One tag colour for every alliance: the picture is the whole pact's record, not the exporter's view. It
// frames the planned cities and the castle; nothing else is drawn.
import { CITIES, CITY_TILES } from "@/config/kvk-cities";
import { CASTLE, GRID, MUD } from "@/config/kvk-map";

import { CASTLE_HALF, castleKeepSide } from "./kvk-map-true-scale";
import { labelsOf, type Box, type LabelBox, type Place, type Room } from "./kvk-map-view";
import {
  cut,
  drawCastle,
  drawFrame,
  engrave,
  line,
  type At,
  type Ctx,
  type Look,
} from "./map-plan-png-art";
import { PAD, WIDTH } from "./map-plan-png-lists";
import { BAND_L, BAND_T, drawBands, drawHatch, INSET } from "./map-plan-png-map";
import { cityArtAt, citySide, UNLIT } from "./MapPlanPieces";
import type { PngCity } from "./war-room-png-data";

/** The map's most room, in pixels: the picture's width less the frame and bands, and a phone's screen high. */
const MAP_W = WIDTH - 2 * PAD - BAND_L - 2 * INSET;
const MAP_H = 1100;
/** Room round the planned cities and the castle for the tags, in tiles. */
const MARGIN = CITY_TILES / 2 + 22;
/** The fewest tiles across, so one city by the castle is not drawn huge. */
const MIN_SPAN = 120;
/** A tag's letters: the plan PNG's floor for its main marks (NUMBER_MIN_PX), about 10 points on a phone. */
const TAG_PX = 30;
const TAG_H = TAG_PX + 12;
const TAG_PAD = 8;
const MUD_PX = 22;
/** How far a planned city's frame stands outside its ground, in pixels. */
const FRAME_GAP = 5;
const EDGE = { lo: GRID.first - 0.5, hi: GRID.last + 0.5 };

type Point = { x: number; y: number };
/** The tiles the map shows and its pixels a tile. */
export interface Frame {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
  tile: number;
}

const key = (p: Point) => `${p.x},${p.y}`;

/** `lo`–`hi` grown to `least` tiles round its middle, then moved, or cut, to lie on the game's grid. */
function spanOf(lo: number, hi: number, least: number): [number, number] {
  const grow = Math.max(0, least - (hi - lo)) / 2;
  const [a, b] = [lo - grow, hi + grow];
  const shift = a < EDGE.lo ? EDGE.lo - a : b > EDGE.hi ? EDGE.hi - b : 0;
  return [Math.max(EDGE.lo, a + shift), Math.min(EDGE.hi, b + shift)];
}

/** The planned cities and the castle with room for their tags, as large as the picture allows, and as wide. */
export function frameOf(cities: Point[]): Frame {
  const points = [...cities, CASTLE];
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  const [x0, x3] = spanOf(Math.min(...xs) - MARGIN, Math.max(...xs) + MARGIN, MIN_SPAN);
  const [y1, y2] = spanOf(Math.min(...ys) - MARGIN, Math.max(...ys) + MARGIN, MIN_SPAN);
  const tile = Math.min(MAP_W / (x3 - x0), MAP_H / (y2 - y1));
  const [x1, x2] = spanOf(x0, x3, MAP_W / tile);
  return { x1, x2, y1, y2, tile };
}

export const mapHeight = (f: Frame) => (f.y2 - f.y1) * f.tile + BAND_T + 2 * INSET;

/** X and Y every 50 tiles, or every 100 while 50 tiles are too close to read apart. */
function ticksOf(f: Frame): [number[], number[]] {
  const step = f.tile * 50 >= 64 ? 50 : 100;
  const of = (a: number, b: number) =>
    Array.from({ length: Math.floor(b / step) - Math.ceil(a / step) + 1 }, (_, n) => {
      return (Math.ceil(a / step) + n) * step;
    });
  return [of(f.x1, f.x2), of(f.y1, f.y2)];
}

/** The sheet's grid, as the room map's: a faint ink line at each band's number and a small cross where two
 * meet. */
function drawGrid(ctx: Ctx, look: Look, [xs, ys]: [number[], number[]], at: At, map: Box) {
  ctx.save();
  ctx.strokeStyle = look.ink;
  ctx.globalAlpha = 0.2;
  for (const x of xs) line(ctx, at(x, 0).px, map.y, at(x, 0).px, map.y + map.h);
  for (const y of ys) line(ctx, map.x, at(0, y).py, map.x + map.w, at(0, y).py);
  ctx.globalAlpha = 0.55;
  for (const x of xs)
    for (const y of ys) {
      const { px, py } = at(x, y);
      line(ctx, px - 5, py, px + 5, py, 1.5);
      line(ctx, px, py - 5, px, py + 5, 1.5);
    }
  ctx.restore();
}

/** The mud's square, lightly washed with a dashed edge, and its word in its top left corner, whose box is
 * returned so no tag covers it. */
function drawMud(ctx: Ctx, look: Look, at: At, word: string): Box {
  const [a, b] = [at(MUD.lo - 0.5, MUD.hi + 0.5), at(MUD.hi + 0.5, MUD.lo - 0.5)];
  const [w, h] = [b.px - a.px, b.py - a.py];
  ctx.save();
  ctx.fillStyle = look.plum;
  ctx.globalAlpha = look.dark ? 0.16 : 0.08;
  ctx.fillRect(a.px, a.py, w, h);
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = look.dark ? look.ink : look.plum;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(a.px, a.py, w, h);
  ctx.restore();
  ctx.fillStyle = look.dark ? look.ink : look.plum;
  ctx.font = `italic 600 ${MUD_PX}px ${look.font}`;
  ctx.textAlign = "left";
  const label = { x: a.px + 6, y: a.py + 4, w: ctx.measureText(word).width + 6, h: MUD_PX + 8 };
  if (w >= 2 * label.w) ctx.fillText(word, label.x, label.y + label.h / 2);
  return label;
}

/** "Planned, not held" ruled twice in the map's top left corner, so a cropped map still says it; returns its
 * box so no tag covers it. */
function drawStamp(ctx: Ctx, look: Look, text: string, map: Box): Box {
  ctx.font = `700 ${MUD_PX + 4}px ${look.font}`;
  const box = { x: map.x + 10, y: map.y + 10, w: ctx.measureText(text).width + 24, h: MUD_PX + 22 };
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  drawFrame(ctx, look, box.x, box.y, box.w, box.h);
  ctx.fillStyle = look.ink;
  ctx.textAlign = "left";
  ctx.fillText(text, box.x + 12, box.y + box.h / 2);
  return box;
}

/** A city at `p`: its ground with an inked edge and, once it is large enough, its engraving; lighter while
 * no alliance plans it. */
function drawCity(ctx: Ctx, look: Look, p: { px: number; py: number }, tile: number, lit: boolean) {
  const side = citySide(tile) * tile;
  ctx.save();
  if (!lit) ctx.globalAlpha = UNLIT;
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(p.px - side / 2, p.py - side / 2, side, side);
  ctx.strokeStyle = look.map["--map-line"] ?? look.ink;
  ctx.lineWidth = 1;
  ctx.strokeRect(p.px - side / 2, p.py - side / 2, side, side);
  const cut = cityArtAt(tile);
  if (cut) {
    const k = cut.scale * tile;
    engrave(ctx, look, cut.art, { x: p.px - k * cut.cx, y: p.py - k * cut.cy, k }, cut.tiny);
  }
  ctx.restore();
}

/** A planned city's dashed frame round its ground, on a paper halo; seal red when contested. */
function drawPlanned(
  ctx: Ctx,
  look: Look,
  p: { px: number; py: number },
  side: number,
  contested: boolean,
) {
  const s = side + 2 * FRAME_GAP;
  const [x, y] = [p.px - s / 2, p.py - s / 2];
  ctx.strokeStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.lineWidth = 6;
  ctx.strokeRect(x, y, s, s);
  ctx.strokeStyle = contested ? look.seal : look.ink;
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 5]);
  ctx.strokeRect(x, y, s, s);
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
}

/** A tag's cartouche at its box: ruled in ink, or a solid seal chip when contested. */
function drawTag(ctx: Ctx, look: Look, b: LabelBox, text: string, contested: boolean) {
  ctx.fillStyle = contested ? look.seal : (look.map["--map-sheet"] ?? look.paper);
  ctx.fillRect(b.x, b.y, b.w, b.h);
  if (!contested) {
    ctx.strokeStyle = look.ink;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.lineWidth = 1;
  }
  ctx.fillStyle = contested ? look.paper : look.ink;
  ctx.textAlign = "center";
  ctx.fillText(cut(ctx, text, b.w - 2 * TAG_PAD), b.x + b.w / 2, b.y + b.h / 2);
}

/** The map's pixels for a tile of the game's grid, the map's top left corner at `map`. */
export const atOf =
  (f: Frame, map: { x: number; y: number }): At =>
  (x, y) => ({ px: map.x + (x - f.x1) * f.tile, py: map.y + (f.y2 - y) * f.tile });

/** Where each planned city's tag goes by the map's tag rule, or null: off every city, the castle (with the
 * desk maps' keep-out box, `castleKeepSide`), the boxes to `avoid` and the other tags, and nearer its own city
 * than any other; `width` measures a tag in its font. */
export function tagsOf(
  cities: PngCity[],
  f: Frame,
  map: Box,
  avoid: Box[],
  width: (s: string) => number,
) {
  const { tile } = f;
  const at = atOf(f, map);
  const side = citySide(tile) * tile;
  const placeAt = (p: Point, r: number): Place => {
    const { px, py } = at(p.x, p.y);
    return { cx: px, cy: py, body: r, reach: r };
  };
  const planned = new Set(cities.map(key));
  const others = CITIES.filter((c) => !planned.has(key(c)));
  const castle = placeAt(CASTLE, CASTLE_HALF * tile);
  const lines = [...cities.map((c) => [c.label]), ...others.map(() => []), []];
  const places = [
    ...cities.map((c) => placeAt(c, side / 2 + FRAME_GAP + 2)),
    ...others.map((c) => placeAt(c, side / 2)),
    castle,
  ];
  const room: Room = {
    box: map,
    avoid,
    line: TAG_H,
    letter: TAG_PX * 0.6,
    nameMax: map.w,
    castle: castleKeepSide(tile),
    measure: (s) => width(s) + 2 * TAG_PAD,
  };
  return labelsOf(lines, places, castle, -1, room);
}

/** Each planned city's tag where `tagsOf` puts it. */
function drawTags(ctx: Ctx, look: Look, cities: PngCity[], f: Frame, map: Box, avoid: Box[]) {
  ctx.font = `700 ${TAG_PX}px ${look.font}`;
  const boxes = tagsOf(cities, f, map, avoid, (s) => ctx.measureText(s).width);
  cities.forEach((c, i) => {
    const b = boxes[i];
    if (b) drawTag(ctx, look, b, c.label, c.tags.length > 1);
  });
}

/** The map from `top`, centred in its frame; returns its height. */
export function drawRoomMap(
  ctx: Ctx,
  look: Look,
  png: { cities: PngCity[]; mud: string; stamp: string },
  f: Frame,
  top: number,
) {
  const [w, h] = [(f.x2 - f.x1) * f.tile, (f.y2 - f.y1) * f.tile];
  const fw = BAND_L + w + 2 * INSET;
  const fx = (WIDTH - fw) / 2;
  const map = { x: fx + INSET + BAND_L, y: top + INSET + BAND_T, w, h };
  const at = atOf(f, map);
  drawFrame(ctx, look, fx, top, fw, h + BAND_T + 2 * INSET);
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(map.x, map.y, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(map.x, map.y, w, h);
  ctx.clip();
  const sheet = { left: map.x, top: map.y, w, h };
  drawHatch(ctx, look, sheet);
  drawGrid(ctx, look, ticksOf(f), at, map);
  const mud = drawMud(ctx, look, at, png.mud);
  drawCastle(ctx, look, at, CASTLE, f.tile);
  const planned = new Set(png.cities.map(key));
  for (const c of CITIES) drawCity(ctx, look, at(c.x, c.y), f.tile, planned.has(key(c)));
  const side = citySide(f.tile) * f.tile;
  for (const c of png.cities) drawPlanned(ctx, look, at(c.x, c.y), side, c.tags.length > 1);
  const stamp = drawStamp(ctx, look, png.stamp, map);
  drawTags(ctx, look, png.cities, f, map, [mud, stamp]);
  ctx.restore();
  drawBands(ctx, look, ticksOf(f), at, sheet);
  return mapHeight(f);
}
