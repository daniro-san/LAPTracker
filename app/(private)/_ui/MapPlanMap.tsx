"use client";

// The map planner's plot (issue 1029, D176): A2's true-scale map (KvkMapTrueScale.tsx) with its d3-zoom view,
// grid, castle and plot box, and the plan on it as a war table (MapPlanPieces.tsx): the game's cities, and the
// spots as pieces at their 3 × 3 footprint. Fit, + and − are A2's, and glide; "Add spots" is a toggle. A tap
// selects the spot under it (a second tap puts it down), or with "Add spots" on places one on the tapped tile,
// or with a spot selected aims its move (map-plan-edit.ts). With a mouse, the footprint under the pointer
// previews green or red before the click. One finger and a plain wheel scroll the page; two fingers, a mouse
// drag and Ctrl or ⌘ with the wheel move the map; Expand (MapExpand.tsx) gives it the whole window, where one
// finger moves it too. A spot picked in the list that is off the plot comes into view. "Other alliances"
// (issue 1093) shows their centres under the pieces (MapPlanOthers.tsx), with the line naming those with no
// room for a tag and when they were seen. The plot is aria-hidden: the spots list and the status line under it
// say the same, as text.
import { useEffect, useEffectEvent, useState, type MouseEvent, type PointerEvent } from "react";

import { chip } from "@/lib/brand/components/controls";
import { canPlace, type Blocked } from "@/lib/private/map-plan-rules";
import { fill } from "@/lib/words";

import {
  clampCam,
  edgesIn,
  fitAllOf,
  projectIn,
  zoomOf,
  type Camera,
  type Framed,
} from "./kvk-map-true-scale";
import type { SceneData } from "./kvk-map-view";
import { BUTTON_LOOK } from "./KvkMapControls";
import { MapFrame, type FrameWords } from "./KvkMapFrame";
import { hitAt, tileAt, type Ghost, type Spot } from "./map-plan-edit";
import { othersAt, OthersLines, PlanOthers } from "./MapPlanOthers";
import { PlanPieces } from "./MapPlanPieces";
import { useView } from "./useMapView";

const BUTTON = `${BUTTON_LOOK} px-2`;

export interface PlanMapWords {
  fit: string;
  zoomIn: string;
  zoomOut: string;
  add: string;
  /** "Map squares: X {x1} to {x2}, Y {y1} to {y2}." */
  axes: string;
  /** The engraved frame's scale bar and the mud's label (issue 928). */
  frame: FrameWords;
  /** The aimed footprint's tag: why the game refuses it, or how to make the move. */
  why: Record<Blocked, string>;
  moveHere: string;
  /** The other alliances' toggle, and "Other alliances in view: {list}". */
  others: string;
  inView: string;
}

/** The other alliances' layer: their centres while shown (null: off), the line with their time, the toggle. */
export interface PlanMapOthers {
  clusters: SceneData["clusters"] | null;
  asOf: string;
  onToggle: (on: boolean) => void;
}

export function MapPlanMap(props: {
  /** What Fit frames: the castle and the spots as the plan opened. */
  framed: Framed;
  spots: Spot[];
  /** Each spot's key and number, and why the game refuses it (null: allowed), by index in `spots`. */
  keys: number[];
  numbers: number[];
  blocked: (Blocked | null)[];
  selected: number | null;
  adding: boolean;
  ghost: Ghost | null;
  words: PlanMapWords;
  /** Null when the desk map has no other alliance. */
  others: PlanMapOthers | null;
  onAdding: (on: boolean) => void;
  onTap: (at: { x: number; y: number }, hit: number | null) => void;
}) {
  const { framed, spots, words } = props;
  // A plan's Fit holds every spot: no spot is left out of it.
  const { plot, view, jump, by } = useView(framed, fitAllOf);
  useFollow(spots, props.selected, view, jump);
  const placing = props.adding || props.selected !== null;
  const hover = useHover(view, spots, placing ? (props.adding ? null : props.selected) : undefined);
  const tap = (e: MouseEvent<HTMLDivElement>) => {
    if (!view) return;
    const [px, py] = pointIn(e);
    hover.clear();
    props.onTap(tileAt(view.cam, view.size, px, py), hitAt(spots, view.cam, view.size, px, py));
  };
  const { ghost, tag } = shownAim(hover.at, props.ghost, props.adding, words);
  const others = othersAt(props.others, spots, view, framed.castle);
  return (
    <>
      <Controls
        words={words}
        adding={props.adding}
        onAdding={props.onAdding}
        view={view}
        framed={framed}
        onFit={() => view && jump(fitAllOf(framed, view.size))}
        by={by}
        others={props.others}
      />
      <MapFrame
        view={view}
        castle={framed.castle}
        words={words.frame}
        plot={plot}
        attrs={{
          ...plotAttrs(props.adding, !!(ghost !== props.ghost && ghost?.why), tap),
          onPointerMove: hover.point,
          onPointerLeave: hover.clear,
        }}
      >
        {others && <PlanOthers {...others} />}
        {view && (
          <PlanPieces
            view={view}
            spots={spots}
            keys={props.keys}
            numbers={props.numbers}
            selected={props.selected}
            blocked={props.blocked}
            placing={placing}
            ghost={ghost}
            tag={tag}
          />
        )}
      </MapFrame>
      <p className="mt-1 text-body-sm text-ink/80 tabular-nums">
        {view && fill(words.axes, edgesIn(view.cam, view.size))}
      </p>
      <OthersLines others={others} asOf={props.others?.asOf ?? ""} inView={words.inView} />
    </>
  );
}

type View = NonNullable<ReturnType<typeof useView>["view"]>;

/** Fit, + and − (A2's, Fit gliding), and the "Add spots" toggle. */
function Controls(props: {
  words: PlanMapWords;
  adding: boolean;
  onAdding: (on: boolean) => void;
  view: View | null;
  framed: Framed;
  onFit: () => void;
  by: (k: number) => void;
  others: PlanMapOthers | null;
}) {
  const { words, view, by } = props;
  const zoom = view
    ? zoomOf(view.cam, fitAllOf(props.framed, view.size), view.size)
    : { fit: true, canIn: false, canOut: false };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1">
      <button type="button" className={BUTTON} aria-pressed={zoom.fit} onClick={props.onFit}>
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
      {props.others && (
        <button
          type="button"
          className={chip(props.others.clusters !== null)}
          aria-pressed={props.others.clusters !== null}
          onClick={() => props.others?.onToggle(props.others.clusters === null)}
        >
          {words.others}
        </button>
      )}
    </div>
  );
}

/** The footprint to show and its tag: the mouse's, except over the tapped one's tile, which stays so its tag
 * says how to make the move; a red one says why the game refuses it. */
function shownAim(hover: Ghost | null, aimed: Ghost | null, adding: boolean, words: PlanMapWords) {
  const ghost = hover && (!aimed || hover.x !== aimed.x || hover.y !== aimed.y) ? hover : aimed;
  const move = ghost === aimed && !adding ? words.moveHere : null;
  return { ghost, tag: ghost && (ghost.why ? words.why[ghost.why] : move) };
}

/** A point of the plot under the pointer, in pixels. */
const pointIn = (e: MouseEvent<HTMLDivElement>) => {
  const box = e.currentTarget.getBoundingClientRect();
  return [e.clientX - box.left, e.clientY - box.top] as const;
};

/** With a mouse, the footprint under the pointer while a spot is placed (`except` null) or moved (the moving
 * spot's index), green or red before the click; none over a spot, nor while nothing is being placed
 * (`except` undefined). A touch has no hover: its tap shows the same. */
function useHover(view: View | null, spots: Spot[], except: number | null | undefined) {
  const [at, setAt] = useState<Ghost | null>(null);
  const clear = () => setAt(null);
  const point = (e: PointerEvent<HTMLDivElement>) => {
    if (!view || e.pointerType !== "mouse" || except === undefined) return clear();
    const [px, py] = pointIn(e);
    if (hitAt(spots, view.cam, view.size, px, py) !== null) return clear();
    const tile = tileAt(view.cam, view.size, px, py);
    if (at?.x === tile.x && at.y === tile.y) return;
    setAt({ ...tile, why: canPlace(tile, spots, except), n: 0 });
  };
  return { at: except === undefined ? null : at, point, clear };
}

/** The plan's plot: aria-hidden (the spots list says the same); a crosshair while adding spots, and "not
 * allowed" over a place the game refuses. */
const plotAttrs = (
  adding: boolean,
  refused: boolean,
  onClick: (e: MouseEvent<HTMLDivElement>) => void,
) => ({
  "aria-hidden": "true",
  "data-plan-plot": "",
  "data-adding": adding ? "" : undefined,
  className: refused ? "cursor-not-allowed" : adding ? "cursor-crosshair" : "",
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
