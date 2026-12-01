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

/** Round each tagged place, in pixels, the room its own drawing takes (a building stands above its point;
 * the chosen member's ring reaches about CLEAR_PX / 2 round it): no tag covers it. */
const OWN = { left: 31, right: 31, up: 34, down: 31 };

/** Where a box `w` × `h` may stand round a place: its four sides, then left and right one ring's width
 * further out, never further, so a tag always reads as its own place's. */
const spotsOf = (t: WantedTag, w: number, h: number): Rect[] => {
  const side = (k: number) => [
    { x: t.cx + OWN.right * k, y: t.cy - h / 2, w, h },
    { x: t.cx - OWN.left * k - w, y: t.cy - h / 2, w, h },
  ];
  return [
    ...side(1),
    { x: t.cx - w / 2, y: t.cy - OWN.up - h, w, h },
    { x: t.cx - w / 2, y: t.cy + OWN.down + 4, w, h },
    ...side(2),
  ];
};

/**
 * Where the chosen member's tags go (issue 1088): each, in order, on the first side of its place (right,
 * left, above, below), then right or left one ring's width further out, inside the plot, that covers no mark, name tag,
 * tagged place's drawing or tag already placed. A place of the trail with no such spot is left out (the
 * sheet lists every place), and so is the newest place's or the older place's, whose time and distance from
 * the mud stay in the readout and the older place's line: a tag is never drawn over a mark. `widthOf` is a
 * line's width in pixels.
 */
export function placeFollowTags(
  wanted: WantedTag[],
  blocked: Rect[],
  size: Size,
  widthOf: (line: string) => number,
  lineH = 15,
): (WantedTag & Rect)[] {
  const own = wanted.map((t) => ({
    x: t.cx - OWN.left,
    y: t.cy - OWN.up,
    w: OWN.left + OWN.right,
    h: OWN.up + OWN.down,
  }));
  const placed: (WantedTag & Rect)[] = [];
  for (const t of wanted) {
    const w = Math.max(...t.lines.map(widthOf));
    const h = t.lines.length * lineH + 2;
    const inside = (b: Rect) => b.x >= 0 && b.y >= 0 && b.x + b.w <= size.w && b.y + b.h <= size.h;
    const free = (b: Rect) => [...blocked, ...own, ...placed].every((o) => !meets(o, b));
    const spot = spotsOf(t, w, h).find((b) => inside(b) && free(b));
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
