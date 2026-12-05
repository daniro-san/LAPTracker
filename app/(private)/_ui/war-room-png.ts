// The war room's PNG (issue 1029, D187 decision 7 and PR 5): the city split as one picture to post in Discord,
// made in the officer's browser at their tap with the plan PNG's Canvas 2D pipeline (map-plan-png*.ts, D176;
// the D172 comparison is D176's), and nothing is sent anywhere. 1080 px wide, as the plan's. The head names the
// alliances by tag, the day and time it was made and "Planned, not held"; the map (war-room-png-map.ts); a
// legend; the planned cities in words, contested first, two columns; a footer rule. Its input is the room's
// tags and planned cities only (war-room-png-data.ts): no centre, no place, no name, no count.
import { canvasOf, savePng } from "./map-plan-png";
import { cut, line, lookOf, type Ctx, type Look } from "./map-plan-png-art";
import { COLUMN, COLUMN_GAP, PAD, WIDTH, wrap } from "./map-plan-png-lists";
import type { PngCity, RoomPng } from "./war-room-png-data";
import { drawRoomMap, frameOf, mapHeight } from "./war-room-png-map";

const TITLE_PX = 36;
const DATE_PX = 26;
const SMALL_PX = 22;
const CITY_PX = 26;
const LINE_PX = 22;
const LEGEND_ROW = 44;
const FOOT = 96;
/** A contested row's seal bar and the room it takes. */
const BAR = 14;

/** The head's lines in their fonts, and its height. */
function headOf(ctx: Ctx, look: Look, png: RoomPng) {
  const width = WIDTH - 2 * PAD;
  ctx.font = `700 ${TITLE_PX}px ${look.font}`;
  const title = wrap(ctx, png.title, width);
  ctx.font = `700 ${DATE_PX}px ${look.font}`;
  const note = wrap(ctx, png.words.note, width);
  ctx.font = `400 ${SMALL_PX}px ${look.font}`;
  const axes = wrap(ctx, png.words.axes, width);
  const height = PAD + title.length * 44 + 40 + note.length * 34 + axes.length * 30 + 24;
  return { title, note, axes, height };
}
type Head = ReturnType<typeof headOf>;

/** The title, the date, "Planned, not held" and what X, Y names, then a double rule. */
function drawHead(ctx: Ctx, look: Look, head: Head, date: string) {
  ctx.fillStyle = look.ink;
  ctx.strokeStyle = look.ink;
  ctx.textAlign = "left";
  let y = PAD + 22;
  ctx.font = `700 ${TITLE_PX}px ${look.font}`;
  for (const text of head.title) {
    ctx.fillText(text, PAD, y);
    y += 44;
  }
  ctx.font = `600 ${DATE_PX}px ${look.font}`;
  ctx.fillText(date, PAD, y - 4);
  y += 38;
  ctx.font = `700 ${DATE_PX}px ${look.font}`;
  for (const text of head.note) {
    ctx.fillText(text, PAD, y);
    y += 34;
  }
  ctx.font = `400 ${SMALL_PX}px ${look.font}`;
  ctx.globalAlpha = 0.75;
  for (const text of head.axes) {
    ctx.fillText(text, PAD, y - 4);
    y += 30;
  }
  ctx.globalAlpha = 1;
  const rule = head.height - 8;
  line(ctx, PAD, rule, WIDTH - PAD, rule, 2);
  line(ctx, PAD, rule + 4, WIDTH - PAD, rule + 4);
}

/** The legend: a planned city's dashed frame, a contested one's in seal red when the plan has one, and a city
 * no alliance plans, lighter. */
function legendOf(ctx: Ctx, look: Look, png: RoomPng) {
  const rows = [{ text: png.words.planned, seal: false as boolean | null }];
  if (png.cities.some((c) => c.tags.length > 1))
    rows.push({ text: png.words.contested, seal: true });
  rows.push({ text: png.words.unplanned, seal: null });
  ctx.font = `400 ${SMALL_PX}px ${look.font}`;
  return rows.map((row) => {
    const lines = wrap(ctx, row.text, WIDTH - 2 * PAD - 48);
    return { ...row, lines, height: Math.max(LEGEND_ROW, lines.length * 28 + 16) };
  });
}
type Legend = ReturnType<typeof legendOf>;

function drawLegend(ctx: Ctx, look: Look, legend: Legend, top: number) {
  let y = top;
  for (const row of legend) {
    const mid = y + LEGEND_ROW / 2;
    ctx.save();
    ctx.strokeStyle = row.seal ? look.seal : look.ink;
    ctx.lineWidth = row.seal === null ? 1 : 3;
    if (row.seal === null) ctx.globalAlpha = 0.5;
    else ctx.setLineDash([9, 5]);
    ctx.strokeRect(PAD + 2, mid - 14, 28, 28);
    ctx.restore();
    ctx.fillStyle = look.ink;
    ctx.textAlign = "left";
    ctx.font = `400 ${SMALL_PX}px ${look.font}`;
    row.lines.forEach((text, n) => ctx.fillText(text, PAD + 48, mid + n * 28));
    y += row.height;
  }
  return y - top;
}

/** Each planned city's rows in their fonts: its level and X, Y, then who plans it, wrapped, never cut. */
function rowsOf(ctx: Ctx, look: Look, cities: PngCity[]) {
  ctx.font = `600 ${LINE_PX}px ${look.font}`;
  return cities.map((c) => {
    const lines = wrap(ctx, c.line, COLUMN - BAR);
    return { c, lines, height: 36 + lines.length * 30 + 16 };
  });
}
type Rows = ReturnType<typeof rowsOf>;

/** Where the second column starts: at the row whose middle passes half the list's height. */
function splitOf(rows: Rows) {
  const half = rows.reduce((s, r) => s + r.height, 0) / 2;
  let before = 0;
  const k = rows.findIndex((r) => {
    const past = before + r.height / 2 > half;
    before += r.height;
    return past;
  });
  return k < 0 ? rows.length : k;
}

const heightOf = (rows: Rows) => rows.reduce((s, r) => s + r.height, 0);
const listHeight = (rows: Rows) => {
  const k = splitOf(rows);
  return 48 + Math.max(heightOf(rows.slice(0, k)), heightOf(rows.slice(k)));
};

/** The planned cities in words under their heading, in two columns; a contested one with a seal bar. */
function drawList(ctx: Ctx, look: Look, head: string, rows: Rows, top: number) {
  ctx.fillStyle = look.ink;
  ctx.textAlign = "left";
  ctx.font = `700 ${CITY_PX}px ${look.font}`;
  ctx.fillText(head, PAD, top + 18);
  const k = splitOf(rows);
  [rows.slice(0, k), rows.slice(k)].forEach((column, n) => {
    const x = PAD + n * (COLUMN + COLUMN_GAP);
    let y = top + 48;
    for (const { c, lines, height } of column) {
      const contested = c.tags.length > 1;
      if (contested) {
        ctx.fillStyle = look.seal;
        ctx.fillRect(x, y + 4, 5, height - 16);
      }
      const tx = contested ? x + BAR : x;
      ctx.fillStyle = look.ink;
      ctx.font = `700 ${CITY_PX}px ${look.font}`;
      ctx.fillText(c.city, tx, y + 18);
      ctx.font = `${contested ? 600 : 400} ${LINE_PX}px ${look.font}`;
      lines.forEach((text, i) => ctx.fillText(text, tx, y + 50 + i * 30));
      y += height;
    }
  });
}

/** The footer: a rule, the title and the date, and "Planned, not held" under them. */
function drawFoot(ctx: Ctx, look: Look, png: RoomPng, date: string, height: number) {
  const title = png.title;
  const y = height - FOOT + 12;
  ctx.strokeStyle = look.ink;
  line(ctx, PAD, y, WIDTH - PAD, y);
  ctx.fillStyle = look.ink;
  ctx.font = `400 ${SMALL_PX}px ${look.font}`;
  ctx.textAlign = "right";
  ctx.fillText(date, WIDTH - PAD, y + 26);
  const room = WIDTH - 2 * PAD - ctx.measureText(date).width - 24;
  ctx.textAlign = "left";
  ctx.fillText(cut(ctx, title, room), PAD, y + 26);
  ctx.font = `700 ${SMALL_PX}px ${look.font}`;
  ctx.fillText(png.words.stamp, PAD, y + 58);
}

/** Draws the room's city plan as one picture; `date` is when it is made ("Dec 5, 2026, 18:40 ST"). */
export function drawRoom(png: RoomPng, date: string): HTMLCanvasElement {
  const look = lookOf();
  const probe = canvasOf(1).ctx;
  const head = headOf(probe, look, png);
  const frame = frameOf(png.cities);
  const rows = rowsOf(probe, look, png.cities);
  const legend = legendOf(probe, look, png);
  const height =
    head.height +
    PAD +
    mapHeight(frame) +
    PAD +
    legend.reduce((h, r) => h + r.height, 0) +
    PAD +
    listHeight(rows) +
    PAD +
    FOOT;
  const { canvas, ctx } = canvasOf(height);
  ctx.fillStyle = look.paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawHead(ctx, look, head, date);
  let y = head.height + PAD;
  y +=
    drawRoomMap(
      ctx,
      look,
      { cities: png.cities, mud: png.words.mud, stamp: png.words.stamp },
      frame,
      y,
    ) + PAD;
  y += drawLegend(ctx, look, legend, y) + PAD;
  drawList(ctx, look, png.words.head, rows, y);
  drawFoot(ctx, look, png, date, height);
  return canvas;
}

/** Saves the room's city plan as `<file>.png`. */
export function exportRoomPng(png: RoomPng, date: string, file: string) {
  savePng(drawRoom(png, date), `${file}.png`);
}
