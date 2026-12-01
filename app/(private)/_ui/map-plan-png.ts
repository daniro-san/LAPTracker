// The map plan's PNG (issue 1029, D176): the platform's Canvas 2D and `toBlob`, no library (the D172 comparisons
// are in D176). Drawn in the officer's browser at their tap, to post in the game; nothing is sent anywhere. The
// picture holds the plan's name and type, the castle with its turrets, each spot at true scale with its number,
// a kept spot as the map's own engraved building with its member's name at the foot of its ground (issue 1118:
// the map's layer recipe, `layersOf`, painted with Path2D), and under the map the numbered list: the coordinate and who the spot is kept for. A plan started from last
// known places (issue 1092) shows those copied places as its spots; nothing else of a member's place. With "Other alliances" on (issue 1093), each alliance's centre inside the frame is a small diamond
// with its "TAG · n" where that tag covers no spot and not the castle, and one line under the list names them
// all with their time: tags and counts only, never one of their members (D163). The frame is the spots and the
// castle, with a margin; the colours are the page's theme.
import { ENGRAVED } from "./kvk-map-art-size";
import {
  ABBEY_ART,
  CASTLE_ART,
  CASTLE_TINY_ART,
  TURRET_ART,
  TURRET_TINY_ART,
  type Engraving,
} from "./kvk-map-engraving";
import { CASTLE_HALF, HALF, TURRETS } from "./kvk-map-true-scale";
import type { SceneData } from "./kvk-map-view";
import { BUILDING, layersOf, tinyAt } from "./KvkMapEngraved";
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
/** A footprint's side, in pixels, from which its number shows, its building stands, and its name shows. */
const NUMBER_PX = 14;
const BUILDING_PX = 20;
const NAME_PX = 40;

export interface PngPlan {
  title: string;
  spots: Spot[];
  castle: { x: number; y: number };
  /** Each spot's line under the map: "X 120, Y 340 · Name" or "… · Free". */
  lineOf: (spot: Spot) => string;
  /** The name of the member a spot is kept for, drawn on the map; undefined for a free spot. */
  nameOf: (spot: Spot) => string | undefined;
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

/** The map's colour tokens the PNG reads: the engraving's layers' and the grounds'. */
const TOKENS = [...new Set([...layersOf(false).map((l) => l.token), "--map-desk"])];

/** The theme's colours and font, as the page shows them now, the map's own tokens read inside `.engraved`, and
 * whether its lines are the dark theme's (`e-scratch`). */
function lookOf() {
  // Each colour as the browser resolves it on an element, so the canvas gets a plain colour whatever the
  // token's own form.
  const sheet = document.createElement("div");
  sheet.className = "engraved";
  const probe = document.createElement("span");
  sheet.append(probe);
  document.body.append(sheet);
  const colour = (css: string) => {
    probe.style.color = css;
    return getComputedStyle(probe).color;
  };
  const token = (name: string) => colour(`var(--color-${name})`);
  const look = {
    paper: token("paper"),
    ink: token("ink"),
    plum: token("plum"),
    rule: token("rule"),
    font: getComputedStyle(document.body).fontFamily,
    map: Object.fromEntries(TOKENS.map((t) => [t, colour(`var(${t})`)])),
    /** A kept spot's ground, as the map's footprint. */
    ground: colour("color-mix(in srgb, var(--map-desk) 45%, var(--map-sheet))"),
    dark: false,
  };
  probe.className = "e-ink";
  look.dark = getComputedStyle(probe).display === "none";
  sheet.remove();
  return look;
}
type Look = ReturnType<typeof lookOf>;

/** Paints an engraving's layers with the map's recipe, its picture's units `k` pixels each from (x, y). */
function engrave(
  ctx: CanvasRenderingContext2D,
  look: Look,
  art: Engraving,
  at: Transform,
  tiny = false,
) {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(at.k, at.k);
  for (const l of layersOf(tiny)) {
    if (l.theme === (look.dark ? "light" : "dark")) continue;
    ctx.fillStyle = look.map[l.token] ?? look.ink;
    ctx.fill(new Path2D(art[l.key]), "evenodd");
  }
  ctx.restore();
}
type Transform = { x: number; y: number; k: number };

/** `text` cut with "…" to fit `width` pixels. */
function cut(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text;
  let n = text.length;
  while (n > 1 && ctx.measureText(`${text.slice(0, n)}…`).width > width) n--;
  return `${text.slice(0, n)}…`;
}

type Box = readonly [number, number, number];

/** A spot's ground: a kept spot's in the map's footprint colours, a free one dashed. */
function drawGround(ctx: CanvasRenderingContext2D, look: Look, kept: boolean, [x, y, side]: Box) {
  ctx.fillStyle = kept ? look.ground : (look.map["--map-sheet"] ?? look.paper);
  ctx.fillRect(x, y, side, side);
  ctx.strokeStyle = kept && !look.dark ? look.plum : look.ink;
  ctx.lineWidth = 1.5;
  ctx.setLineDash(kept ? [] : [4, 2]);
  ctx.strokeRect(x, y, side, side);
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
}

/** The map's engraved building on its ground, 60 % of the ground high (`u` pixels a unit, its point FOOT
 * above its base): in the ground's top part over a name, else in its middle. */
function drawBuilding(
  ctx: CanvasRenderingContext2D,
  look: Look,
  [x, y, side]: Box,
  named: boolean,
) {
  const u = (side * 0.45) / ENGRAVED.house;
  const { house, foot } = ENGRAVED;
  const point = named ? y + side * 0.2 + (house - foot) * u : y + side / 2 + (house / 2 - foot) * u;
  // Right of the middle, clear of the number in the top left corner.
  engrave(ctx, look, ABBEY_ART, {
    x: x + side * 0.62 + BUILDING.x * u,
    y: point + BUILDING.y * u,
    k: BUILDING.k * u,
  });
}

/** A name at the foot of its ground in a boxed tag, cut to the ground's width (the map's up-close rule). */
function drawName(ctx: CanvasRenderingContext2D, look: Look, [x, y, side]: Box, name: string) {
  const size = tagPx(side);
  ctx.font = `600 ${size}px ${look.font}`;
  const text = cut(ctx, name, side - 8);
  const h = size + 4;
  const w = ctx.measureText(text).width + 6;
  const [tx, ty] = [x + (side - w) / 2, y + side - h - 2];
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(tx, ty, w, h);
  ctx.strokeStyle = look.ink;
  ctx.strokeRect(tx, ty, w, h);
  ctx.fillStyle = look.ink;
  ctx.textAlign = "center";
  ctx.fillText(text, x + side / 2, ty + h / 2);
}

/** A kept spot's number in its ground's top left corner, boxed on the sheet, as large as its name or larger,
 * so "go to spot 16" reads in a phone's copy of the picture; the building stands right of it. */
function drawCornerNumber(ctx: CanvasRenderingContext2D, look: Look, [x, y, side]: Box, n: number) {
  const size = Math.round(Math.max(14, Math.min(28, side / 2.6)));
  ctx.font = `700 ${size}px ${look.font}`;
  const w = ctx.measureText(String(n)).width + 6;
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(x + 2, y + 2, w, size + 4);
  ctx.strokeStyle = look.ink;
  ctx.strokeRect(x + 2, y + 2, w, size + 4);
  ctx.fillStyle = look.ink;
  ctx.textAlign = "left";
  ctx.fillText(String(n), x + 5, y + 4 + size / 2);
}

/** The castle and its turrets, engraved as the map draws them (CastlePicture and Turret, KvkMapEngraved.tsx)
 * with its 21 × 21 tiles `side` pixels wide round its point (px, py), `tile` pixels a tile. */
function drawCastle(
  ctx: CanvasRenderingContext2D,
  look: Look,
  at: (x: number, y: number) => { px: number; py: number },
  castle: { x: number; y: number },
  tile: number,
) {
  const pic = (2 * CASTLE_HALF * tile) / ENGRAVED.castleSpan;
  const tiny = tinyAt(pic);
  const c = at(castle.x, castle.y);
  const { castlePoint: cp, turretFoot, turretPoint: tp } = ENGRAVED;
  const k = pic / 1000;
  engrave(
    ctx,
    look,
    tiny ? CASTLE_TINY_ART : CASTLE_ART,
    { x: c.px - pic * cp.x, y: c.py - pic * cp.y, k },
    tiny,
  );
  const turret = (2 * HALF * tile) / turretFoot;
  for (const t of TURRETS) {
    const p = at(castle.x + t.dx, castle.y + t.dy);
    const art = tiny ? TURRET_TINY_ART : TURRET_ART;
    engrave(
      ctx,
      look,
      art,
      { x: p.px - turret * tp.x, y: p.py - turret * tp.y, k: turret / 1000 },
      tiny,
    );
  }
}

/** A tag's letters on a ground `side` pixels wide. */
const tagPx = (side: number) => Math.round(Math.max(9, Math.min(14, side / 5)));

/**
 * One spot on the picture's map, its footprint `box` (left, top, side) in pixels: its ground and its number;
 * a kept spot from BUILDING_PX as the map's engraved building, its number in the corner, and from NAME_PX
 * its member's name at the foot of its ground.
 */
function drawSpot(
  ctx: CanvasRenderingContext2D,
  look: Look,
  spot: Spot,
  box: Box,
  name: string | undefined,
) {
  const [x, y, side] = box;
  const kept = spot.uid !== null;
  drawGround(ctx, look, kept, box);
  const named = kept && name !== undefined && side >= NAME_PX;
  const building = kept && side >= BUILDING_PX;
  if (building) drawBuilding(ctx, look, box, named);
  if (side < NUMBER_PX) return;
  if (building) drawCornerNumber(ctx, look, box, spot.n);
  else {
    ctx.fillStyle = look.ink;
    ctx.textAlign = "center";
    ctx.font = `600 ${Math.max(10, Math.min(18, side / 2.4))}px ${look.font}`;
    ctx.fillText(String(spot.n), x + side / 2, y + side / 2);
  }
  if (named) drawName(ctx, look, box, name);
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
  // The map's sheet, then the castle with its turrets.
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(0, HEAD, WIDTH, f.height);
  drawCastle(ctx, look, at, plan.castle, f.tile);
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
  // The spots, numbered: a kept one as the map's engraved building with its member's name.
  const side = 2 * HALF * f.tile;
  for (const i of order) {
    const s = plan.spots[i] as Spot;
    const [x, y] = square(s.x, s.y, HALF);
    drawSpot(ctx, look, s, [x, y, side], plan.nameOf(s));
  }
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
