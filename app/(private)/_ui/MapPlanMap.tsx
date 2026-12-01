"use client";

// The map planner's plot (issue 1029, D176): A2's true-scale map (KvkMapTrueScale.tsx) with its d3-zoom view,
// grid, castle and plot box, and the plan's spots on it at their 3 × 3 footprint. A kept spot is filled, a
// free one outlined; the selected one has A2's corners; a spot shows its number once it is big enough. Fit,
// + and − are A2's; "Add spots" is a toggle. A tap selects the spot under it, or with "Add spots" on places
// one on the tapped tile. One finger and a plain wheel scroll the page; two fingers, a mouse drag and Ctrl or
// ⌘ with the wheel move the map; Expand (MapExpand.tsx) gives it the whole window, where one finger moves it
// too. A spot picked in the list that is off the plot comes into view. The plot is
// aria-hidden: the spots list under it says the same, as text.
import { useEffect, useEffectEvent, type MouseEvent } from "react";

import { chip } from "@/lib/brand/components/controls";
import { fill } from "@/lib/words";

import {
  clampCam,
  edgesIn,
  fitAllOf,
  HALF,
  projectIn,
  PX,
  toTransform,
  zoomOf,
  type Camera,
  type Framed,
} from "./kvk-map-true-scale";
import { Chosen } from "./KvkMapArt";
import { BUTTON_LOOK } from "./KvkMapControls";
import { MapFrame, type FrameWords } from "./KvkMapFrame";
import { hitAt, tileAt, type Spot } from "./map-plan-edit";
import { useView } from "./useMapView";

const BUTTON = `${BUTTON_LOOK} px-2`;
/** A spot's number shows once its footprint is this many pixels across. */
const NUMBER_PX = 16;

export interface PlanMapWords {
  fit: string;
  zoomIn: string;
  zoomOut: string;
  add: string;
  /** "Map squares: X {x1} to {x2}, Y {y1} to {y2}." */
  axes: string;
  /** The engraved frame's scale bar and the mud's label (issue 928). */
  frame: FrameWords;
}

export function MapPlanMap(props: {
  /** What Fit frames: the castle and the spots as the plan opened. */
  framed: Framed;
  spots: Spot[];
  /** Each spot's number, by index in `spots`. */
  numbers: number[];
  selected: number | null;
  adding: boolean;
  words: PlanMapWords;
  onAdding: (on: boolean) => void;
  onTap: (at: { x: number; y: number }, hit: number | null) => void;
}) {
  const { framed, spots, words } = props;
  // A plan's Fit holds every spot: no spot is left out of it.
  const { plot, view, go, by } = useView(framed, fitAllOf);
  const zoom = view
    ? zoomOf(view.cam, fitAllOf(framed, view.size), view.size)
    : { fit: true, canIn: false, canOut: false };
  useFollow(spots, props.selected, view, go);
  const tap = (e: MouseEvent<HTMLDivElement>) => {
    if (!view) return;
    const box = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    props.onTap(tileAt(view.cam, view.size, px, py), hitAt(spots, view.cam, view.size, px, py));
  };
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <button
          type="button"
          className={BUTTON}
          aria-pressed={zoom.fit}
          onClick={() => view && go(fitAllOf(framed, view.size))}
        >
          {words.fit}
        </button>
        <button
          type="button"
          className={BUTTON}
          aria-label={words.zoomIn}
          disabled={!zoom.canIn}
          onClick={() => by(2)}
        >
          <span aria-hidden="true">+</span>
        </button>
        <button
          type="button"
          className={BUTTON}
          aria-label={words.zoomOut}
          disabled={!zoom.canOut}
          onClick={() => by(0.5)}
        >
          <span aria-hidden="true">−</span>
        </button>
        <button
          type="button"
          className={chip(props.adding)}
          aria-pressed={props.adding}
          onClick={() => props.onAdding(!props.adding)}
        >
          {words.add}
        </button>
      </div>
      <MapFrame
        view={view}
        castle={framed.castle}
        words={words.frame}
        plot={plot}
        attrs={plotAttrs(props.adding, tap)}
      >
        {view && <Spots {...props} view={view} />}
      </MapFrame>
      <p className="mt-1 text-body-sm text-ink/80 tabular-nums">
        {view && fill(words.axes, edgesIn(view.cam, view.size))}
      </p>
    </>
  );
}

type View = NonNullable<ReturnType<typeof useView>["view"]>;

/** The plan's plot: aria-hidden (the spots list says the same), a crosshair while adding spots. */
const plotAttrs = (adding: boolean, onClick: (e: MouseEvent<HTMLDivElement>) => void) => ({
  "aria-hidden": "true",
  "data-plan-plot": "",
  "data-adding": adding ? "" : undefined,
  className: adding ? "cursor-crosshair" : "",
  onClick,
});

/** A spot picked in the list that is off the plot comes into view, at the same zoom. */
function useFollow(
  spots: Spot[],
  selected: number | null,
  view: View | null,
  go: (c: Camera) => void,
) {
  const follow = useEffectEvent((i: number | null) => {
    const s = i === null ? undefined : spots[i];
    if (!view || !s) return;
    const p = projectIn(view.cam, view.size)(s.x, s.y);
    if (p.cx >= 0 && p.cx <= view.size.w && p.cy >= 0 && p.cy <= view.size.h) return;
    go(clampCam({ cx: s.x, cy: s.y, s: view.cam.s }, view.size));
  });
  useEffect(() => follow(selected), [selected]);
}

/** The spots in tiles over the frame's sheet, then the selection and the numbers in pixels. */
function Spots({
  spots,
  numbers,
  selected,
  view,
}: Parameters<typeof MapPlanMap>[0] & { view: View }) {
  const t = toTransform(view.cam, view.size);
  const at = projectIn(view.cam, view.size);
  const side = 2 * HALF * view.cam.s;
  const chosen = selected === null ? null : spots[selected];
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 size-full">
        <g transform={`translate(${t.x} ${t.y}) scale(${t.k})`}>
          {spots.map((s, i) => (
            <rect
              key={i}
              data-spot={s.uid === null ? "free" : "kept"}
              x={s.x - HALF}
              y={-s.y - HALF}
              width={2 * HALF}
              height={2 * HALF}
              className={s.uid === null ? "fill-paper stroke-ink" : "fill-plum/70 stroke-plum"}
              vectorEffect="non-scaling-stroke"
              strokeWidth={1.5}
            />
          ))}
        </g>
        {chosen && (
          <g
            data-selected=""
            transform={`translate(${at(chosen.x, chosen.y).cx} ${at(chosen.x, chosen.y).cy}) scale(${PX})`}
          >
            <Chosen cx={0} cy={0} />
          </g>
        )}
      </svg>
      {side >= NUMBER_PX &&
        spots.map((s, i) => {
          const p = at(s.x, s.y);
          return (
            <span
              key={i}
              className={`pointer-events-none absolute -translate-1/2 text-xs leading-none font-semibold tabular-nums ${s.uid === null ? "text-ink" : "text-paper"}`}
              style={{ left: p.cx, top: p.cy }}
            >
              {numbers[i]}
            </span>
          );
        })}
    </>
  );
}
