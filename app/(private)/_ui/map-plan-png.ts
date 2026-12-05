// The map plan's PNG (issue 1029, D176): the platform's Canvas 2D and `toBlob`, no library (the D172 comparisons
// are in D176). Drawn in the officer's browser at their tap, to post in the game; nothing is sent anywhere.
// Made for a member on a phone in Discord (owner's feedback, 2026-12-03; D176 amendment 2026-12-03). Each part
// (map-plan-sheets.ts) is one picture, engraved as the A2 desk map: a double-ruled frame with the X of each
// column and the Y of each row on a ruled band, the spots as tinted plots with "+" where they meet, every
// number at least NUMBER_MIN_PX in a double ring, and under the map the part's spots by number with whole
// names and X, Y. The head says what X, Y names and points to the castle unless its middle is on the part; the
// first part lists the far spots and shows where every part lies; every part says where the name list is; a
// footer rule closes it. A big plan ends with its names in alphabetical order. Other alliances are not in the
// picture. The colours are the page's theme.
import type { Spot } from "./map-plan-edit";
import { cut, line, lookOf, type Ctx, type Look } from "./map-plan-png-art";
import {
  drawList,
  layList,
  listHeight,
  nameRows,
  COLUMN,
  COLUMN_GAP,
  PAD,
  ROW_PX,
  WIDTH,
  wrap,
} from "./map-plan-png-lists";
import { drawLocator, LOCATOR } from "./map-plan-png-locator";
import { drawMap, mapBlockHeight } from "./map-plan-png-map";
import { byName, sheetsOf, type Frame, type Sheet } from "./map-plan-sheets";
import type { PlanWords } from "./MapPlanSpots";

export { NUMBER_MIN_PX } from "./map-plan-png-art";

const HEADING_PX = 26;
const SMALL_PX = 22;
/** The castle arrow's room in the head. */
const ARROW = 44;
const FOOT = 64;
/** A name list's picture holds at most this much list, in pixels a column. */
const INDEX_H = 2100;
/** A plan with more spots kept for members than this ends with its names in alphabetical order. */
export const INDEX_FROM = 24;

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
    /** "Castle {place} · about {n} tiles away". */
    castle: string;
    far: string;
    byName: string;
    /** "Find your name: part {n}", and "…: parts {from}–{to}" when the names take several pictures. */
    index: string;
    indexMany: string;
    /** What X, Y names and how the picture is drawn. */
    axes: string;
    locator: string;
    otherAlphabets: string;
    locale: string;
  };
}

/** The picture's words, picked from the planner's dictionary. */
export function pngWords(w: PlanWords): PngPlan["words"] {
  return {
    free: w["mapPlan.spots.free"],
    part: w["mapPlan.png.part"],
    castle: w["mapPlan.png.castle"],
    far: w["mapPlan.png.far"],
    byName: w["mapPlan.png.byName"],
    index: w["mapPlan.png.index"],
    indexMany: w["mapPlan.png.indexMany"],
    axes: w["mapPlan.png.axes"],
    locator: w["mapPlan.png.locator"],
    otherAlphabets: w["mapPlan.png.otherAlphabets"],
    locale: w.map.frame.locale,
  };
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (all, k: string) => String(values[k] ?? all));

/** The head's layout: the castle's line (on the part's row when both fit, else on its own row) and the axes
 * note's lines (map parts only), and its height. */
function headOf(
  ctx: Ctx,
  look: Look,
  plan: PngPlan,
  sub: string,
  castleFrom: Frame | null,
  axes: boolean,
) {
  let castle = null;
  if (castleFrom) {
    const [mx, my] = [(castleFrom.x1 + castleFrom.x2) / 2, (castleFrom.y1 + castleFrom.y2) / 2];
    const [dx, dy] = [plan.castle.x - mx, plan.castle.y - my];
    const place = plan.placeOf({ ...plan.castle, uid: null, n: 0 });
    const text = fill(plan.words.castle, { place, n: Math.round(Math.hypot(dx, dy)) });
    ctx.font = `600 ${ROW_PX - 2}px ${look.font}`;
    const room = WIDTH - 2 * PAD - ctx.measureText(sub).width - ARROW - 24;
    castle = { text, angle: Math.atan2(-dy, dx), own: ctx.measureText(text).width > room };
  }
  ctx.font = `400 ${SMALL_PX}px ${look.font}`;
  const notes = axes ? wrap(ctx, plan.words.axes, WIDTH - 2 * PAD) : [];
  const rows = castle?.own ? 3 : 2;
  return { castle, notes, rows, height: PAD + rows * 44 + notes.length * 28 + 20 };
}
type Head = ReturnType<typeof headOf>;

/** The title; under it the part and where the name list is, and, when the castle's middle is off the part, an
 * arrow its way (X across, Y up) with its X, Y and distance from the part's middle; then what X, Y names; then
 * a double rule. */
function drawHead(ctx: Ctx, look: Look, plan: PngPlan, sub: string, head: Head) {
  ctx.fillStyle = look.ink;
  ctx.strokeStyle = look.ink;
  ctx.textAlign = "left";
  ctx.font = `700 36px ${look.font}`;
  ctx.fillText(cut(ctx, plan.title, WIDTH - 2 * PAD), PAD, PAD + 22);
  const row = (n: number) => PAD + 22 + n * 44;
  ctx.font = `600 ${ROW_PX - 2}px ${look.font}`;
  ctx.fillText(sub, PAD, row(1));
  if (head.castle) {
    const { text, angle, own } = head.castle;
    const y = row(own ? 2 : 1);
    const textAt = own ? PAD + ARROW + ctx.measureText(text).width : WIDTH - PAD;
    ctx.textAlign = "right";
    ctx.fillText(text, textAt, y);
    const ax = textAt - ctx.measureText(text).width - ARROW / 2;
    ctx.save();
    ctx.translate(ax, y);
    ctx.rotate(angle);
    ctx.lineCap = "round";
    line(ctx, -16, 0, 16, 0, 4);
    line(ctx, 6, -9, 16, 0, 4);
    line(ctx, 6, 9, 16, 0, 4);
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.textAlign = "left";
  ctx.font = `400 ${SMALL_PX}px ${look.font}`;
  head.notes.forEach((text, n) => ctx.fillText(text, PAD, row(head.rows) - 8 + n * 28));
  ctx.restore();
  const rule = head.height - 8;
  line(ctx, PAD, rule, WIDTH - PAD, rule, 2);
  line(ctx, PAD, rule + 4, WIDTH - PAD, rule + 4);
}

/** The footer: a rule, the plan's title and which part this is. */
function drawFoot(ctx: Ctx, look: Look, plan: PngPlan, height: number, part: string) {
  const y = height - FOOT + 12;
  ctx.strokeStyle = look.ink;
  line(ctx, PAD, y, WIDTH - PAD, y);
  ctx.fillStyle = look.ink;
  ctx.font = `400 ${SMALL_PX}px ${look.font}`;
  ctx.textAlign = "left";
  ctx.fillText(cut(ctx, plan.title, WIDTH / 2), PAD, y + 26);
  ctx.textAlign = "right";
  ctx.font = `600 ${SMALL_PX}px ${look.font}`;
  ctx.fillText(part, WIDTH - PAD, y + 26);
}

/** A canvas WIDTH pixels wide and `height` high, its text set on the middle of its line. */
export function canvasOf(height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = Math.ceil(height);
  const ctx = canvas.getContext("2d") as Ctx;
  ctx.textBaseline = "middle";
  return { canvas, ctx };
}

/** The name list's pictures: rows by name, each picture at most INDEX_H pixels a column. */
function indexOf(ctx: Ctx, look: Look, plan: PngPlan) {
  const order = byName(plan.spots, plan.nameOf, plan.words.locale);
  if (order.length <= INDEX_FROM) return [];
  const named = (i: number) => plan.nameOf(plan.spots[i] as Spot) as string;
  const rows = nameRows(order, named, plan.words.otherAlphabets);
  // As few pictures as INDEX_H allows, the rows shared evenly between them.
  // A list a little over INDEX_H stays one picture rather than spill a few names onto a second.
  const count = Math.max(
    1,
    Math.ceil(listHeight(layList(ctx, look, plan, rows)) / (INDEX_H * 1.1)),
  );
  const each = Math.ceil(rows.length / count);
  return Array.from({ length: count }, (_, n) =>
    layList(ctx, look, plan, rows.slice(n * each, (n + 1) * each)),
  );
}

interface PartSet {
  look: Look;
  sheets: Sheet[];
  far: number[];
  drawn: number[];
  /** "Part n of N", for the footer; the head's part line, empty when the plan is one picture. */
  partOf: (n: number) => string;
  headPart: (n: number) => string;
  join: (...parts: string[]) => string;
  toIndex: string;
}

/** The first part's last block: the far spots in the left column and, beside them, where every part lies,
 * each under its heading; null on the other parts, or when there is neither. */
function firstBlockOf(probe: Ctx, plan: PngPlan, set: PartSet) {
  const { look, sheets, far } = set;
  const locate = sheets.length > 1 || far.length > 0;
  if (!locate) return null;
  const farList = layList(
    probe,
    look,
    plan,
    far.map((spot) => ({ spot })),
  );
  probe.font = `700 ${HEADING_PX}px ${look.font}`;
  const farHead = far.length ? wrap(probe, plan.words.far, COLUMN) : [];
  const head = 2 * PAD + Math.max(farHead.length, 1) * (HEADING_PX + 8);
  return { farList, farHead, head, height: head + Math.max(listHeight(farList, true), LOCATOR) };
}

function drawFirstBlock(ctx: Ctx, plan: PngPlan, set: PartSet, last: FirstBlock, top: number) {
  const { look } = set;
  ctx.fillStyle = look.ink;
  ctx.textAlign = "left";
  ctx.font = `700 ${HEADING_PX}px ${look.font}`;
  const right = PAD + COLUMN + COLUMN_GAP;
  const headAt = top + 2 * PAD + HEADING_PX / 2;
  last.farHead.forEach((text, n) => ctx.fillText(text, PAD, headAt + n * (HEADING_PX + 8)));
  ctx.fillText(plan.words.locator, right, headAt);
  drawList(ctx, look, plan, last.farList, top + last.head, false, true);
  drawLocator(ctx, look, plan, set.sheets, right, top + last.head);
}
type FirstBlock = NonNullable<ReturnType<typeof firstBlockOf>>;
type Laid = ReturnType<typeof layList>;

/** One part's picture: the head, the map, its spots by number; on the first, the far spots and where every
 * part lies; the footer. */
function drawPart(plan: PngPlan, set: PartSet, k: number) {
  const { look } = set;
  const sheet = set.sheets[k] as Sheet;
  const probe = canvasOf(1).ctx;
  const [c, f] = [plan.castle, sheet.frame];
  const castleIn = c.x > f.x1 && c.x < f.x2 && c.y > f.y1 && c.y < f.y2;
  const sub = set.join(set.headPart(k + 1), set.toIndex);
  const head = headOf(probe, look, plan, sub, castleIn ? null : f, true);
  const list = layList(
    probe,
    look,
    plan,
    sheet.spots.map((spot) => ({ spot })),
  );
  const last = k === 0 ? firstBlockOf(probe, plan, set) : null;
  const listH = PAD + listHeight(list) + (last?.height ?? 0);
  const height = head.height + PAD + mapBlockHeight(sheet) + listH + FOOT;
  const { canvas, ctx } = canvasOf(height);
  ctx.fillStyle = look.paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawHead(ctx, look, plan, sub, head);
  let y = head.height + PAD;
  y += drawMap(ctx, look, plan, sheet, set.drawn, y) + PAD;
  drawList(ctx, look, plan, list, y);
  if (last) drawFirstBlock(ctx, plan, set, last, y + listHeight(list));
  drawFoot(ctx, look, plan, height, set.partOf(k + 1));
  return canvas;
}

/** Draws the plan: one canvas a part, then the name list when the plan keeps more than INDEX_FROM spots for
 * members. Every part says where the name list is. */
export function drawPlan(plan: PngPlan): HTMLCanvasElement[] {
  const look = lookOf();
  const probe = canvasOf(1).ctx;
  const { sheets, far } = sheetsOf(plan.spots);
  const index = indexOf(probe, look, plan);
  const total = sheets.length + index.length;
  const first = sheets.length + 1;
  const set: PartSet = {
    look,
    sheets,
    far,
    drawn: sheets.flatMap((s) => s.spots),
    partOf: (n) => fill(plan.words.part, { n, total }),
    headPart: (n) => (total > 1 ? fill(plan.words.part, { n, total }) : ""),
    join: (...parts) => parts.filter(Boolean).join(" · "),
    toIndex:
      index.length > 1
        ? fill(plan.words.indexMany, { from: first, to: total })
        : index.length
          ? fill(plan.words.index, { n: first })
          : "",
  };
  const nameAt = (laid: Laid, end: boolean) => {
    const rows = laid.flatMap(({ row }) => ("spot" in row ? [row.spot] : []));
    const i = end ? rows.at(-1) : rows[0];
    return i === undefined ? "" : (plan.nameOf(plan.spots[i] as Spot) ?? "");
  };
  const lists = index.map((laid, k) => {
    const part = set.partOf(first + k);
    // With the names over several pictures, each says which names it holds.
    const range = index.length > 1 ? `${nameAt(laid, false)} – ${nameAt(laid, true)}` : "";
    const sub = set.join(set.headPart(first + k), plan.words.byName, range);
    const head = headOf(probe, look, plan, sub, null, false);
    const height = head.height + PAD + listHeight(laid) + PAD + FOOT;
    const { canvas, ctx } = canvasOf(height);
    ctx.fillStyle = look.paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawHead(ctx, look, plan, sub, head);
    drawList(ctx, look, plan, laid, head.height + PAD, true);
    drawFoot(ctx, look, plan, height, part);
    return canvas;
  });
  return [...sheets.map((_, k) => drawPart(plan, set, k)), ...lists];
}

/** Saves the plan as `<file>.png`, or `<file>-part-1-of-4.png`… when it takes several pictures, so they sort;
 * returns how many. */
export function exportPng(plan: PngPlan, file: string) {
  const pictures = drawPlan(plan);
  const n = pictures.length;
  pictures.forEach((canvas, k) =>
    savePng(canvas, n > 1 ? `${file}-part-${k + 1}-of-${n}.png` : `${file}.png`),
  );
  return n;
}

/** Saves a canvas as the PNG `name` through a download link; nothing is sent anywhere. */
export function savePng(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }, "image/png");
}
