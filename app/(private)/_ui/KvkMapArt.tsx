// The KvK map's drawing, and nothing else: no data, layout, touch or zoom (KvkMapScene.tsx and
// kvk-map-view.ts hold those). Each part is drawn round a point in plot units, at the sizes in
// kvk-map-art-size.ts, with the colours of the theme's tokens, and takes no tap: the scene puts its own
// targets over it. Text is HTML (D68): LABEL is the labels' look, GroupCount a group's number.
import { CastleGlyph, HouseGlyph, ShieldBubble } from "@/lib/brand/components/MapGlyphs";

import { CASTLE, EXTENT, HOUSE, RING, SELECTED } from "./kvk-map-art-size";
import { CASTLE_HALF, EDGE, HALF, TURRETS } from "./kvk-map-true-scale";

type Point = { cx: number; cy: number };

/** The plot's frame and background. */
export const GROUND = "border border-rule";

const HALO =
  "[text-shadow:0_0_2px_var(--color-paper),0_0_2px_var(--color-paper),0_0_3px_var(--color-paper)]";
/** The look of a member's label and of another alliance's. */
export const LABEL = `text-xs leading-tight ${HALO}`;
export const CLUSTER_LABEL = `${LABEL} text-ink/70`;

/** The castle, a reference point: drawn first, under everything. */
export const Castle = ({ size = CASTLE, ...p }: Point & { size?: number }) => (
  <CastleGlyph {...p} size={size} className="text-ink/60" />
);

/** A member's house on a paper disc, so it stays clear over the castle, with a ring for a shield seen. */
export function House({ shield = false, cx, cy }: Point & { shield?: boolean }) {
  return (
    <>
      <circle cx={cx} cy={cy} r={HOUSE * 0.75} className="fill-paper/85" />
      {shield && <ShieldBubble cx={cx} cy={cy} size={RING} className="text-plum" />}
      <HouseGlyph cx={cx} cy={cy} size={HOUSE} className="text-ink" />
    </>
  );
}

/** Several members too close together to tap apart: a house in a drawn disc, over GroupCount. */
export function Group({ cx, cy }: Point) {
  return (
    <>
      <circle cx={cx} cy={cy} r={RING / 2} className="fill-paper stroke-ink" strokeWidth={0.6} />
      <HouseGlyph cx={cx} cy={cy - 2} size={HOUSE * 0.8} className="text-ink" />
    </>
  );
}

/** A group's number of members, in HTML over its disc. */
export const GroupCount = ({ cx, cy, n }: Point & { n: number }) => (
  <span
    className="pointer-events-none absolute -translate-x-1/2 text-xs leading-none font-semibold whitespace-nowrap tabular-nums"
    style={{ left: `${cx}%`, top: `${cy + 0.6}%` }}
  >
    {n}
  </span>
);

/** The kills band's mark at a house's corner: plum and larger for more, hollow for none. */
export function KillsMark({
  band,
  cx,
  cy,
}: Point & { band: "more" | "fewer" | "none" | "unknown" }) {
  const p = { cx: cx + HOUSE / 2, cy: cy - HOUSE / 2 };
  if (band === "none")
    return <circle {...p} r={1.3} className="fill-paper stroke-ink" strokeWidth={0.5} />;
  if (band === "fewer") return <circle {...p} r={1.2} className="fill-ink/60" />;
  if (band === "more") return <circle {...p} r={1.8} className="fill-plum" />;
  return null;
}

/** The selected member or group: two rings in the selection colour. The second ring tells it from a shield
 * or a group without the colour. */
export const Selected = (p: Point) =>
  SELECTED.rings.map((r) => (
    <circle key={r} {...p} r={r} className="fill-none stroke-plum" strokeWidth={0.7} />
  ));

/** Another alliance, at the centre of its members' last known places. */
export const Cluster = (p: Point) => (
  <circle {...p} r={EXTENT.cluster.body} className="fill-ink/15 stroke-ink/40" strokeWidth={0.4} />
);

// The true-scale drawing (issue 928, map A2): what has a size on the game's grid is drawn in tiles, at (x, −y)
// since Y grows upward on the grid, inside a group that scales it, so it grows with the zoom. Lines keep one
// pixel. The marks above keep their pixel size.
const LINE_1PX = { vectorEffect: "non-scaling-stroke", strokeWidth: 1 } as const;

/** The game's grid, 1–1000 on both axes: beyond it, the plot's grey is not the map. */
export const GridGround = () => (
  <rect
    data-grid=""
    x={EDGE.lo}
    y={-EDGE.hi}
    width={EDGE.hi - EDGE.lo}
    height={EDGE.hi - EDGE.lo}
    className="fill-paper stroke-ink/60"
    vectorEffect="non-scaling-stroke"
  />
);

/** The castle with its four turrets at their footprint: 21 × 21 tiles round its point. */
export function CastleGround({ x, y }: { x: number; y: number }) {
  const inner = 2 * (CASTLE_HALF - 2 * HALF);
  return (
    <g data-castle="">
      <rect
        x={x - CASTLE_HALF}
        y={-y - CASTLE_HALF}
        width={2 * CASTLE_HALF}
        height={2 * CASTLE_HALF}
        className="fill-ink/10 stroke-ink/60"
        {...LINE_1PX}
      />
      {TURRETS.map((t) => (
        <rect
          key={`${t.dx},${t.dy}`}
          x={x + t.dx - HALF}
          y={-(y + t.dy) - HALF}
          width={2 * HALF}
          height={2 * HALF}
          className="fill-ink/45"
        />
      ))}
      <CastleGlyph cx={x} cy={-y} size={inner} className="text-ink/60" />
    </g>
  );
}

/** A member's place: its 3 × 3 tile footprint, centred on its coordinate. */
export const Footprint = ({ x, y }: { x: number; y: number }) => (
  <rect
    x={x - HALF}
    y={-y - HALF}
    width={2 * HALF}
    height={2 * HALF}
    className="fill-ink/20 stroke-ink/60"
    {...LINE_1PX}
  />
);

/** A corner at (x, y) with its arms `dx` and `dy` long. */
const cornerOf = (x: number, y: number, dx: number, dy: number) =>
  ["M", x, y + dy, "V", y, "H", x + dx].join(" ");

/** The castle's arrow, pointing right round (0, 0). */
const ARROW = ["M3 0", "L-2.4 -2.6", "L-1.2 0", "L-2.4 2.6Z"].join("");

/** The selected mark on the true-scale plot: four corners round it, square, so it never reads as a shield's
 * or a group's ring. */
export function Chosen({ cx, cy }: Point) {
  const [r, arm] = [SELECTED.reach - 1.2, 2.8];
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx = 0, sy = 0]) => (
    <path
      key={`${sx},${sy}`}
      d={cornerOf(cx + sx * r, cy + sy * r, -sx * arm, -sy * arm)}
      className="fill-none stroke-plum"
      strokeWidth={1}
      strokeLinecap="square"
    />
  ));
}

/** The castle's arrow at the plot's edge, pointing to it (`angle` in degrees from pointing right). */
export const CastleArrow = ({ cx, cy, angle }: Point & { angle: number }) => (
  <path
    transform={`translate(${cx} ${cy}) rotate(${angle})`}
    d={ARROW}
    className="fill-ink stroke-paper"
    strokeWidth={0.4}
    strokeLinejoin="round"
  />
);

/** The castle's edge mark, pointing up from (0, 0). */
const TICK = ["M-2 0", "L2 0", "L0 -3Z"].join("");

/** A castle's X or Y mark on the plot's edge: a small triangle with its base on the edge, pointing into the
 * plot (`angle` 0 points up, from the bottom edge; 90 points right, from the left edge). */
export const CastleTick = ({ cx, cy, angle }: Point & { angle: number }) => (
  <path
    transform={`translate(${cx} ${cy}) rotate(${angle})`}
    d={TICK}
    className="fill-ink stroke-paper"
    strokeWidth={0.4}
    strokeLinejoin="round"
  />
);
