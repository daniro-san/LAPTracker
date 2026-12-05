// The war room's cities (D187, PR 2 and PR 3, the city split) over its true-scale sheet: the game's 86 cities
// with the planner's art (MapPlanPieces.tsx), every city no alliance plans drawn lighter, and each planned
// city in a dashed frame (a plan, never a holding) with its alliances' tags in a boxed tag above it: the
// viewer's own in plum, a contested city's frame and tag in seal red with every tag side by side. Everything
// is aria-hidden: the list of planned cities under the map says the same as text.
import { useId } from "react";

import { Hatches } from "./kvk-map-hatches";
import { projectIn, toTransform } from "./kvk-map-true-scale";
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
  own: "bg-plum text-paper",
  other: "bg-(--map-sheet) text-ink shadow-[inset_0_0_0_1px_var(--map-line)]",
  contested: "bg-(--map-sheet) text-seal shadow-[inset_0_0_0_1.5px_var(--seal)]",
} as const;

/** The planned cities' tags, in pixels over the plot: above each frame, or under it where a tag already
 * placed is in the way. Off the plot, none. */
function CityTags({ view, cities }: { view: View; cities: CityMark[] }) {
  const to = projectIn(view.cam, view.size);
  const reach = (citySide(view.cam.s) * view.cam.s) / 2 + GAP_PX + TAG_GAP_PX;
  const placed: { x: number; y: number; w: number }[] = [];
  const free = (x: number, y: number, w: number) =>
    placed.every((p) => Math.abs(p.x - x) >= (p.w + w) / 2 || Math.abs(p.y - y) >= TAG_H);
  return (
    <div className="pointer-events-none absolute inset-0">
      {cities.map((c) => {
        const { cx, cy } = to(c.x, c.y);
        if (cx < 0 || cy < 0 || cx > view.size.w || cy > view.size.h) return null;
        const text = c.tags.join(" / ");
        const w = text.length * LETTER + 8;
        const above = cy - reach - TAG_H / 2;
        const y = free(cx, above, w) ? above : cy + reach + TAG_H / 2;
        placed.push({ x: cx, y, w });
        return (
          <span
            key={`${c.x},${c.y}`}
            data-city-tag={tone(c)}
            className={`absolute w-max -translate-1/2 rounded-xs px-1 text-xs leading-4 font-semibold whitespace-nowrap ${TAG[tone(c)]}`}
            style={{ left: cx, top: y }}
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
      <CityTags view={view} cities={cities} />
    </>
  );
}
