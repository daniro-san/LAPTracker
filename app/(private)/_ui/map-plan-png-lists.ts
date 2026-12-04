// The map plan's PNG lists (owner's feedback, 2026-12-03): under each part's map its spots by number, and at
// the end of a big plan every name in alphabetical order, each row with the spot's number, the member's whole
// name (wrapped, never cut: two names that start alike must still part) and its X, Y. Two columns, balanced by
// height, with a faint rule between them. In the name list, a line marks where the Latin names end.
import type { Spot } from "./map-plan-edit";
import type { Ctx, Look } from "./map-plan-png-art";

export const WIDTH = 1080;
export const PAD = 24;
const GAP = 48;
export const COLUMN = (WIDTH - 2 * PAD - GAP) / 2;
export const COLUMN_GAP = GAP;
const LINE = 36;
const ROW_PAD = 12;
const NUMBER_W = 60;
export const ROW_PX = 30;

/** A row: a spot, or a line naming what follows. */
export type Row = { spot: number } | { label: string };
export interface ListPlan {
  spots: Spot[];
  placeOf: (spot: Spot) => string;
  nameOf: (spot: Spot) => string | undefined;
  words: { free: string };
}

/** `text` broken between letters into pieces at most `width` pixels wide. */
function byLetter(ctx: Ctx, text: string, width: number) {
  const pieces = [""];
  for (const ch of text) {
    const last = pieces.length - 1;
    if (pieces[last] && ctx.measureText(pieces[last] + ch).width > width) pieces.push(ch);
    else pieces[last] += ch;
  }
  return pieces;
}

/** `text` in lines at most `width` pixels wide, broken after a space, a hyphen or an underscore, else
 * between letters: never cut. */
export function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const part of text.match(/[^\s_-]+[\s_-]*|[\s_-]+/g) ?? [text]) {
    if (ctx.measureText(line + part).width <= width) line += part;
    else {
      if (line) lines.push(line.trimEnd());
      const pieces = byLetter(ctx, part, width);
      line = pieces.pop() ?? "";
      lines.push(...pieces);
    }
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

interface Laid {
  row: Row;
  lines: string[];
  height: number;
}

/** Each row's lines and height, in the list's fonts. */
export function layList(ctx: Ctx, look: Look, plan: ListPlan, rows: Row[]): Laid[] {
  return rows.map((row) => {
    if ("label" in row) return { row, lines: [row.label], height: LINE + ROW_PAD };
    const spot = plan.spots[row.spot] as Spot;
    ctx.font = `400 ${ROW_PX - 2}px ${look.font}`;
    const room = COLUMN - NUMBER_W - 16 - ctx.measureText(plan.placeOf(spot)).width - 16;
    ctx.font = `600 ${ROW_PX}px ${look.font}`;
    const lines = wrap(ctx, plan.nameOf(spot) ?? plan.words.free, room);
    return { row, lines, height: lines.length * LINE + ROW_PAD };
  });
}

const heightOf = (laid: Laid[]) => laid.reduce((s, l) => s + l.height, 0);

/** Where the second column starts: at the row whose middle passes half the list's height; none in `one`. */
function splitOf(laid: Laid[], one = false) {
  if (one) return laid.length;
  const half = heightOf(laid) / 2;
  let before = 0;
  for (const [k, l] of laid.entries()) {
    if (before + l.height / 2 > half) return k;
    before += l.height;
  }
  return laid.length;
}

/** The list's height in two columns, or in the left one alone (`one`). */
export function listHeight(laid: Laid[], one = false) {
  const k = splitOf(laid, one);
  return Math.max(heightOf(laid.slice(0, k)), heightOf(laid.slice(k)));
}

/** Draws the rows from `top` in two columns, or in the left one alone (`one`): the number, the name and the
 * X, Y; `nameFirst` for the name list, where the reader looks for their name. */
export function drawList(
  ctx: Ctx,
  look: Look,
  plan: ListPlan,
  laid: Laid[],
  top: number,
  nameFirst = false,
  one = false,
) {
  const k = splitOf(laid, one);
  ctx.strokeStyle = look.rule;
  ctx.lineWidth = 1;
  if (!one) {
    ctx.beginPath();
    ctx.moveTo(WIDTH / 2, top);
    ctx.lineTo(WIDTH / 2, top + listHeight(laid));
    ctx.stroke();
  }
  [laid.slice(0, k), laid.slice(k)].forEach((column, c) => {
    const x = PAD + c * (COLUMN + GAP);
    let y = top;
    for (const { row, lines, height } of column) {
      const mid = y + ROW_PAD / 2 + LINE / 2;
      ctx.fillStyle = look.ink;
      if ("label" in row) {
        ctx.font = `italic 600 ${ROW_PX - 6}px ${look.font}`;
        ctx.textAlign = "left";
        ctx.fillText(row.label, x, mid);
        ctx.strokeStyle = look.ink;
        ctx.beginPath();
        ctx.moveTo(x, y + height - 4);
        ctx.lineTo(x + COLUMN, y + height - 4);
        ctx.stroke();
      } else drawRow(ctx, look, plan, plan.spots[row.spot] as Spot, lines, [x, mid], nameFirst);
      y += height;
    }
  });
}

function drawRow(
  ctx: Ctx,
  look: Look,
  plan: ListPlan,
  spot: Spot,
  lines: string[],
  [x, y]: [number, number],
  nameFirst: boolean,
) {
  ctx.font = `400 ${ROW_PX - 2}px ${look.font}`;
  ctx.textAlign = "right";
  const place = plan.placeOf(spot);
  ctx.fillText(place, x + COLUMN, y);
  const placeW = ctx.measureText(place).width;
  ctx.font = `700 ${ROW_PX}px ${look.font}`;
  const numberAt = nameFirst ? x + COLUMN - placeW - 16 : x + NUMBER_W;
  ctx.fillText(String(spot.n), numberAt, y);
  ctx.textAlign = "left";
  ctx.font = `${nameFirst ? 600 : 400} ${ROW_PX}px ${look.font}`;
  const nameAt = nameFirst ? x : x + NUMBER_W + 16;
  lines.forEach((line, n) => ctx.fillText(line, nameAt, y + n * LINE));
}

/** The name list's rows, with `label` where the names leave the first name's alphabet (Latin or not): after
 * the Latin names in most languages, after the Cyrillic ones in Russian. */
export function nameRows(order: number[], nameOf: (i: number) => string, label: string): Row[] {
  const latin = (i: number) => /\p{Script=Latin}/u.test(nameOf(i).match(/\p{L}/u)?.[0] ?? "a");
  const first = order.findIndex((i) => latin(i) !== latin(order[0] as number));
  const rows: Row[] = order.map((spot) => ({ spot }));
  if (first > 0) rows.splice(first, 0, { label });
  return rows;
}
