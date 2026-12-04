// The map plan's PNG locator (owner's feedback, 2026-12-03): on the first part, a small engraved map of where
// every part lies, with the castle's 21 × 21 square, so a reader sees how the parts fit. Far spots are not on it:
// the list beside it gives their X, Y, and they would shrink the parts to dots.
import { CASTLE_HALF } from "./kvk-map-true-scale";
import type { Spot } from "./map-plan-edit";
import { drawCastleIcon, drawFrame, type Ctx, type Look } from "./map-plan-png-art";
import type { Sheet } from "./map-plan-sheets";

/** The locator's side, in pixels. */
export const LOCATOR = 320;

/** Where every part lies, with the castle, in a LOCATOR-pixel square from (x, y). */
export function drawLocator(
  ctx: Ctx,
  look: Look,
  plan: { castle: { x: number; y: number }; spots: Spot[] },
  sheets: Sheet[],
  x: number,
  y: number,
) {
  const c = plan.castle;
  const boxes = [
    ...sheets.map((s) => s.frame),
    { x1: c.x - CASTLE_HALF, x2: c.x + CASTLE_HALF, y1: c.y - CASTLE_HALF, y2: c.y + CASTLE_HALF },
  ];
  const [x1, x2] = [Math.min(...boxes.map((b) => b.x1)), Math.max(...boxes.map((b) => b.x2))];
  const [y1, y2] = [Math.min(...boxes.map((b) => b.y1)), Math.max(...boxes.map((b) => b.y2))];
  const k = (LOCATOR - 40) / Math.max(x2 - x1, y2 - y1);
  const [ox, oy] = [x + (LOCATOR - (x2 - x1) * k) / 2, y + (LOCATOR - (y2 - y1) * k) / 2];
  const at = (px: number, py: number) => [ox + (px - x1) * k, oy + (y2 - py) * k] as const;
  ctx.fillStyle = look.map["--map-sheet"] ?? look.paper;
  ctx.fillRect(x, y, LOCATOR, LOCATOR);
  drawFrame(ctx, look, x, y, LOCATOR, LOCATOR);
  const [cx, cy] = at(c.x, c.y);
  const cs = Math.max(8, 2 * CASTLE_HALF * k);
  drawCastleIcon(ctx, look, cx, cy, Math.max(40, cs));
  ctx.strokeStyle = look.ink;
  ctx.textAlign = "center";
  ctx.font = `700 30px ${look.font}`;
  // Each part as a tinted plot, as on the map, with its number.
  sheets.forEach((s, n) => {
    const [ax, ay] = at(s.frame.x1, s.frame.y2);
    const [bx, by] = at(s.frame.x2, s.frame.y1);
    ctx.fillStyle = look.ground;
    ctx.fillRect(ax, ay, bx - ax, by - ay);
    ctx.lineWidth = 2;
    ctx.strokeRect(ax, ay, bx - ax, by - ay);
    ctx.fillStyle = look.ink;
    ctx.fillText(String(n + 1), (ax + bx) / 2, (ay + by) / 2);
  });
  ctx.lineWidth = 1;
}
