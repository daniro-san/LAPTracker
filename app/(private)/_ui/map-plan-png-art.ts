// The map plan's PNG pieces (issue 1118; owner's feedback, 2026-12-03): the theme's colours, and each spot and
// the castle drawn with the map's own engravings (the layer recipe `layersOf`, painted with Path2D). The sheets,
// the head and the lists are map-plan-png.ts's.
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
import { BUILDING, layersOf, tinyAt } from "./KvkMapEngraved";
import type { Spot } from "./map-plan-edit";

/** A spot's number, at least: about 10 points on a phone's screen when the picture fills its width. */
export const NUMBER_MIN_PX = 30;

/** The map's colour tokens the PNG reads: the engraving's layers' and the grounds'. */
const TOKENS = [...new Set([...layersOf(false).map((l) => l.token), "--map-desk"])];

/** The theme's colours and font, as the page shows them now, the map's own tokens read inside `.engraved`, and
 * whether its lines are the dark theme's (`e-scratch`). */
export function lookOf() {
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
export type Look = ReturnType<typeof lookOf>;
export type Ctx = CanvasRenderingContext2D;

/** Paints an engraving's layers with the map's recipe, its picture's units `k` pixels each from (x, y). */
function engrave(ctx: Ctx, look: Look, art: Engraving, at: Transform, tiny = false) {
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
export function cut(ctx: Ctx, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text;
  let n = text.length;
  while (n > 1 && ctx.measureText(`${text.slice(0, n)}…`).width > width) n--;
  return `${text.slice(0, n)}…`;
}

export type Box = readonly [number, number, number];

/** A spot's ground: a kept spot's in the map's footprint colours, a free one dashed. */
export function drawGround(ctx: Ctx, look: Look, kept: boolean, [x, y, side]: Box) {
  ctx.fillStyle = kept ? look.ground : (look.map["--map-sheet"] ?? look.paper);
  ctx.fillRect(x, y, side, side);
  ctx.strokeStyle = kept && !look.dark ? look.plum : look.ink;
  ctx.lineWidth = 2;
  ctx.setLineDash(kept ? [] : [6, 3]);
  ctx.strokeRect(x, y, side, side);
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
}

/** The map's engraved building in its ground's top right, clear of the number and the name. */
function drawBuilding(ctx: Ctx, look: Look, [x, y, side]: Box) {
  const u = (side * 0.4) / ENGRAVED.house;
  const { house, foot } = ENGRAVED;
  const point = y + side * 0.12 + (house - foot) * u;
  engrave(ctx, look, ABBEY_ART, {
    x: x + side * 0.7 + BUILDING.x * u,
    y: point + BUILDING.y * u,
    k: BUILDING.k * u,
  });
}

/** A spot's number: never under NUMBER_MIN_PX, so "go to spot 16" reads in a phone's copy of the picture. */
export const numberPx = (side: number) =>
  Math.round(Math.max(NUMBER_MIN_PX, Math.min(52, side * 0.36)));

/** A name at the foot of its ground in a boxed tag, cut to the ground's width (the map's up-close rule). */
function drawName(ctx: Ctx, look: Look, [x, y, side]: Box, name: string) {
  const size = Math.round(Math.max(15, Math.min(24, side / 5.5)));
  ctx.font = `600 ${size}px ${look.font}`;
  const text = cut(ctx, name, side - 10);
  const h = size + 6;
  const w = ctx.measureText(text).width + 8;
  const [tx, ty] = [x + (side - w) / 2, y + side - h - 3];
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(tx, ty, w, h);
  ctx.strokeStyle = look.ink;
  ctx.strokeRect(tx, ty, w, h);
  ctx.fillStyle = look.ink;
  ctx.textAlign = "center";
  ctx.fillText(text, x + side / 2, ty + h / 2);
}

/** A kept spot's number in its ground's top left corner, boxed on the sheet; a free spot's in its middle. */
function drawNumber(ctx: Ctx, look: Look, [x, y, side]: Box, n: number, kept: boolean) {
  const size = numberPx(side);
  ctx.font = `700 ${size}px ${look.font}`;
  ctx.fillStyle = look.ink;
  if (!kept) {
    ctx.textAlign = "center";
    ctx.fillText(String(n), x + side / 2, y + side / 2);
    return;
  }
  const w = ctx.measureText(String(n)).width + 10;
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(x + 3, y + 3, w, size + 6);
  ctx.strokeStyle = look.ink;
  ctx.strokeRect(x + 3, y + 3, w, size + 6);
  ctx.fillStyle = look.ink;
  ctx.textAlign = "left";
  ctx.fillText(String(n), x + 8, y + 6 + size / 2);
}

/** The castle and its turrets, engraved as the map draws them (CastlePicture and Turret, KvkMapEngraved.tsx),
 * `tile` pixels a tile. */
export function drawCastle(
  ctx: Ctx,
  look: Look,
  at: At,
  castle: { x: number; y: number },
  tile: number,
) {
  const pic = (2 * CASTLE_HALF * tile) / ENGRAVED.castleSpan;
  const tiny = tinyAt(pic);
  const c = at(castle.x, castle.y);
  const { castlePoint: cp, turretFoot, turretPoint: tp } = ENGRAVED;
  const art = tiny ? CASTLE_TINY_ART : CASTLE_ART;
  engrave(ctx, look, art, { x: c.px - pic * cp.x, y: c.py - pic * cp.y, k: pic / 1000 }, tiny);
  const turret = (2 * HALF * tile) / turretFoot;
  for (const t of TURRETS) {
    const p = at(castle.x + t.dx, castle.y + t.dy);
    const k = turret / 1000;
    engrave(ctx, look, tiny ? TURRET_TINY_ART : TURRET_ART, {
      x: p.px - turret * tp.x,
      y: p.py - turret * tp.y,
      k,
    });
  }
}
export type At = (x: number, y: number) => { px: number; py: number };

/** One spot at its footprint `box`: its ground, a kept spot's building and name, and its number. */
export function drawSpot(ctx: Ctx, look: Look, spot: Spot, box: Box, name: string | undefined) {
  const kept = spot.uid !== null;
  drawGround(ctx, look, kept, box);
  if (kept) drawBuilding(ctx, look, box);
  drawNumber(ctx, look, box, spot.n, kept);
  if (kept && name !== undefined) drawName(ctx, look, box, name);
}
