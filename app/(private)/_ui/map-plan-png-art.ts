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
    // The seal is read from its brand token: the theme names it only where a class uses it.
    seal: colour("var(--seal)"),
    rule: token("rule"),
    font: getComputedStyle(document.body).fontFamily,
    map: Object.fromEntries(TOKENS.map((t) => [t, colour(`var(${t})`)])),
    /** A kept spot's ground, as the map's footprint. */
    ground: colour("color-mix(in srgb, var(--map-desk) 45%, var(--map-sheet))"),
    /** The dark theme’s kept ground: lighter than its sheet, so kept and free spots part. */
    groundDark: colour("color-mix(in srgb, var(--color-ink) 16%, var(--map-sheet))"),
    dark: false,
  };
  probe.className = "e-ink";
  look.dark = getComputedStyle(probe).display === "none";
  if (look.dark) look.ground = look.groundDark;
  sheet.remove();
  return look;
}
export type Look = ReturnType<typeof lookOf>;
export type Ctx = CanvasRenderingContext2D;

/** Paints an engraving's layers with the map's recipe, its picture's units `k` pixels each from (x, y). */
export function engrave(
  ctx: Ctx,
  look: Look,
  art: Engraving,
  at: Transform,
  tiny = false,
  back?: string,
) {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(at.k, at.k);
  for (const l of layersOf(tiny)) {
    if (l.theme === (look.dark ? "light" : "dark")) continue;
    ctx.fillStyle = (l.key === "back" ? back : undefined) ?? look.map[l.token] ?? look.ink;
    ctx.fill(new Path2D(art[l.key]), "evenodd");
  }
  ctx.restore();
}
export type Transform = { x: number; y: number; k: number };

/** `text` cut with "…" to fit `width` pixels. */
export function cut(ctx: Ctx, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text;
  let n = text.length;
  while (n > 1 && ctx.measureText(`${text.slice(0, n)}…`).width > width) n--;
  return `${text.slice(0, n)}…`;
}

export type Box = readonly [number, number, number];

/** A spot's number, at least: about 10 points on a phone's screen when the picture fills its width. */
export const numberPx = (side: number) =>
  Math.round(Math.max(NUMBER_MIN_PX, Math.min(38, side * 0.26)));
/** A name tag's letters on a ground `side` pixels wide. */
const namePx = (side: number) => Math.round(Math.max(20, Math.min(26, side / 5.5)));

/**
 * Where a kept spot's pieces sit on its ground, `side` pixels wide, for a number `numberW` pixels wide: the
 * number in its double ring in the top left corner, the name tag along the foot, and the building, as large as
 * fits, in the room left beside or under the ring, so a long number never runs into it.
 */
export function spotLayout(side: number, numberW: number) {
  const size = numberPx(side);
  const r = Math.max(size * 0.78, numberW / 2 + 9);
  const ring = { cx: 6 + r, cy: 6 + r, r };
  const foot = side - (namePx(side) + 8) - 6;
  const beside = { x: 2 * r + 10, y: 6, w: side - 2 * r - 14, h: foot - 6 };
  const under = { x: 6, y: 2 * r + 10, w: side - 12, h: foot - 2 * r - 10 };
  const room = [beside, under].reduce((a, b) => (Math.min(b.w, b.h) > Math.min(a.w, a.h) ? b : a));
  const b = Math.max(0, Math.min(room.w, room.h, side * 0.5));
  const building = { x: room.x + (room.w - b) / 2, y: room.y + (room.h - b), w: b, h: b };
  return { size, ring, building };
}

/** A spot's ground: a kept spot a tinted plot with a hairline edge, a free one dashed. */
export function drawGround(ctx: Ctx, look: Look, kept: boolean, [x, y, side]: Box) {
  ctx.fillStyle = kept ? look.ground : (look.map["--map-sheet"] ?? look.paper);
  ctx.fillRect(x, y, side, side);
  ctx.strokeStyle = kept && !look.dark ? look.plum : look.ink;
  ctx.lineWidth = kept ? 1 : 2;
  ctx.setLineDash(kept ? [] : [7, 4]);
  ctx.strokeRect(x + 0.5, y + 0.5, side - 1, side - 1);
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
}

/** The map's engraved building standing in its `box`, as high as the box is wide. */
function drawBuilding(ctx: Ctx, look: Look, box: { x: number; y: number; w: number }) {
  const u = box.w / ENGRAVED.house;
  const { house, foot } = ENGRAVED;
  const point = box.y + (house - foot) * u;
  // In the dark theme its body takes the plot's colour, so the building reads as light engraved lines, as A2.
  const at = {
    x: box.x + box.w / 2 + BUILDING.x * u,
    y: point + BUILDING.y * u,
    k: BUILDING.k * u,
  };
  engrave(ctx, look, ABBEY_ART, at, false, look.dark ? look.ground : undefined);
}

/** A name at the foot of its ground in a boxed tag, cut to the ground's width (the map's up-close rule). */
function drawName(ctx: Ctx, look: Look, [x, y, side]: Box, name: string) {
  const size = namePx(side);
  ctx.font = `600 ${size}px ${look.font}`;
  const text = cut(ctx, name, side - 14);
  const h = size + 8;
  const w = ctx.measureText(text).width + 10;
  const [tx, ty] = [x + (side - w) / 2, y + side - h - 6];
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(tx, ty, w, h);
  ctx.strokeStyle = look.ink;
  ctx.strokeRect(tx, ty, w, h);
  ctx.fillStyle = look.ink;
  ctx.textAlign = "center";
  ctx.fillText(text, x + side / 2, ty + h / 2);
}

/** A double inked ring round `r`, on the sheet, as the map's own seals. */
export function drawRing(ctx: Ctx, look: Look, cx: number, cy: number, r: number) {
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.strokeStyle = look.ink;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 2 * Math.PI);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 4, 0, 2 * Math.PI);
  ctx.lineWidth = 1;
  ctx.stroke();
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

/** One spot at its footprint `box`: its ground; a kept spot's number in its ring, building and name; a free
 * spot's number in its middle. */
export function drawSpot(ctx: Ctx, look: Look, spot: Spot, box: Box, name: string | undefined) {
  const [x, y, side] = box;
  const kept = spot.uid !== null;
  drawGround(ctx, look, kept, box);
  const text = String(spot.n);
  ctx.font = `700 ${numberPx(side)}px ${look.font}`;
  const { size, ring, building } = spotLayout(side, ctx.measureText(text).width);
  ctx.font = `700 ${size}px ${look.font}`;
  ctx.textAlign = "center";
  if (!kept) {
    ctx.fillStyle = look.ink;
    ctx.fillText(text, x + side / 2, y + side / 2);
    return;
  }
  drawBuilding(ctx, look, { x: x + building.x, y: y + building.y, w: building.w });
  drawRing(ctx, look, x + ring.cx, y + ring.cy, ring.r);
  ctx.font = `700 ${size}px ${look.font}`;
  ctx.fillStyle = look.ink;
  ctx.textAlign = "center";
  ctx.fillText(text, x + ring.cx, y + ring.cy);
  if (name !== undefined) drawName(ctx, look, box, name);
}

/** The castle's engraved symbol, `side` pixels wide, round (cx, cy): the head's and the locator's mark. */
export function drawCastleIcon(ctx: Ctx, look: Look, cx: number, cy: number, side: number) {
  const { castlePoint: cp } = ENGRAVED;
  engrave(
    ctx,
    look,
    CASTLE_TINY_ART,
    { x: cx - side * cp.x, y: cy - side * cp.y, k: side / 1000 },
    true,
  );
}

/** A line from (x1, y1) to (x2, y2), `width` pixels wide. */
export function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, width = 1) {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.lineWidth = 1;
}

/** A double-ruled frame round (x, y, w, h). */
export function drawFrame(ctx: Ctx, look: Look, x: number, y: number, w: number, h: number) {
  ctx.strokeStyle = look.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
}
