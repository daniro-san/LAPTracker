// The war room's cities (D187, PR 2 and PR 3, the city split) over its true-scale sheet: the game's 86 cities
// with the planner's art (MapPlanPieces.tsx), every city no alliance plans drawn lighter, and each planned
// city in a dashed frame (a plan, never a holding) with its alliances' tags in a square cartouche beside it:
// the viewer's own ruled in plum, another's in ink, a contested city's frame in seal red and its tag a solid
// seal chip with every tag side by side. Everything
// is aria-hidden: the list of planned cities under the map says the same as text.
import { useId } from "react";

import { CASTLE } from "@/config/kvk-map";

import { Hatches } from "./kvk-map-hatches";
import { CASTLE_HALF, projectIn, toTransform } from "./kvk-map-true-scale";
import { Cities, citySide } from "./MapPlanPieces";
import type { View } from "./useMapView";

/** A planned city on the room's map: its alliances' tags, and whether one of them is the viewer's. */
export interface CityMark {
  x: number;
  y: number;
  tags: string[];
  own: boolean;
}

/** How far the frame stands outside the city's ground, and the tag above the frame, in pixels. */
const GAP_PX = 2.5;
const TAG_GAP_PX = 2;
/** A tag's height and one letter's width at text-xs, in pixels: enough to keep two tags apart. */
const TAG_H = 16;
const LETTER = 7;

const tone = (m: Pick<CityMark, "tags" | "own">) =>
  m.tags.length > 1 ? "contested" : m.own ? "own" : "other";

/** A planned city's frame round its ground, `side` tiles wide at `u` tiles to a pixel: a paper halo, then a
 * dashed line, seal red when contested. */
export function PlannedFrame({
  side,
  u,
  contested,
}: {
  side: number;
  u: number;
  contested: boolean;
}) {
  const s = side + 2 * GAP_PX * u;
  const box = { x: -s / 2, y: -s / 2, width: s, height: s };
  return (
    <g data-planned={contested ? "contested" : ""}>
      <rect {...box} className="fill-none stroke-(--map-sheet)" strokeWidth={3.4 * u} />
      <rect
        {...box}
        className={`fill-none ${contested ? "stroke-seal" : "stroke-ink"}`}
        strokeWidth={1.6 * u}
        strokeDasharray={`${3 * u} ${1.6 * u}`}
      />
    </g>
  );
}

const TAG = {
  own: "bg-(--map-sheet) text-plum shadow-[inset_0_0_0_2px_var(--plum)]",
  other: "bg-(--map-sheet) text-ink shadow-[inset_0_0_0_1px_var(--map-line)]",
  contested: "bg-seal text-paper",
} as const;

/** A box by its centre, in pixels. */
type Box = { x: number; y: number; w: number; h: number };
/** How much of `b` lies over `a`, in square pixels. */
const over = (a: Box, b: Box) =>
  Math.max(0, (a.w + b.w) / 2 - Math.abs(a.x - b.x)) *
  Math.max(0, (a.h + b.h) / 2 - Math.abs(a.y - b.y));
const clear = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2;

/** Where an alliance's area and its "TAG · n" under it stand, so a city's tag keeps off them. */
const areaBoxes = (view: View, areas: { x: number; y: number; label: string }[]): Box[] => {
  const to = projectIn(view.cam, view.size);
  return areas.flatMap((a) => {
    const { cx, cy } = to(a.x, a.y);
    return [
      { x: cx, y: cy, w: 18, h: 18 },
      { x: cx, y: cy + TAG_H, w: a.label.length * LETTER + 8, h: TAG_H },
    ];
  });
};

/** The castle's drawing at the view (its symbol is about 44 px across zoomed out), so no tag covers it. */
const castleBox = (view: View): Box => {
  const { cx, cy } = projectIn(view.cam, view.size)(CASTLE.x, CASTLE.y);
  const side = Math.max(44, 2 * CASTLE_HALF * view.cam.s);
  return { x: cx, y: cy, w: side, h: side };
};

/** What a city's tag keeps off: the castle, and the alliances' areas with their labels. */
const keptOff = (view: View, areas: { x: number; y: number; label: string }[]) => [
  castleBox(view),
  ...areaBoxes(view, areas),
];

/** The planned cities' tags, in pixels over the plot: above each frame, else under, right or left of it,
 * the first side clear of the tags already placed, the castle and the alliances' areas; the side least in their way
 * when none is. Off the
 * plot, none. */
function CityTags({ view, cities, areas }: { view: View; cities: CityMark[]; areas: Box[] }) {
  const to = projectIn(view.cam, view.size);
  const reach = (citySide(view.cam.s) * view.cam.s) / 2 + GAP_PX + TAG_GAP_PX;
  const placed: Box[] = [...areas];
  return (
    <div className="pointer-events-none absolute inset-0">
      {cities.map((c) => {
        const { cx, cy } = to(c.x, c.y);
        if (cx < 0 || cy < 0 || cx > view.size.w || cy > view.size.h) return null;
        const text = c.tags.join(" / ");
        const w = text.length * LETTER + 8;
        const sides: Box[] = [
          { x: cx, y: cy - reach - TAG_H / 2, w, h: TAG_H },
          { x: cx, y: cy + reach + TAG_H / 2, w, h: TAG_H },
          { x: cx + reach + w / 2, y: cy, w, h: TAG_H },
          { x: cx - reach - w / 2, y: cy, w, h: TAG_H },
        ];
        const cost = (b: Box) => placed.reduce((sum, p) => sum + over(p, b), 0);
        const box =
          sides.find((b) => placed.every((p) => clear(p, b))) ??
          sides.reduce((best, b) => (cost(b) < cost(best) ? b : best));
        placed.push(box);
        const { x, y } = box;
        return (
          <span
            key={`${c.x},${c.y}`}
            data-city-tag={tone(c)}
            className={`absolute w-max -translate-1/2 px-1 text-xs leading-4 font-semibold whitespace-nowrap ${TAG[tone(c)]}`}
            style={{ left: x, top: y }}
          >
            {text}
          </span>
        );
      })}
    </div>
  );
}

/** The room's cities at the view, the planned ones framed and tagged; nothing off the room (the desk's maps)
 * or before the plot is measured. */
export function RoomCityLayer(props: {
  view: View | null;
  room: { cities: CityMark[] } | undefined;
  /** The alliances' areas on the plot, which a city's tag keeps off. */
  areas: { x: number; y: number; label: string }[];
}) {
  const id = `c${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { view, room } = props;
  if (!view || !room) return null;
  const { cities } = room;
  const t = toTransform(view.cam, view.size);
  const u = 1 / t.k;
  const lit = new Set(cities.map((c) => `${c.x},${c.y}`));
  return (
    <>
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
        <Hatches id={id} u={u} />
        <g transform={`translate(${t.x} ${t.y}) scale(${t.k})`}>
          <Cities id={id} k={t.k} placing={false} lit={lit} />
          {cities.map((c) => (
            <g key={`${c.x},${c.y}`} transform={`translate(${c.x} ${-c.y})`}>
              <PlannedFrame side={citySide(t.k)} u={u} contested={c.tags.length > 1} />
            </g>
          ))}
        </g>
      </svg>
      <CityTags view={view} cities={cities} areas={keptOff(view, props.areas)} />
    </>
  );
}
