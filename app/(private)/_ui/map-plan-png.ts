// The map plan's PNG (issue 1029, D176): the platform's Canvas 2D and `toBlob`, no library (the D172 comparison
// is in D176). Drawn in the officer's browser at their tap, to post in the game; nothing is sent anywhere. The
// picture holds the plan's name and type, the castle with its turrets, each spot at true scale with its number,
// and under the map the numbered list: the coordinate and who the spot is kept for. A plan started from last
// known places (issue 1092) shows those copied places as its spots; nothing else of a member's place. With "Other alliances" on (issue 1093), each alliance's centre inside the frame is a small diamond
// with its "TAG · n" where that tag covers no spot and not the castle, and one line under the list names them
// all with their time: tags and counts only, never one of their members (D163). The frame is the spots and the
// castle, with a margin; the colours are the page's theme.
import { CASTLE_HALF, HALF, TURRETS } from "./kvk-map-true-scale";
import type { SceneData } from "./kvk-map-view";
import { byNumber, type Spot } from "./map-plan-edit";

/** The picture's width, and its map's greatest height, in pixels. */
const WIDTH = 1200;
const MAP_MAX = 1600;
/** Tiles of margin round what the picture frames. */
const MARGIN = 6;
/** The largest and smallest size of a tile, in pixels. */
const TILE_MAX = 24;
const TILE_MIN = 1;
const HEAD = 64;
const LINE = 26;
const COLUMN = 300;
const GAP = 16;

export interface PngPlan {
  title: string;
  spots: Spot[];
  castle: { x: number; y: number };
  /** Each spot's line under the map: "X 120, Y 340 · Name" or "… · Free". */
  lineOf: (spot: Spot) => string;
  /** The other alliances while they are shown: their centres with "TAG · n", and the line naming them all. */
  others: { clusters: SceneData["clusters"]; line: string } | null;
}

type Rect = readonly [number, number, number, number];
const meets = (a: Rect, b: Rect) =>
  a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

const inside = (a: Rect, b: Rect) =>
  a[0] >= b[0] && a[1] >= b[1] && a[0] + a[2] <= b[0] + b[2] && a[1] + a[3] <= b[1] + b[3];

/** Draws each centre inside the map as a diamond `r` pixels from its point, and its tag to its right where
 * the tag is wholly on the map and covers no spot, the castle or another tag. */
function drawOthers(
  ctx: CanvasRenderingContext2D,
  others: SceneData["clusters"],
  at: (x: number, y: number) => { px: number; py: number },
  keepOff: Rect[],
  map: Rect,
  r: number,
) {
  ctx.textAlign = "left";
  for (const c of others) {
    const { px, py } = at(c.x, c.y);
    if (!meets([px, py, 0.1, 0.1], map)) continue;
    ctx.beginPath();
    ctx.moveTo(px, py - r);
    ctx.lineTo(px + r, py);
    ctx.lineTo(px, py + r);
    ctx.lineTo(px - r, py);
    ctx.closePath();
    ctx.setLineDash([2, 2]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    const box = [px + r + 3, py - r, ctx.measureText(c.label).width, 2 * r] as const;
    if (!inside(box, map) || keepOff.some((k) => meets(box, k))) continue;
    ctx.fillText(c.label, box[0], py);
    keepOff.push(box);
  }
}

/** The tiles the picture frames (the spots and the castle with its turrets, plus the margin), the size of a
 * tile in pixels, and the map's height. */
export function frameOf(spots: Spot[], castle: { x: number; y: number }) {
  const xs = [
    castle.x - CASTLE_HALF,
    castle.x + CASTLE_HALF,
    ...spots.flatMap((s) => [s.x - HALF, s.x + HALF]),
  ];
  const ys = [
    castle.y - CASTLE_HALF,
    castle.y + CASTLE_HALF,
    ...spots.flatMap((s) => [s.y - HALF, s.y + HALF]),
  ];
  const [x1, x2] = [Math.min(...xs) - MARGIN, Math.max(...xs) + MARGIN];
  const [y1, y2] = [Math.min(...ys) - MARGIN, Math.max(...ys) + MARGIN];
  const tile = Math.max(TILE_MIN, Math.min(TILE_MAX, WIDTH / (x2 - x1), MAP_MAX / (y2 - y1)));
  // Centred across when the frame is narrower than the picture.
  const left = (WIDTH - (x2 - x1) * tile) / 2;
  return { x1, y2, tile, left, height: Math.ceil((y2 - y1) * tile) };
}

/** The theme's colours and font, as the page shows them now. */
function lookOf() {
  // Each colour as the browser resolves it on an element, so the canvas gets a plain rgb() whatever the token's
  // own form.
  const probe = document.createElement("span");
  document.body.append(probe);
  const token = (name: string) => {
    probe.style.color = `var(--color-${name})`;
    return getComputedStyle(probe).color;
  };
  const look = {
    paper: token("paper"),
    ink: token("ink"),
    plum: token("plum"),
    rule: token("rule"),
    font: getComputedStyle(document.body).fontFamily,
  };
  probe.remove();
  return look;
}

/** Draws the plan on a new canvas. */
export function drawPlan(plan: PngPlan): HTMLCanvasElement {
  const f = frameOf(plan.spots, plan.castle);
  const order = byNumber(plan.spots);
  const perColumn = Math.ceil(order.length / Math.floor(WIDTH / COLUMN)) || 0;
  const othersHeight = plan.others ? LINE + GAP : 0;
  const listHeight = perColumn * LINE + (perColumn ? 2 * GAP : 0) + othersHeight;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEAD + f.height + listHeight;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const look = lookOf();
  const at = (x: number, y: number) => ({
    px: f.left + (x - f.x1) * f.tile,
    py: HEAD + (f.y2 - y) * f.tile,
  });
  const square = (x: number, y: number, half: number) => {
    const p = at(x - half, y + half);
    return [p.px, p.py, 2 * half * f.tile, 2 * half * f.tile] as const;
  };
  ctx.fillStyle = look.paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = look.ink;
  ctx.textBaseline = "middle";
  ctx.font = `600 28px ${look.font}`;
  ctx.fillText(plan.title, GAP, HEAD / 2, WIDTH - 2 * GAP);
  // The castle with its turrets.
  ctx.strokeStyle = look.ink;
  ctx.globalAlpha = 0.15;
  ctx.fillRect(...square(plan.castle.x, plan.castle.y, CASTLE_HALF));
  ctx.globalAlpha = 0.6;
  for (const t of TURRETS)
    ctx.fillRect(...square(plan.castle.x + t.dx, plan.castle.y + t.dy, HALF));
  ctx.globalAlpha = 1;
  ctx.strokeRect(...square(plan.castle.x, plan.castle.y, CASTLE_HALF));
  // The other alliances, under the spots so none is hidden.
  if (plan.others) {
    ctx.strokeStyle = look.ink;
    ctx.fillStyle = look.ink;
    // The mark and its tag grow with the map's scale, so they still read in a phone's picture of it.
    const r = Math.max(8, Math.min(16, f.tile * 0.8));
    ctx.font = `600 ${Math.round(2 * r)}px ${look.font}`;
    const keepOff = [
      ...plan.spots.map((s) => square(s.x, s.y, HALF)),
      square(plan.castle.x, plan.castle.y, CASTLE_HALF),
    ];
    drawOthers(ctx, plan.others.clusters, at, keepOff, [0, HEAD, WIDTH, f.height], r);
  }
  // The spots, numbered; a kept spot is filled.
  ctx.textAlign = "center";
  const side = 2 * HALF * f.tile;
  ctx.font = `600 ${Math.max(10, Math.min(18, side / 2.4))}px ${look.font}`;
  order.forEach((i) => {
    const s = plan.spots[i] as Spot;
    const box = square(s.x, s.y, HALF);
    ctx.fillStyle = s.uid === null ? look.paper : look.plum;
    ctx.fillRect(...box);
    ctx.strokeStyle = s.uid === null ? look.ink : look.plum;
    ctx.strokeRect(...box);
    if (side >= 14) {
      ctx.fillStyle = s.uid === null ? look.ink : look.paper;
      ctx.fillText(String(s.n), box[0] + side / 2, box[1] + side / 2);
    }
  });
  // The numbered list.
  ctx.textAlign = "left";
  ctx.fillStyle = look.ink;
  ctx.font = `400 18px ${look.font}`;
  order.forEach((i, n) => {
    const [col, row] = [Math.floor(n / perColumn), n % perColumn];
    const s = plan.spots[i] as Spot;
    const text = `${s.n}. ${plan.lineOf(s)}`;
    ctx.fillText(
      text,
      GAP + col * COLUMN,
      HEAD + f.height + GAP + row * LINE + LINE / 2,
      COLUMN - GAP,
    );
  });
  if (plan.others)
    ctx.fillText(plan.others.line, GAP, canvas.height - GAP - LINE / 2, WIDTH - 2 * GAP);
  return canvas;
}

/** Saves the plan as `<file>.png`. */
export function exportPng(plan: PngPlan, file: string) {
  drawPlan(plan).toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${file}.png`;
    link.click();
    URL.revokeObjectURL(link.href);
  }, "image/png");
}
