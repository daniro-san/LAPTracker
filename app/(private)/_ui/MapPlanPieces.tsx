// The map planner's war-table layer (issues 1029, 1076 and 1113, D176), drawn over the engraved frame's sheet
// (KvkMapFrame.tsx) and under nothing: the game's 86 cities as A2 engravings of a walled town on their 13 × 13
// ground, which lights up red with the castle's square while a spot is being placed or moved; each spot's
// 3 × 3 footprint at true scale; and over them the spots as the desk's own map draws members (issue 1088): a
// member's engraved building with a boxed name tag, a free spot as an empty dashed plot with its number, and
// spots too close to tap apart as numbered rings (map-plan-marks.ts). Pieces glide to a new tile and are set
// down when added; the selected one has the desk map's selection ring. Up close, a kept spot's number sits in
// its ground's top corner (issue 1118), so an order by number reads on the map as in the PNG. The aimed footprint is green where the
// game allows it and red, with a shake and its reason, where it doesn't. Everything here is aria-hidden: the
// spots list and the status line under the plot say the same as text. Motion stops where it is reduced
// (`.plan-*`, app/globals.css).
import { useId } from "react";

import { CITIES, CITY_TILES } from "@/config/kvk-cities";
import { CASTLE_ZONE, PLACE_TILES } from "@/config/kvk-map";
import { CASTLE_HALF, type Blocked } from "@/lib/private/map-plan-rules";

import { ENGRAVED } from "./kvk-map-art-size";
import { CITY_ART, CITY_TINY_ART } from "./kvk-map-city-engraving";
import type { Engraving } from "./kvk-map-engraving";
import type { Tags } from "./kvk-map-others";
import {
  groundSide,
  HALF,
  projectIn,
  PX,
  toTransform,
  type Camera,
  type Size,
} from "./kvk-map-true-scale";
import { Chosen } from "./KvkMapArt";
import { Building, ChosenRing, Layers, Rings } from "./KvkMapEngraved";
import { scaled, shareOf } from "./KvkMapMarks";
import { Label } from "./KvkMapScene";
import type { Ghost, Spot } from "./map-plan-edit";
import { SPREAD_PX, type PlanMark } from "./map-plan-marks";

type View = { size: Size; cam: Camera };

/** The selected piece's corners stand this many pixels beyond its footprint, at every zoom. */
const CHOSEN_PX = 4;
/** A city is never drawn smaller than this, in pixels, so the sheet shows where they are at every zoom. */
const CITY_MIN_PX = 5;
/** A city's engraving shows from this many pixels across, and its full cut from this many (the castle's
 * rule: the simple cut while it is small). */
const ART_PX = 16;
const FULL_PX = 110;
/** The engraving's box fits in this many tiles, inside its 13 × 13 ground, so it never covers a spot beside. */
const ART_TILES = 12.4;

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
  const castle = 2 * CASTLE_HALF;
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

/** The cities alone over a true-scale map at its view, when `shown`: the war room's sheet (D187), with the
 * planner's art. Nothing before the plot is measured. */
export function CityLayer({ view, shown }: { view: View | null; shown: boolean | undefined }) {
  const id = `c${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (!view || !shown) return null;
  const t = toTransform(view.cam, view.size);
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
      <Hatches id={id} u={1 / t.k} />
      <g transform={`translate(${t.x} ${t.y}) scale(${t.k})`}>
        <Cities id={id} k={t.k} placing={false} />
      </g>
    </svg>
  );
}

/** One spot's 3 × 3 footprint on the table, in tiles under the zoom: kept spots roofed in plum, free ones
 * dashed, blocked ones hatched red. It glides when moved and is set down when added; selected, the corners
 * stand round it. */
function Footprint(props: {
  id: string;
  spot: Spot;
  k: number;
  selected: boolean;
  why: Blocked | null;
}) {
  const { spot, k, selected, why } = props;
  const u = 1 / k;
  const box = { x: -HALF, y: -HALF, width: 2 * HALF, height: 2 * HALF };
  return (
    <g
      data-spot={spot.uid === null ? "free" : "kept"}
      data-blocked={why ?? undefined}
      className="plan-piece"
      style={{ transform: `translate(${spot.x}px, ${-spot.y}px)` }}
    >
      <g className="plan-stamp">
        <rect
          {...box}
          className={
            spot.uid === null
              ? "fill-(--map-sheet) stroke-ink"
              : "fill-[color-mix(in_srgb,var(--map-desk)_45%,var(--map-sheet))] stroke-plum dark:stroke-ink"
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
        {selected && (
          <g transform={`scale(${PX * u})`}>
            <Chosen cx={0} cy={0} reach={(HALF * k + CHOSEN_PX) / PX} />
          </g>
        )}
      </g>
    </g>
  );
}

/** Where a dragged piece stood: its footprint's faint dashed outline, so a move reads from here to there. */
const Origin = ({ spot, k }: { spot: Spot; k: number }) => (
  <rect
    data-plan-origin=""
    x={spot.x - HALF}
    y={-spot.y - HALF}
    width={2 * HALF}
    height={2 * HALF}
    className="fill-ink/10 stroke-ink/60"
    strokeWidth={1.5 / k}
    strokeDasharray={`${4 / k} ${3 / k}`}
  />
);

/** A free spot's mark at a building's size: an empty dashed plot with its number, so a reserved place reads
 * at every zoom. */
const FREE = "M-3.6-3.6H3.6V3.6H-3.6Z";

/** One lone spot's mark, in the square plot's units round its point, in tiles under the zoom so it moves
 * with its footprint (`k` tiles to a pixel): the desk map's engraved building for a member (KvkMapEngraved.tsx),
 * the selection's ring under it, and a red ring under a spot the game refuses. */
function Standing(props: {
  spot: Spot;
  n: number | undefined;
  k: number;
  selected: boolean;
  why: Blocked | null;
}) {
  const { spot, k, selected, why } = props;
  return (
    <g
      data-piece={spot.uid === null ? "free" : "kept"}
      className="plan-piece"
      style={{ transform: `translate(${spot.x}px, ${-spot.y}px)` }}
    >
      <g transform={`scale(${PX / k})`}>
        <g className="plan-stamp">
          {selected && <ChosenRing />}
          {why && (
            <circle
              r={ENGRAVED.selected.ring}
              className="fill-seal/15 stroke-seal"
              strokeWidth={ENGRAVED.selected.width}
              strokeDasharray="2 1.2"
            />
          )}
          {spot.uid === null ? (
            <>
              <path
                d={FREE}
                className="fill-(--map-sheet) stroke-ink"
                strokeWidth={0.5}
                strokeDasharray="1.4 0.8"
              />
              <text
                transform={`scale(${1 / PX})`}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-ink text-xs font-semibold tabular-nums"
              >
                {props.n}
              </text>
            </>
          ) : (
            <Building />
          )}
        </g>
      </g>
    </g>
  );
}

/** Spots too close to tap apart at this zoom: the desk map's rings, in pixels, with their count in HTML. */
function Ring({ mark }: { mark: PlanMark }) {
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 size-full" data-plan-ring="">
        <g transform={scaled(mark)}>
          <Rings />
        </g>
      </svg>
      <span
        data-count=""
        className="pointer-events-none absolute -translate-1/2 text-[13px] leading-none font-semibold tabular-nums [text-shadow:0_0_2px_var(--map-sheet),0_0_2px_var(--map-sheet)]"
        style={{ left: mark.cx, top: mark.cy }}
      >
        {mark.spots.length}
      </span>
    </>
  );
}

/** Up close (SPREAD_PX), each lone kept spot's number in its ground's top left corner, in pixels; a free
 * spot already shows its number. */
function KeptNumbers(props: { view: View; spots: Spot[]; marks: PlanMark[]; numbers: number[] }) {
  const { view, spots } = props;
  if (PLACE_TILES * view.cam.s < SPREAD_PX) return null;
  const at = projectIn(view.cam, view.size);
  return props.marks.map((m) => {
    const i = m.spots.length === 1 ? (m.spots[0] as number) : -1;
    const s = spots[i];
    if (!s || s.uid === null) return null;
    const corner = at(s.x - HALF, s.y + HALF);
    return (
      <span
        key={`n${i}`}
        data-spot-n=""
        className="pointer-events-none absolute text-[13px] leading-none font-semibold tabular-nums [text-shadow:0_0_2px_var(--map-sheet),0_0_2px_var(--map-sheet)]"
        style={{ left: corner.cx + 4, top: corner.cy + 4 }}
      >
        {props.numbers[i]}
      </span>
    );
  });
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
  /** The marks at the view (map-plan-marks.ts): rings, and the lone spots drawn as buildings. */
  marks: PlanMark[];
  /** The name tags and the other alliances' tags (`planTags`). */
  tags: Tags;
  /** A spot is being placed or moved: the cities and the castle light up red. */
  placing: boolean;
  /** A dragged piece's place before the drag: a faint outline there, and the move's line from it. */
  origin: Spot | null;
  /** The aimed footprint (a tap, a nudge, a drag, or the mouse over the plot), and its tag's words. */
  ghost: Ghost | null;
  tag: string | null;
}) {
  const { view, spots, selected, ghost, tags } = props;
  const id = `p${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const t = toTransform(view.cam, view.size);
  const from =
    ghost && selected !== null && !ghost.why ? (props.origin ?? spots[selected] ?? null) : null;
  const lone = props.marks.flatMap((m) => (m.spots.length === 1 ? m.spots : []));
  // A ring's spots show their ground once it is a tap target wide, as the desk map's bases do.
  const ground = groundSide(view.cam) !== null;
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 size-full">
        <Hatches id={id} u={1 / t.k} />
        <g transform={`translate(${t.x} ${t.y}) scale(${t.k})`}>
          <Cities id={id} k={t.k} placing={props.placing} />
          {spots.map(
            (s, i) =>
              (ground || lone.includes(i)) && (
                <Footprint
                  key={props.keys[i]}
                  id={id}
                  spot={s}
                  k={t.k}
                  selected={selected === i}
                  why={props.blocked[i] ?? null}
                />
              ),
          )}
          {props.origin && <Origin spot={props.origin} k={t.k} />}
          {lone.map((i) => (
            <Standing
              key={props.keys[i]}
              spot={spots[i] as Spot}
              n={props.numbers[i]}
              k={t.k}
              selected={selected === i}
              why={props.blocked[i] ?? null}
            />
          ))}
        </g>
      </svg>
      {props.marks.map((m) => m.spots.length > 1 && <Ring key={`r${m.spots[0]}`} mark={m} />)}
      <KeptNumbers view={view} spots={spots} marks={props.marks} numbers={props.numbers} />
      {tags.boxes.map((box, n) => {
        const mark = props.marks[n];
        const at = mark?.spots.length === 1 ? mark.spots[0] : undefined;
        const share = box && { ...box, ...shareOf(box, view.size) };
        return (
          share && (
            <Label
              key={n}
              box={share}
              lines={tags.lines[n] ?? []}
              tag
              {...(at === undefined ? {} : { at, chosen: at === selected })}
            />
          )
        );
      })}
      {ghost && <Aim view={view} ghost={ghost} from={from} />}
      {ghost && props.tag && <AimTag view={view} ghost={ghost} text={props.tag} />}
    </>
  );
}
