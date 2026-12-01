// The map planner's war-table layer (issues 1029 and 1076, D176), drawn over the engraved frame's sheet
// (KvkMapFrame.tsx) and under nothing: the game's 86 cities as engraved 13 × 13 squares, which light up in
// red with the castle's square while a spot is being placed or moved; the plan's spots as pieces, which glide
// to a new tile and are set down when added, the selected one lifted off the table; and the aimed footprint,
// green where the game allows it and red, with a shake and its reason, where it doesn't. Everything here is
// aria-hidden: the spots list and the status line under the plot say the same as text. Motion stops where it
// is reduced (`.plan-*`, app/globals.css).
import { useId } from "react";

import { CITIES, CITY_TILES } from "@/config/kvk-cities";
import { CASTLE_ZONE, PLACE_TILES } from "@/config/kvk-map";
import type { Blocked } from "@/lib/private/map-plan-rules";

import { HALF, projectIn, PX, toTransform, type Camera, type Size } from "./kvk-map-true-scale";
import { Chosen } from "./KvkMapArt";
import type { Ghost, Spot } from "./map-plan-edit";

type View = { size: Size; cam: Camera };

/** A spot's number shows once its footprint is this many pixels across. */
const NUMBER_PX = 16;
/** A city is never drawn smaller than this, in pixels, so the sheet shows where they are at every zoom. */
const CITY_MIN_PX = 5;
/** A city's keep shows from this many pixels across, its level's pips from this many. */
const KEEP_PX = 18;
const PIPS_PX = 34;
/** The castle's square with its turrets, from its point to its outer edge, in tiles (490–510). */
const CASTLE_REACH = Math.max(...CASTLE_ZONE.map((p) => Math.abs(p.x - CASTLE_ZONE[0].x))) + HALF;

/** A city's keep, 10 px wide round (0, 0): a crenellated wall with a gate. Path data kept out of JSX. */
const KEEP = "M-5 5V-4.5H-3V-2.6H-1V-4.5H1V-2.6H3V-4.5H5V5Z";
const GATE = "M-1.3 5V2.2A1.3 1.3 0 0 1 1.3 2.2V5";
const HATCH = (u: number) => `M0 0L${4 * u} ${4 * u}M${4 * u} 0L0 ${4 * u}`;

/** The cities' crosshatch and the blocked spots' hatch, `u` tiles to a pixel so they keep their pixel size. */
function Hatches({ id, u }: { id: string; u: number }) {
  return (
    <defs>
      <pattern id={`${id}-city`} width={4 * u} height={4 * u} patternUnits="userSpaceOnUse">
        <path
          d={HATCH(u)}
          className="stroke-(--map-line)"
          strokeOpacity={0.45}
          strokeWidth={0.5 * u}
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

/** The cities, in tiles under the zoom: hatched 13 × 13 squares with a double wall, a keep and level pips once
 * they are big enough; red while `placing`, as the castle's square. */
function Cities({ id, k, placing }: { id: string; k: number; placing: boolean }) {
  const u = 1 / k;
  const side = Math.max(CITY_TILES, CITY_MIN_PX * u);
  const wall = CITY_TILES * k >= KEEP_PX;
  // The keep grows with the city, from 10 px to a third of its side.
  const keep = Math.max(1, (CITY_TILES * k) / 30);
  return (
    <g data-cities="">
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
          {wall && (
            <rect
              x={-side / 2 + 1}
              y={-side / 2 + 1}
              width={side - 2}
              height={side - 2}
              className="fill-none stroke-(--map-line)"
              strokeWidth={0.6 * u}
            />
          )}
          {wall && (
            <g transform={`scale(${u * keep})`}>
              <path d={KEEP} className="fill-(--map-sheet) stroke-(--map-line)" strokeWidth={0.9} />
              <path d={GATE} className="fill-(--map-line)" />
              {CITY_TILES * k >= PIPS_PX &&
                Array.from({ length: c.level }, (_, i) => (
                  <circle
                    key={i}
                    cx={(i - (c.level - 1) / 2) * 3.4}
                    cy={9}
                    r={1.1}
                    className="fill-(--map-line)"
                  />
                ))}
            </g>
          )}
          {placing && (
            <rect
              data-no-go=""
              x={-side / 2}
              y={-side / 2}
              width={side}
              height={side}
              className="plan-no-go fill-seal/15 stroke-seal"
              strokeWidth={1.2 * u}
              strokeDasharray={`${3 * u} ${2 * u}`}
            />
          )}
        </g>
      ))}
      {placing && (
        <rect
          data-no-go="castle"
          x={CASTLE_ZONE[0].x - CASTLE_REACH}
          y={-CASTLE_ZONE[0].y - CASTLE_REACH}
          width={2 * CASTLE_REACH}
          height={2 * CASTLE_REACH}
          className="plan-no-go fill-seal/15 stroke-seal"
          strokeWidth={1.2 * u}
          strokeDasharray={`${3 * u} ${2 * u}`}
        />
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
            <Chosen cx={0} cy={0} />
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
