// The map planner's war-table layer (issues 1029 and 1076, D176), drawn over the engraved frame's sheet
// (KvkMapFrame.tsx) and under nothing: the game's 86 cities as A2 engravings of a walled town on their 13 × 13
// ground, which lights up red with the castle's square while a spot is being placed or moved; the plan's spots as pieces, which glide
// to a new tile and are set down when added, the selected one lifted off the table; and the aimed footprint,
// green where the game allows it and red, with a shake and its reason, where it doesn't. Everything here is
// aria-hidden: the spots list and the status line under the plot say the same as text. Motion stops where it
// is reduced (`.plan-*`, app/globals.css).
import { useId } from "react";

import { CITIES, CITY_TILES } from "@/config/kvk-cities";
import { CASTLE_ZONE, PLACE_TILES } from "@/config/kvk-map";
import type { Blocked } from "@/lib/private/map-plan-rules";

import { CITY_ART, CITY_TINY_ART } from "./kvk-map-city-engraving";
import type { Engraving } from "./kvk-map-engraving";
import { HALF, projectIn, PX, toTransform, type Camera, type Size } from "./kvk-map-true-scale";
import { Chosen } from "./KvkMapArt";
import { Layers } from "./KvkMapEngraved";
import type { Ghost, Spot } from "./map-plan-edit";

type View = { size: Size; cam: Camera };

/** The selected piece's corners stand this many pixels beyond its footprint, at every zoom. */
const CHOSEN_PX = 4;
/** A spot's number shows once its footprint is this many pixels across. */
const NUMBER_PX = 16;
/** A city is never drawn smaller than this, in pixels, so the sheet shows where they are at every zoom. */
const CITY_MIN_PX = 5;
/** A city's engraving shows from this many pixels across, and its full cut from this many (the castle's
 * rule: the simple cut while it is small). */
const ART_PX = 16;
const FULL_PX = 110;
/** The engraving's box fits in this many tiles, inside its 13 × 13 ground, so it never covers a spot beside. */
const ART_TILES = 12.4;
/** The castle's square with its turrets, from its point to its outer edge, in tiles (490–510). */
const CASTLE_REACH = Math.max(...CASTLE_ZONE.map((p) => Math.abs(p.x - CASTLE_ZONE[0].x))) + HALF;

const HATCH = (u: number) => `M0 0L${3 * u} ${3 * u}M${3 * u} 0L0 ${3 * u}`;

/** The cities' crosshatch and the blocked spots' hatch, `u` tiles to a pixel so they keep their pixel size. */
function Hatches({ id, u }: { id: string; u: number }) {
  return (
    <defs>
      <pattern id={`${id}-city`} width={3 * u} height={3 * u} patternUnits="userSpaceOnUse">
        <path
          d={HATCH(u)}
          className="stroke-(--map-line)"
          strokeOpacity={0.7}
          strokeWidth={0.6 * u}
        />
      </pattern>
      <pattern
        id={`${id}-bad`}
        width={4 * u}
        height={4 * u}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <path d={`M0 ${2 * u}H${4 * u}`} className="stroke-seal" strokeWidth={1.2 * u} />
      </pattern>
    </defs>
  );
}

/** The city's engraving in one cut, defined once and used by every city: its box fitted in ART_TILES and
 * centred on (0, 0), in tiles. */
function CityArt({ id, art, tiny }: { id: string; art: Engraving; tiny: boolean }) {
  const [l, t, r, b] = art.box;
  const k = ART_TILES / Math.max(r - l, b - t);
  return (
    <g id={id} transform={`scale(${k}) translate(${-(l + r) / 2} ${-(t + b) / 2})`}>
      <Layers art={art} tiny={tiny} />
    </g>
  );
}

/** The no-go wash and its dashed edge over a square `side` tiles wide, while a spot is placed or moved. */
const NoGo = ({ side, u, edge }: { side: number; u: number; edge: boolean }) => (
  <rect
    data-no-go=""
    x={-side / 2}
    y={-side / 2}
    width={side}
    height={side}
    className={`plan-no-go ${edge ? "fill-none stroke-seal" : "fill-seal/15"}`}
    strokeWidth={1.4 * u}
    strokeDasharray={`${3 * u} ${2 * u}`}
  />
);

/** The cities, in tiles under the zoom, in A2's engraving: each a walled town (kvk-map-city-engraving.ts) on its
 * hatched 13 × 13 ground with an inked edge; only the ground while it is small. While `placing`, their ground
 * and the castle's square light up red. */
function Cities({ id, k, placing }: { id: string; k: number; placing: boolean }) {
  const u = 1 / k;
  const px = CITY_TILES * k;
  const side = Math.max(CITY_TILES, CITY_MIN_PX * u);
  const art = px >= ART_PX ? (px >= FULL_PX ? "full" : "tiny") : null;
  const castle = 2 * CASTLE_REACH;
  return (
    <g data-cities="">
      {art && (
        <defs>
          <CityArt
            id={`${id}-town`}
            art={art === "full" ? CITY_ART : CITY_TINY_ART}
            tiny={art === "tiny"}
          />
        </defs>
      )}
      {CITIES.map((c) => (
        <g key={`${c.x},${c.y}`} data-city={c.level} transform={`translate(${c.x} ${-c.y})`}>
          <rect
            x={-side / 2}
            y={-side / 2}
            width={side}
            height={side}
            className="fill-(--map-sheet) stroke-(--map-line)"
            strokeWidth={u}
          />
          <rect x={-side / 2} y={-side / 2} width={side} height={side} fill={`url(#${id}-city)`} />
          {placing && <NoGo side={side} u={u} edge={false} />}
          {art && <use href={`#${id}-town`} />}
          {placing && <NoGo side={side} u={u} edge />}
        </g>
      ))}
      {placing && (
        <g transform={`translate(${CASTLE_ZONE[0].x} ${-CASTLE_ZONE[0].y})`}>
          <NoGo side={castle} u={u} edge={false} />
          <NoGo side={castle} u={u} edge />
        </g>
      )}
    </g>
  );
}

/** One spot as a piece on the table, in tiles under the zoom: kept spots roofed in plum, free ones dashed,
 * blocked ones hatched red. It glides when moved and is set down when added; selected, it is lifted. */
function Piece(props: {
  id: string;
  spot: Spot;
  n: number | undefined;
  k: number;
  selected: boolean;
  why: Blocked | null;
}) {
  const { spot, k, selected, why } = props;
  const u = 1 / k;
  const lift = selected ? 2 * u : 0;
  const box = { x: -HALF - lift, y: -HALF - lift, width: 2 * HALF, height: 2 * HALF };
  return (
    <g
      data-spot={spot.uid === null ? "free" : "kept"}
      data-blocked={why ?? undefined}
      className="plan-piece"
      style={{ transform: `translate(${spot.x}px, ${-spot.y}px)` }}
    >
      <g className="plan-stamp">
        {selected && <rect {...box} x={-HALF + lift} y={-HALF + lift} className="fill-ink/30" />}
        <rect
          {...box}
          className={
            spot.uid === null
              ? "fill-(--map-sheet) stroke-ink"
              : "fill-(--map-roof) stroke-plum dark:stroke-ink"
          }
          strokeWidth={1.5 * u}
          strokeDasharray={spot.uid === null ? `${3 * u} ${1.5 * u}` : undefined}
        />
        {why && (
          <>
            <rect {...box} fill={`url(#${props.id}-bad)`} />
            <rect {...box} className="fill-none stroke-seal" strokeWidth={2.5 * u} />
          </>
        )}
        {PLACE_TILES * k >= NUMBER_PX && (
          <text
            transform={`translate(${-lift} ${-lift}) scale(${u})`}
            textAnchor="middle"
            dominantBaseline="central"
            className={`text-xs font-semibold tabular-nums ${why ? "fill-seal" : "fill-ink"}`}
          >
            {props.n}
          </text>
        )}
        {selected && (
          <g transform={`translate(${-lift} ${-lift}) scale(${PX * u})`}>
            <Chosen cx={0} cy={0} reach={(HALF * k + CHOSEN_PX) / PX} />
          </g>
        )}
      </g>
    </g>
  );
}

/** The aimed footprint, in pixels: green where the game allows it, red where it doesn't (shaking once). With
 * a spot selected, a dashed line runs from it, like a move's path. */
function Aim({ view, ghost, from }: { view: View; ghost: Ghost; from: Spot | null }) {
  const at = projectIn(view.cam, view.size);
  const p = at(ghost.x, ghost.y);
  const side = Math.max(PLACE_TILES * view.cam.s, 10);
  const tone = ghost.why ? "fill-seal/25 stroke-seal" : "fill-sage/30 stroke-sage";
  const o = from && at(from.x, from.y);
  return (
    <svg className="pointer-events-none absolute inset-0 size-full" data-aim={ghost.why ?? "ok"}>
      {o && (
        <line
          x1={o.cx}
          y1={o.cy}
          x2={p.cx}
          y2={p.cy}
          className={ghost.why ? "stroke-seal" : "stroke-sage"}
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
      )}
      <rect
        key={ghost.n}
        x={p.cx - side / 2}
        y={p.cy - side / 2}
        width={side}
        height={side}
        className={`${tone} ${ghost.why ? "plan-refuse" : ""}`}
        strokeWidth={2}
      />
    </svg>
  );
}

/** The aimed footprint's tag over it, in a boxed label: the reason, or how to make the move. */
function AimTag({ view, ghost, text }: { view: View; ghost: Ghost; text: string }) {
  const p = projectIn(view.cam, view.size)(ghost.x, ghost.y);
  const above = Math.max(PLACE_TILES * view.cam.s, 10) / 2 + 4;
  const top = p.cy - above < 24 ? p.cy + above + 20 : p.cy - above;
  return (
    <span
      data-aim-tag=""
      className={`pointer-events-none absolute max-w-[min(14rem,90%)] -translate-x-1/2 -translate-y-full border bg-(--map-sheet) px-1.5 py-0.5 text-xs leading-tight font-semibold whitespace-nowrap ${ghost.why ? "border-seal text-seal" : "border-sage text-ink"}`}
      style={{ left: Math.min(Math.max(p.cx, 64), view.size.w - 64), top }}
    >
      {text}
    </span>
  );
}

export function PlanPieces(props: {
  view: View;
  spots: Spot[];
  keys: number[];
  numbers: number[];
  selected: number | null;
  blocked: (Blocked | null)[];
  /** A spot is being placed or moved: the cities and the castle light up red. */
  placing: boolean;
  /** The aimed footprint (a tap, a nudge, or the mouse over the plot), and its tag's words. */
  ghost: Ghost | null;
  tag: string | null;
}) {
  const { view, spots, selected, ghost } = props;
  const id = `p${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const t = toTransform(view.cam, view.size);
  const from = ghost && selected !== null && !ghost.why ? (spots[selected] ?? null) : null;
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 size-full">
        <Hatches id={id} u={1 / t.k} />
        <g transform={`translate(${t.x} ${t.y}) scale(${t.k})`}>
          <Cities id={id} k={t.k} placing={props.placing} />
          {spots.map((s, i) => (
            <Piece
              key={props.keys[i]}
              id={id}
              spot={s}
              n={props.numbers[i]}
              k={t.k}
              selected={selected === i}
              why={props.blocked[i] ?? null}
            />
          ))}
        </g>
      </svg>
      {ghost && <Aim view={view} ghost={ghost} from={from} />}
      {ghost && props.tag && <AimTag view={view} ghost={ghost} text={props.tag} />}
    </>
  );
}
