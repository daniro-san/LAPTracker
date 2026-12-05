// The war room's cities (D187, PR 2 and PR 3, the city split) over its true-scale sheet: the game's 86 cities
// with the planner's art (MapPlanPieces.tsx), every city no alliance plans drawn lighter, and each planned
// city in a dashed frame (a plan, never a holding) with its alliances' tags in a square cartouche beside it:
// the viewer's own ruled in plum, another's in ink, a contested city's frame in seal red and its tag a solid
// seal chip with the tags side by side (three or more: the first and "+N"), placed by the map's one tag rule
// (kvk-map-others.ts's withOthers). Everything is aria-hidden: the list of planned cities under the map says
// the same as text.
import { useId } from "react";

import { Hatches } from "./kvk-map-hatches";
import type { Tags } from "./kvk-map-others";
import { projectIn, toTransform } from "./kvk-map-true-scale";
import type { LabelBox, Place } from "./kvk-map-view";
import { Cities, citySide } from "./MapPlanPieces";
import type { View } from "./useMapView";

/** A planned city on the room's map: its alliances' tags, and whether one of them is the viewer's. */
export interface CityMark {
  x: number;
  y: number;
  tags: string[];
  own: boolean;
}

/** How far the frame stands outside the city's ground, in pixels. */
const GAP_PX = 2.5;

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

/** A planned city's tag text: one or two alliances' tags, or with three or more the first and "+N", so the
 * text stays under the map's tag width (the list under the map names every alliance). */
export const tagText = (tags: string[]) =>
  tags.length > 2 ? `${tags[0]} +${tags.length - 1}` : tags.join(" / ");

/** The planned cities' tag lines and places at the view, for the map's one tag rule (kvk-map-others.ts's
 * `withOthers`): each tag keeps off every mark and tag and stays nearer its own city than any other. */
export function cityTagsIn(view: View, cities: CityMark[]) {
  const to = projectIn(view.cam, view.size);
  const half = (citySide(view.cam.s) * view.cam.s) / 2 + GAP_PX;
  return {
    lines: cities.map((c) => [tagText(c.tags)]),
    places: cities.map((c): Place => ({ ...to(c.x, c.y), body: half, reach: half })),
  };
}

/** The planned cities' tags where `withOthers` put them. A city with no free spot keeps its frame without a
 * tag; the list under the map names it. */
function CityTags({ cities, boxes }: { cities: CityMark[]; boxes: (LabelBox | null)[] }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {cities.map((c, i) => {
        const b = boxes[i];
        return (
          b && (
            <span
              key={`${c.x},${c.y}`}
              data-city-tag={tone(c)}
              className={`absolute w-max truncate px-1 text-xs leading-4 font-semibold ${TAG[tone(c)]}`}
              style={{
                left: b.x + b.ax * b.w,
                top: b.y + b.ay * b.h,
                maxWidth: b.w,
                transform: `translate(${-b.ax * 100}%, ${-b.ay * 100}%)`,
              }}
            >
              {tagText(c.tags)}
            </span>
          )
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
  /** The map's tags, the planned cities' among them (`cityTagsIn`). */
  tags: Tags | null;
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
      <CityTags cities={cities} boxes={props.tags?.cities ?? []} />
    </>
  );
}
