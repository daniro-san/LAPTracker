// The map plan's PNG (issue 1029, D176): the platform's Canvas 2D and `toBlob`, no library (the D172 comparisons
// are in D176). Drawn in the officer's browser at their tap, to post in the game; nothing is sent anywhere.
// Made for a member on a phone in Discord (owner's feedback, 2026-12-03; D176 amendment 2026-12-03): each sheet
// frames its part of the formation (map-plan-sheets.ts) with every spot's number at least NUMBER_MIN_PX, the
// spots' X and Y along its edges, and under it its spots by number: number, name, X and Y. Far spots are listed
// as text on the first sheet, never drawn. The castle and its turrets are drawn when the sheet frames them,
// else the head points to them with their X, Y and distance. A big plan ends with its names in alphabetical
// order, and its first sheet says which part that is. A kept spot is the map's own engraved building (issue
// 1118: the map's layer recipe, `layersOf`, painted with Path2D). Other alliances are not in the picture. The
// colours are the page's theme.
import { CASTLE_HALF, HALF } from "./kvk-map-true-scale";
import type { Spot } from "./map-plan-edit";
import {
  cut,
  drawCastle,
  drawSpot,
  lookOf,
  type At,
  type Ctx,
  type Look,
} from "./map-plan-png-art";
import { byName, MAP_W, sheetsOf, type Frame, type Sheet } from "./map-plan-sheets";

/** The picture's width: a phone's screen at three device pixels a point. */
const WIDTH = 1080;
const PAD = 24;
/** The left strip with the rows' Y and the top strip with the columns' X. */
const LEFT = WIDTH - PAD - MAP_W;
const TOP = 44;
const TITLE = 40;
const HEAD = PAD + TITLE + 44;
const ROW = 46;
const ROW_PX = 30;
const COLUMN = (WIDTH - 3 * PAD) / 2;
/** The name list's rows a column, at most. */
const INDEX_ROWS = 44;
/** A plan with more spots kept for members than this ends with its names in alphabetical order. */
export const INDEX_FROM = 24;
export { NUMBER_MIN_PX } from "./map-plan-png-art";

export interface PngPlan {
  title: string;
  spots: Spot[];
  castle: { x: number; y: number };
  /** "X 120, Y 340". */
  placeOf: (spot: Spot) => string;
  /** The name of the member a spot is kept for; undefined for a free spot. */
  nameOf: (spot: Spot) => string | undefined;
  words: {
    free: string;
    /** "Part {n} of {total}". */
    part: string;
    /** "Castle {place} · {n} tiles away". */
    castle: string;
    far: string;
    byName: string;
    /** "Find your name: part {n}". */
    index: string;
    locale: string;
  };
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (all, k: string) => String(values[k] ?? all));

/** One row of a list: the number, the name, and the X, Y at the column's right; `nameFirst` for the name list. */
function drawRow(
  ctx: Ctx,
  look: Look,
  plan: PngPlan,
  spot: Spot,
  at: [number, number],
  nameFirst = false,
) {
  const [x, y] = at;
  const name = plan.nameOf(spot) ?? plan.words.free;
  const place = plan.placeOf(spot);
  ctx.font = `400 ${ROW_PX - 2}px ${look.font}`;
  const placeW = ctx.measureText(place).width;
  ctx.textAlign = "right";
  ctx.fillText(place, x + COLUMN, y);
  const numberW = 64;
  ctx.font = `700 ${ROW_PX}px ${look.font}`;
  const nameAt = nameFirst ? x : x + numberW + 12;
  const nameW = COLUMN - placeW - numberW - 24;
  if (nameFirst) ctx.fillText(String(spot.n), x + nameW + numberW + 8, y);
  else ctx.fillText(String(spot.n), x + numberW, y);
  ctx.textAlign = "left";
  ctx.font = `${nameFirst ? 600 : 400} ${ROW_PX}px ${look.font}`;
  ctx.fillText(cut(ctx, name, nameW), nameAt, y);
}

/** Rows in two columns, filled down then across, from `top`; returns the height they take. */
function drawRows(
  ctx: Ctx,
  look: Look,
  plan: PngPlan,
  idx: number[],
  top: number,
  nameFirst = false,
) {
  const perColumn = Math.ceil(idx.length / 2);
  ctx.fillStyle = look.ink;
  idx.forEach((i, k) => {
    const [col, row] = [Math.floor(k / perColumn), k % perColumn];
    const at: [number, number] = [PAD + col * (COLUMN + PAD), top + row * ROW + ROW / 2];
    drawRow(ctx, look, plan, plan.spots[i] as Spot, at, nameFirst);
  });
  return perColumn * ROW;
}

/** The title, and under it this sheet's part of the plan and, when the castle is off this sheet, an arrow to it
 * with its X, Y and how many tiles away it is from the sheet's middle. */
function drawHead(ctx: Ctx, look: Look, plan: PngPlan, sub: string, castleFrom: Frame | null) {
  ctx.fillStyle = look.ink;
  ctx.textAlign = "left";
  ctx.font = `700 ${TITLE - 4}px ${look.font}`;
  ctx.fillText(cut(ctx, plan.title, WIDTH - 2 * PAD), PAD, PAD + TITLE / 2);
  ctx.font = `400 ${ROW_PX - 2}px ${look.font}`;
  const y = PAD + TITLE + 22;
  ctx.fillText(sub, PAD, y);
  if (!castleFrom) return;
  const [mx, my] = [(castleFrom.x1 + castleFrom.x2) / 2, (castleFrom.y1 + castleFrom.y2) / 2];
  const [dx, dy] = [plan.castle.x - mx, plan.castle.y - my];
  const n = Math.round(Math.hypot(dx, dy));
  const text = fill(plan.words.castle, {
    place: plan.placeOf({ ...plan.castle, uid: null, n: 0 }),
    n,
  });
  ctx.textAlign = "right";
  ctx.fillText(text, WIDTH - PAD, y);
  // The arrow, left of the words, pointing the castle's way on the picture (Y grows up).
  const ax = WIDTH - PAD - ctx.measureText(text).width - 26;
  ctx.save();
  ctx.translate(ax, y);
  ctx.rotate(Math.atan2(-dy, dx));
  ctx.strokeStyle = look.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(14, 0);
  ctx.moveTo(5, -8);
  ctx.lineTo(14, 0);
  ctx.lineTo(5, 8);
  ctx.stroke();
  ctx.restore();
  ctx.lineWidth = 1;
}

const meets = (f: Frame, x1: number, x2: number, y1: number, y2: number) =>
  x1 < f.x2 && f.x1 < x2 && y1 < f.y2 && f.y1 < y2;

/** The map of one sheet from `top`: its own spots, the castle where it falls inside, and the X of each column of spots above and the Y of each row on the left. */
function drawMap(ctx: Ctx, look: Look, plan: PngPlan, sheet: Sheet, top: number) {
  const { frame: f, tile } = sheet;
  const [w, h] = [(f.x2 - f.x1) * tile, (f.y2 - f.y1) * tile];
  const left = LEFT + (MAP_W - w) / 2;
  const mapTop = top + TOP;
  const at: At = (x, y) => ({ px: left + (x - f.x1) * tile, py: mapTop + (f.y2 - y) * tile });
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(left, mapTop, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, mapTop, w, h);
  ctx.clip();
  const c = plan.castle;
  const reach = CASTLE_HALF;
  if (meets(f, c.x - reach, c.x + reach, c.y - reach, c.y + reach))
    drawCastle(ctx, look, at, c, tile);
  const side = 2 * HALF * tile;
  for (const i of sheet.spots) {
    const s = plan.spots[i] as Spot;
    const p = at(s.x - HALF, s.y + HALF);
    drawSpot(ctx, look, s, [p.px, p.py, side], plan.nameOf(s));
  }
  ctx.restore();
  ctx.strokeStyle = look.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(left, mapTop, w, h);
  ctx.lineWidth = 1;
  // The X of each column and the Y of each row of this sheet's spots, where they fit apart.
  ctx.fillStyle = look.ink;
  ctx.font = `600 22px ${look.font}`;
  const axis = (values: number[], place: (v: number) => [number, number], gap: number) => {
    let last = -Infinity;
    for (const v of [...new Set(values)].sort((a, b) => a - b)) {
      const [px, py] = place(v);
      const pos = gap === 0 ? py : px;
      if (Math.abs(pos - last) < (gap || 26)) continue;
      ctx.fillText(String(v), px, py);
      last = pos;
    }
  };
  ctx.textAlign = "center";
  axis(
    sheet.spots.map((i) => (plan.spots[i] as Spot).x),
    (v) => [at(v, 0).px, top + TOP / 2],
    52,
  );
  ctx.textAlign = "right";
  axis(
    sheet.spots.map((i) => (plan.spots[i] as Spot).y),
    (v) => [left - 10, at(0, v).py],
    0,
  );
  return TOP + h;
}

function canvasOf(height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = Math.ceil(height);
  const ctx = canvas.getContext("2d") as Ctx;
  ctx.textBaseline = "middle";
  return { canvas, ctx };
}

/** Draws the plan: one canvas a sheet, the far spots on the first, then the name list when the plan keeps more
 * than INDEX_FROM spots for members. */
export function drawPlan(plan: PngPlan): HTMLCanvasElement[] {
  const look = lookOf();
  const { sheets, far } = sheetsOf(plan.spots);
  const named = byName(plan.spots, plan.nameOf, plan.words.locale);
  const index: number[][] = [];
  if (named.length > INDEX_FROM)
    for (let k = 0; k < named.length; k += 2 * INDEX_ROWS)
      index.push(named.slice(k, k + 2 * INDEX_ROWS));
  const total = sheets.length + index.length;
  const partOf = (n: number) => (total > 1 ? fill(plan.words.part, { n, total }) : "");
  const toIndex = index.length ? fill(plan.words.index, { n: sheets.length + 1 }) : "";
  const subOf = (...parts: string[]) => parts.filter(Boolean).join(" · ");
  const pictures = sheets.map((sheet, k) => {
    const first = k === 0;
    const mapH = TOP + (sheet.frame.y2 - sheet.frame.y1) * sheet.tile;
    const rowsH = Math.ceil(sheet.spots.length / 2) * ROW;
    const farH = first && far.length ? ROW + Math.ceil(far.length / 2) * ROW + PAD : 0;
    const { canvas, ctx } = canvasOf(HEAD + mapH + PAD + rowsH + farH + PAD);
    ctx.fillStyle = look.paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const c = plan.castle;
    const castleIn = meets(
      sheet.frame,
      c.x - CASTLE_HALF,
      c.x + CASTLE_HALF,
      c.y - CASTLE_HALF,
      c.y + CASTLE_HALF,
    );
    const sub = subOf(partOf(k + 1), first ? toIndex : "");
    drawHead(ctx, look, plan, sub, castleIn ? null : sheet.frame);
    let y = HEAD + drawMap(ctx, look, plan, sheet, HEAD) + PAD;
    y += drawRows(ctx, look, plan, sheet.spots, y);
    if (farH) {
      y += PAD;
      ctx.font = `700 ${ROW_PX}px ${look.font}`;
      ctx.textAlign = "left";
      ctx.fillText(plan.words.far, PAD, y + ROW / 2);
      drawRows(ctx, look, plan, far, y + ROW);
    }
    return canvas;
  });
  const lists = index.map((idx, k) => {
    const { canvas, ctx } = canvasOf(HEAD + Math.ceil(idx.length / 2) * ROW + 2 * PAD);
    ctx.fillStyle = look.paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawHead(ctx, look, plan, subOf(partOf(sheets.length + k + 1), plan.words.byName), null);
    drawRows(ctx, look, plan, idx, HEAD + PAD, true);
    return canvas;
  });
  return [...pictures, ...lists];
}

/** Saves the plan as `<file>.png`, or `<file>-1.png`, `<file>-2.png`… when it takes several pictures. */
export function exportPng(plan: PngPlan, file: string) {
  const pictures = drawPlan(plan);
  pictures.forEach((canvas, k) =>
    canvas.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = pictures.length > 1 ? `${file}-${k + 1}.png` : `${file}.png`;
      link.click();
      URL.revokeObjectURL(link.href);
    }, "image/png"),
  );
}
