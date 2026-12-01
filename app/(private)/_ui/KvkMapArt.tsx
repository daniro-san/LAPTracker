// The KvK map's drawing, and nothing else: no data, layout, touch or zoom (KvkMapScene.tsx and
// kvk-map-view.ts hold those). Each part is drawn round a point in plot units, at the sizes in
// kvk-map-art-size.ts, with the colours of the theme's tokens, and takes no tap: the scene puts its own
// targets over it. Text is HTML (D68): LABEL is the labels' look, GroupCount a group's number.
import { CastleGlyph, HouseGlyph, ShieldBubble } from "@/lib/brand/components/MapGlyphs";

import { CASTLE, EXTENT, HOUSE, RING, SELECTED } from "./kvk-map-art-size";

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

// The map planner's selection (MapPlanMap.tsx); the true-scale KvK map is drawn in KvkMapEngraved.tsx.

/** A corner at (x, y) with its arms `dx` and `dy` long. */
const cornerOf = (x: number, y: number, dx: number, dy: number) =>
  ["M", x, y + dy, "V", y, "H", x + dx].join(" ");

/** The selected mark on the true-scale plot: four corners round it, square, so it never reads as a shield's
 * or a group's ring. `reach`, in the plot's units, sets them round something of another size than a mark (a
 * planner's piece, just beyond its footprint at every zoom). */
export function Chosen({ cx, cy, reach = SELECTED.reach - 1.2 }: Point & { reach?: number }) {
  const r = reach;
  const arm = Math.min(2.8, r * 0.6);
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
