// The engraved true-scale map's drawings (issue 928, map A2, the approved prototype of 2026-11-29), and
// nothing else: no data, layout, touch or zoom. Each mark is drawn round (0, 0) in the square plot's units
// (ENGRAVED in kvk-map-art-size.ts), and the caller scales it to pixels; the castle, a turret, a base's ground
// and the mud are drawn where the caller says, at the size it gives, so they can grow with the zoom. Colours
// are the map's tokens (`.engraved`, app/globals.css), from the theme's paper, ink and plum; a drawing's lines
// are `e-ink` in light and `e-scratch` in dark. No part takes a tap: the scene puts its own targets over them.
import type { ReactNode } from "react";

import { ENGRAVED } from "./kvk-map-art-size";
import { ABBEY_ART, CASTLE_ART, CASTLE_TINY_ART, type Engraving } from "./kvk-map-engraving";
import type { Mark } from "./kvk-map-view";

export const SHEET = "fill-(--map-sheet)";

/** Path data, kept here so JSX carries names, not strings. The arrow at the edge for members Fit leaves out
 * (KvkMapMarks.tsx and the legend), and the legend's grid key. */
export const EDGE_ARROW = "M4-7L17 0L4 7Z";
export const GRID_KEY = "M8 .5V11.5M.5 6H15.5";
const DIAMOND = "M0-2.4L2.4 0L0 2.4L-2.4 0Z";
const POINT = "M5-9.2L21 0L5 9.2Z";
const POINT_ON = "M5-9.2L21 0H5Z";
const POINT_OFF = "M5 9.2L21 0H5Z";
const DIAL_TICKS = "M0-11V-9M0 11V9M-11 0H-9M11 0H9";
const LINE = "fill-(--map-line)";

/** The layers of an engraving, in its own 1000 × 1000 picture. `halo` lays its paper wider first, so it
 * stays clear over whatever is under it. */
function Layers({
  art,
  halo = false,
  tiny = false,
}: {
  art: Engraving;
  halo?: boolean;
  tiny?: boolean;
}) {
  return (
    <>
      {halo && (
        <path
          d={art.back}
          className={`${SHEET} stroke-(--map-sheet)`}
          strokeWidth={110}
          strokeLinejoin="round"
        />
      )}
      <path d={art.back} className={SHEET} fillRule="evenodd" />
      <path d={art.roof} className="fill-(--map-roof)" fillRule="evenodd" />
      <path d={art.shade} className="fill-(--map-shade)" fillRule="evenodd" />
      <path d={art.ink} className={`e-ink ${tiny ? "fill-ink" : LINE}`} fillRule="evenodd" />
      <path
        d={art.scratch}
        className={`e-scratch ${tiny ? "fill-ink" : LINE}`}
        fillRule="evenodd"
      />
    </>
  );
}

const [L, T, R, B] = ABBEY_ART.box;
const HOUSE_K = ENGRAVED.house / (B - T);

/** A member's building, standing ENGRAVED.foot above its point, so its kills plate fits under it. */
export const Building = () => (
  <g
    data-glyph="house"
    transform={`translate(${-((L + R) / 2) * HOUSE_K} ${ENGRAVED.foot - B * HOUSE_K}) scale(${HOUSE_K})`}
  >
    <Layers art={ABBEY_ART} halo />
  </g>
);

/** The kills plate under a building: bars say the band (two for more, one for fewer), an empty plate none,
 * long dashes not known. Never cut off: the caller leaves it out where it would be. */
export function Plate({ band }: { band: Mark }) {
  const bar = (x: number) => <rect key={x} x={x} y={4.05} width={1.15} height={1.7} />;
  return (
    <g data-plate={band}>
      <rect
        x={-2.9}
        y={3.45}
        width={5.8}
        height={2.9}
        rx={0.3}
        className={
          band === "more" ? "fill-plum stroke-(--map-sheet)" : "fill-(--map-sheet) stroke-ink"
        }
        strokeWidth={band === "more" ? 0.35 : 0.42}
        strokeDasharray={band === "unknown" ? "1.5 0.95" : undefined}
        strokeDashoffset={band === "unknown" ? 0.4 : undefined}
      />
      {band === "more" && <g className="fill-paper">{[bar(-1.6), bar(0.45)]}</g>}
      {band === "fewer" && <g className="fill-ink">{bar(-0.57)}</g>}
    </g>
  );
}

/** The rings' places: three plain rings lying over one another, the same for every count. */
const RINGS = [
  [0.95, -0.55],
  [-0.75, 0.65],
  [0, 0],
] as const;

/** Members near each other at this zoom: three rings; the number is HTML over them. */
export const Rings = () => (
  <g data-glyph="group">
    {RINGS.map(([x, y]) => (
      <circle key={`h${x}`} cx={x} cy={y} r={ENGRAVED.ring + 0.35} className={SHEET} />
    ))}
    {RINGS.map(([x, y]) => (
      <circle
        key={`r${x}`}
        cx={x}
        cy={y}
        r={ENGRAVED.ring}
        className={`${SHEET} stroke-ink`}
        strokeWidth={0.48}
      />
    ))}
  </g>
);

const JAR = "M-5 5.2V-3.1C-5-6.2 -3-7.2 0-7.2S5-6.2 5-3.1V5.2Z";

/** A shield seen: a bell jar over the building. Its outline is never a circle, so it is never the selection. */
export const Jar = () => (
  <g data-glyph="shield">
    <path d={JAR} className={`${SHEET} stroke-(--map-sheet)`} strokeWidth={1.5} />
    <path
      d={JAR}
      className="fill-[color-mix(in_srgb,var(--plum)_9%,var(--map-sheet))] stroke-plum"
      strokeWidth={0.5}
    />
    <path d="M-5.3 5.2H5.3" className="stroke-plum" strokeWidth={0.95} strokeLinecap="round" />
    <circle cy={-7.15} r={0.45} className="fill-plum" />
  </g>
);

/** The selection: one thick ring round a filled disc, under the mark. */
export const ChosenRing = () => {
  const { ring, width, reach } = ENGRAVED.selected;
  return (
    <g data-selected="">
      <circle r={reach + 0.35} className={SHEET} />
      <circle r={ring} className="fill-[color-mix(in_srgb,var(--plum)_24%,var(--map-sheet))]" />
      <circle r={ring} className="fill-none stroke-plum" strokeWidth={width} />
    </g>
  );
};

/** Another alliance, at the centre of its members' places: a flat dotted mark, never a building. */
export const Other = () => (
  <g data-cluster="">
    <path
      d={DIAMOND}
      className={`${SHEET} stroke-ink`}
      strokeWidth={0.42}
      strokeDasharray="1 0.65"
    />
    <circle r={0.5} className="fill-ink" />
  </g>
);

const KEEP =
  "M-5 5.2V-3.4H-2.9V-1.7H-1.1V-4.9H1.1V-1.7H2.9V-3.4H5V5.2H1.5V2.6A1.5 1.5 0 0 0-1.5 2.6V5.2Z";

/** The castle's dial, 44 px round (0, 0) in pixels: a still face with a keep, and one point on its rim
 * turned `angle` degrees clockwise from the right. */
export const Dial = ({ angle }: { angle: number }) => (
  <g data-castle-arrow="">
    <circle r={11.6} className={SHEET} />
    <g transform={`rotate(${angle})`}>
      <path d={POINT} className={`${SHEET} stroke-(--map-sheet)`} strokeWidth={3} />
      <path d={POINT_ON} className="fill-ink" />
      <path d={POINT_OFF} className={SHEET} />
      <path d={POINT} className="fill-none stroke-ink" strokeWidth={1.1} />
    </g>
    <circle r={11} className={`${SHEET} stroke-ink`} strokeWidth={1.5} />
    <circle r={9} className="fill-none stroke-ink" strokeWidth={0.8} />
    <path d={DIAL_TICKS} className="fill-none stroke-ink" strokeWidth={0.8} />
    <path d={KEEP} transform="translate(0 -.15) scale(1.02)" className="fill-ink" />
  </g>
);

/** The castle's picture at `side` (its picture's width, in the caller's units) round its point: the simple
 * cut while it is small, the full one up close. `px` is that side in pixels. */
export function CastlePicture({
  cx,
  cy,
  side,
  px,
}: {
  cx: number;
  cy: number;
  side: number;
  px: number;
}) {
  const { x, y } = ENGRAVED.castlePoint;
  const tiny = px < 75;
  return (
    <g
      data-castle=""
      transform={`translate(${cx - side * x} ${cy - side * y}) scale(${side / 1000})`}
    >
      <Layers art={tiny ? CASTLE_TINY_ART : CASTLE_ART} tiny={tiny} />
    </g>
  );
}

/** A turret's parts, in its own units: a round tower (its body 5.2 wide, as its 3 × 3 tiles), a crenellated
 * ring and a conical roof, seen from the castle's angle. */
const TURRET = {
  body: "M-2.6-.8V4.4A2.6.8 0 0 0 2.6 4.4V-.8Z",
  shade: "M.9-.8V5.1A2.6.8 0 0 0 2.6 4.4V-.8Z",
  ring: "M-3-2.2V-.8A3 .9 0 0 0 3-.8V-2.2Z",
  roof: "M-3.1-2.2L0-7.2L3.1-2.2A3.1.9 0 0 1-3.1-2.2Z",
  notches: "M-2.4-2.2h.6v.6h-.6ZM-.9-2.2h.6v.6h-.6ZM.3-2.2h.6v.6h-.6ZM1.8-2.2h.6v.6h-.6Z",
  door: "M-.7 5V3.6A.7.7 0 0 1 .7 3.6V5Z",
} as const;
/** The turret's body is centred on its point; its roof rises above. */
const TURRET_LIFT = "translate(0 -1.8)";
/** Its engraved hatching: curved lines round the body every 0.55, and round the roof, narrowing to its top. */
const TURRET_HATCH = [
  ...[0.1, 0.65, 1.2, 1.75, 2.3, 2.85, 3.4, 3.95].map((y) => `M-2.6 ${y}A2.6.8 0 0 0 2.6 ${y}`),
  ...[-6.2, -5.4, -4.6, -3.8, -3].map((y) => {
    const h = (3.1 * (y + 7.2)) / 5;
    return `M${-h} ${y}A${h} ${(h * 0.29).toFixed(2)} 0 0 0 ${h} ${y}`;
  }),
].join("");

/**
 * A turret in the castle's manner (review of 2026-11-30, item 5): a round tower with a crenellated ring and a
 * conical roof like the castle's own towers, hatched, its lines scaling with it as the castle's do, its body
 * `side` wide round (cx, cy). Drawn over the castle's picture.
 */
export function Turret({ cx, cy, side }: { cx: number; cy: number; side: number }) {
  const ink = "fill-none stroke-(--map-line)";
  return (
    <g data-turret="" transform={`translate(${cx} ${cy}) scale(${side / 5.4}) ${TURRET_LIFT}`}>
      <path d={TURRET.body} className={SHEET} />
      <path d={TURRET.shade} className="fill-(--map-shade)" />
      <path d={TURRET.ring} className={SHEET} />
      <path d={TURRET.roof} className="fill-(--map-roof)" />
      <path d={TURRET_HATCH} className={ink} strokeWidth={0.06} />
      <path d={TURRET.notches} className="fill-(--map-line)" />
      <path d={TURRET.door} className="fill-(--map-line)" />
      <path d={TURRET.body} className={ink} strokeWidth={0.1} strokeLinejoin="round" />
      <path d={TURRET.ring} className={ink} strokeWidth={0.1} strokeLinejoin="round" />
      <path d={TURRET.roof} className={ink} strokeWidth={0.1} strokeLinejoin="round" />
    </g>
  );
}

/** A base's ground: its 3 × 3 tiles, a light warm tile with a fine border, so bases side by side touch. */
export const Ground = ({ x, y, side }: { x: number; y: number; side: number }) => (
  <rect
    data-ground=""
    x={x - side / 2}
    y={y - side / 2}
    width={side}
    height={side}
    className="fill-[color-mix(in_srgb,var(--map-desk)_45%,var(--map-sheet))] stroke-(--map-line)"
    strokeWidth={0.8}
    vectorEffect="non-scaling-stroke"
  />
);

/** The patterns a plot draws with, under `id`: the desk's hatching beyond the grid and the mud's stipple,
 * `unit` caller's units to a pixel so both keep their pixel size. */
export const Patterns = ({ id, unit = 1 }: { id: string; unit?: number }) => (
  <defs>
    <pattern
      id={`${id}-desk`}
      width={5 * unit}
      height={5 * unit}
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(-38)"
    >
      <path
        d={`M0 ${2.5 * unit}H${5 * unit}`}
        className="stroke-ink"
        strokeOpacity={0.26}
        strokeWidth={0.8 * unit}
      />
    </pattern>
    <pattern id={`${id}-mud`} width={6 * unit} height={6 * unit} patternUnits="userSpaceOnUse">
      <circle
        cx={1.5 * unit}
        cy={1.5 * unit}
        r={0.7 * unit}
        className="fill-plum [fill-opacity:0.32] dark:[fill-opacity:0.2]"
      />
      <circle
        cx={4.5 * unit}
        cy={4.5 * unit}
        r={0.7 * unit}
        className="fill-plum [fill-opacity:0.32] dark:[fill-opacity:0.2]"
      />
    </pattern>
  </defs>
);

/** The mud (MUD, config/kvk-map.ts), its box in the caller's units: a faint stipple with a dashed edge,
 * behind every mark. `unit` is a pixel in those units. */
export const MudBand = ({ id, box, unit = 1 }: { id: string; box: Box; unit?: number }) => (
  <g data-mud="">
    <rect {...box} className="fill-plum" fillOpacity={0.06} />
    <rect {...box} fill={`url(#${id}-mud)`} />
    <rect
      {...box}
      className="fill-none stroke-plum"
      strokeOpacity={1}
      strokeWidth={1 * unit}
      strokeDasharray={`${4 * unit} ${3 * unit}`}
    />
  </g>
);

type Box = { x: number; y: number; width: number; height: number };

/** A swatch for the legend: a drawing in a 44 px box, as the prototype's key. */
export const Swatch = ({ box, children }: { box: string; children: ReactNode }) => (
  <svg viewBox={box} aria-hidden="true" className="engraved size-11 shrink-0">
    {children}
  </svg>
);
