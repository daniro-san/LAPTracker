// The chosen member's place tags on the true-scale map (issue 1088): the older place shown and the trail's
// places, each with its time and distance from the mud, boxed like the name tags and placed where they cover
// no mark, name tag or other tag (`placeFollowTags`). On screen only, inside the plot's ph-no-capture.
import { measured, textScale } from "./kvk-map-measure";
import { HIT_PX, type Size } from "./kvk-map-true-scale";
import type { Marker } from "./kvk-map-view";
import type { WantedTag } from "./KvkMapFollow";

export type Rect = { x: number; y: number; w: number; h: number };

/** Round a mark's point, in pixels, the room a trail tag must keep clear: its tap circle and the chosen
 * member's wider ring. */
const CLEAR_PX = HIT_PX + 16;

/** A mark's room as a box, in pixels. */
export const markBox = (m: Marker): Rect => ({
  x: m.cx - CLEAR_PX / 2,
  y: m.cy - CLEAR_PX / 2,
  w: CLEAR_PX,
  h: CLEAR_PX,
});

const meets = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Between a tag and its place, in pixels. */
const TAG_GAP = 9;

/**
 * Where the chosen member's tags go (issue 1088): each, in order, on the first side of its place (right,
 * left, above, below) inside the plot that covers no mark, name tag or tag already placed. Another place of
 * the trail with no such side is left out (the sheet lists every place); the older place shown and the
 * newest place always show, on the side that covers least. `widthOf` is a line's width in pixels.
 */
export function placeFollowTags(
  wanted: WantedTag[],
  blocked: Rect[],
  size: Size,
  widthOf: (line: string) => number,
  lineH = 15,
): (WantedTag & Rect)[] {
  const placed: (WantedTag & Rect)[] = [];
  for (const t of wanted) {
    const w = Math.max(...t.lines.map(widthOf));
    const h = t.lines.length * lineH + 2;
    const spots: Rect[] = [
      { x: t.cx + TAG_GAP, y: t.cy - h / 2, w, h },
      { x: t.cx - TAG_GAP - w, y: t.cy - h / 2, w, h },
      { x: t.cx - w / 2, y: t.cy - TAG_GAP - h, w, h },
      { x: t.cx - w / 2, y: t.cy + TAG_GAP, w, h },
    ].filter((b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= size.w && b.y + b.h <= size.h);
    const covers = (b: Rect) => [...blocked, ...placed].filter((o) => meets(o, b)).length;
    const free = spots.find((b) => covers(b) === 0);
    const least = [...spots].sort((a, b) => covers(a) - covers(b))[0];
    const spot = free ?? (t.kind === "older" ? undefined : least);
    if (spot) placed.push({ ...t, ...spot });
  }
  return placed;
}

const TAG_LOOK: Record<WantedTag["kind"], string> = {
  newest: "font-semibold shadow-[inset_0_0_0_1px_var(--map-line)]",
  older: "border border-dotted border-(--map-line) text-ink/80",
  ghost: "border border-dashed border-ink/70 text-ink/80",
};

/** The chosen member's tags, boxed like the name tags, over the marks: the newest place's with a solid
 * rule, older places' dotted, the older place shown dashed as its ground. */
export function FollowTags({
  wanted,
  blocked,
  size,
}: {
  wanted: WantedTag[];
  blocked: Rect[];
  size: Size;
}) {
  const text = textScale();
  const widthOf = (line: string) => measured(line, text) ?? line.length * 6.6 * text + 8;
  return placeFollowTags(wanted, blocked, size, widthOf, 15 * text).map((t) => (
    <span
      key={t.key}
      data-trail-tag={t.kind}
      className={`pointer-events-none absolute bg-(--map-sheet) px-1 text-xs leading-[1.2] whitespace-nowrap text-ink tabular-nums ${TAG_LOOK[t.kind]}`}
      style={{ left: t.x, top: t.y, width: t.w, height: t.h }}
    >
      {t.lines.map((line) => (
        <bdi key={line} translate="no" className="block">
          {line}
        </bdi>
      ))}
    </span>
  ));
}
