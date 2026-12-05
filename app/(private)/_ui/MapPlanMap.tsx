"use client";

// The map planner's plot (issue 1029, D176): A2's true-scale map (KvkMapTrueScale.tsx) with its d3-zoom view,
// grid, castle and plot box, and the plan on it as a war table (MapPlanPieces.tsx): the game's cities, and the
// spots drawn as the desk's own map draws members (issue 1113): a building with its name tag, rings where
// spots are too close to tap apart. Fit, + and − are A2's, and glide; "Add spots" is a toggle, and "Add
// member" lists the roster's members on no spot, a pick placing one near the view's centre. A tap selects the
// building or name under it (a second tap puts it down), a ring glides in, or with "Add spots" on a tap
// places a spot on the tapped tile, or with a spot selected aims its move (map-plan-edit.ts). A piece is
// dragged with Pointer Events (issue 1113; the platform, D172: no library needed for one handle): a mouse
// drags any piece, a finger the selected one, so one finger on the map still scrolls the page; while it is
// dragged its footprint shows green or red with the reason, and it is dropped by the same rule as a tap or a
// nudge (`canPlace`). With a mouse, the footprint under the pointer previews green or red before the click.
// One finger and a plain wheel scroll the page; two fingers, a mouse drag on the ground and Ctrl or ⌘ with the
// wheel move the map; Expand (MapExpand.tsx) gives it the whole window, where one finger moves it too. A spot
// picked in the list that is off the plot comes into view. "Other alliances" (issue 1093) shows their centres
// under the pieces (MapPlanOthers.tsx), with the line naming those with no room for a tag and when they were
// seen. The plot is aria-hidden: the spots list and the status line under it say the same, as text.
import { useEffect, useEffectEvent, useState, type MouseEvent, type PointerEvent } from "react";

import { chip, FIELD } from "@/lib/brand/components/controls";
import { canPlace, type Blocked } from "@/lib/private/map-plan-rules";
import { fill } from "@/lib/words";

import { othersAt } from "./kvk-map-marks";
import type { Tags } from "./kvk-map-others";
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
import { Control, ICON } from "./KvkMapControls";
import { MapFrame, type FrameWords } from "./KvkMapFrame";
import { absentMembers, hitAt, tileAt, type Ghost, type Spot } from "./map-plan-edit";
import { planMarks, planTags, ringOpened, type PlanMark } from "./map-plan-marks";
import { Handles, usePieceDrag, type Drag } from "./MapPlanDrag";
import { OthersLines, PlanOthers } from "./MapPlanOthers";
import { PlanPieces } from "./MapPlanPieces";
import type { Member } from "./MapPlanSpots";
import { useView } from "./useMapView";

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
  /** A dragged piece's tag where the game allows it. */
  dropHere: string;
  /** "Add member", what its list does, and the line when everyone is on the map. */
  addMember: string;
  addMemberHint: string;
  addMemberNone: string;
  /** The list's filter's label. */
  addMemberFind: string;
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

const NO_TAGS: Tags = { lines: [], boxes: [], unlabelled: [], cities: [] };

type MapProps = {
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
  /** The roster, in its order: each member's name on their building, and "Add member"'s list. */
  members: Member[];
  words: PlanMapWords;
  /** Null when the desk map has no other alliance. */
  others: PlanMapOthers | null;
  onAdding: (on: boolean) => void;
  onTap: (at: { x: number; y: number }, hit: number | null) => void;
  /** A dragged piece let go on a tile. */
  onMove: (i: number, at: { x: number; y: number }) => void;
  /** "Add member": the member, and the view's centre to place them near. */
  onPlace: (uid: number, at: { x: number; y: number }) => void;
};

/** The spots as shown (the dragged one on the tile under it), their marks, the other alliances spaced from
 * them as on the desk's map (issue 1081), and every tag at the view. The dragged piece, the selected one and
 * each the game refuses stand alone. */
export function layerOf(props: MapProps, drag: Drag | null, view: View | null) {
  const { spots, selected, framed } = props;
  const shown = drag
    ? spots.map((s, j) => (j === drag.i ? { ...s, x: drag.x, y: drag.y } : s))
    : spots;
  const alone = new Set(props.blocked.flatMap((b, i) => (b ? [i] : [])));
  if (selected !== null) alone.add(selected);
  if (drag) alone.add(drag.i);
  const marks = view ? planMarks(shown, alone, view, framed.castle) : [];
  const names = new Map(props.members.map((m) => [m.uid, m.name]));
  const raw = props.others?.clusters ?? null;
  const clusters = raw && view ? othersAt(raw, marks, view.cam, view.size) : raw;
  const tags = view
    ? planTags(shown, marks, selected, (uid) => names.get(uid), clusters ?? [], view, framed.castle)
    : NO_TAGS;
  return { shown, marks, tags, clusters };
}

/** Which spot the mouse's footprint moves (`useHover`): none while adding, the selected one, or undefined
 * while nothing is placed or a piece is dragged. */
const hoverExcept = ({ adding, selected }: MapProps, drag: Drag | null) =>
  drag || (!adding && selected === null) ? undefined : adding ? null : selected;

/** The footprint to show and its tag: the dragged piece's, else the aimed or hovered one's. */
const aimOf = (drag: Drag | null, hover: Ghost | null, props: MapProps) => {
  const w = props.words;
  if (!drag) return shownAim(hover, props.ghost, props.adding, w);
  return { ghost: { ...drag, n: 0 }, tag: drag.why ? w.why[drag.why] : w.dropHere };
};

/** A tap on the plot: on a name tag, its spot; else the tile under it. A tap on a ring glides in on its spots;
 * where no closer view parts them, one step closer. */
function tapsOf(
  view: View | null,
  clear: () => void,
  props: MapProps,
  shown: Spot[],
  jump: (c: Camera) => void,
) {
  const tap = (e: MouseEvent<HTMLDivElement>) => {
    if (!view) return;
    const [px, py] = pointIn(e);
    clear();
    const named = (e.target as Element).closest<HTMLElement>("[data-at]")?.dataset.at;
    props.onTap(tileAt(view.cam, view.size, px, py), named === undefined ? null : Number(named));
  };
  const ring = (m: PlanMark) => {
    if (!view) return;
    const to = ringOpened(shown, m, view, props.framed.castle);
    jump(to ?? clampCam({ ...view.cam, s: view.cam.s * 2 }, view.size));
  };
  return { tap, ring };
}

export function MapPlanMap(props: MapProps) {
  const { framed, spots, selected, words } = props;
  // A plan's Fit holds every spot: no spot is left out of it.
  const { plot, view, jump, by, panBy, viewNow } = useView(framed, fitAllOf);
  useFollow(spots, selected, view, jump);
  const { drag, handlers, otherPointer } = usePieceDrag(
    plot,
    view,
    spots,
    selected,
    {
      tap: (i) => props.onTap(spots[i] as Spot, i),
      drop: (d) => props.onMove(d.i, d),
    },
    { panBy, viewNow },
  );
  const placing = props.adding || selected !== null;
  const hover = useHover(view, spots, hoverExcept(props, drag));
  const layer = layerOf(props, drag, view);
  const { ghost, tag } = aimOf(drag, hover.at, props);
  const { tap, ring } = tapsOf(view, hover.clear, props, layer.shown, jump);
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
        absent={absentMembers(props.members, spots)}
        onPlace={(uid) => view && props.onPlace(uid, { x: view.cam.cx, y: view.cam.cy })}
      />
      <MapFrame
        view={view}
        castle={framed.castle}
        words={words.frame}
        plot={plot}
        attrs={{
          ...plotAttrs(props.adding, !!(ghost !== props.ghost && ghost?.why), tap),
          onPointerMove: hover.point,
          onPointerDownCapture: otherPointer,
          onPointerLeave: hover.clear,
        }}
      >
        {view && layer.clusters && <PlanOthers view={view} clusters={layer.clusters} />}
        {view && (
          <>
            <PlanPieces
              {...{ view, selected, placing, ghost, tag }}
              spots={layer.shown}
              keys={props.keys}
              numbers={props.numbers}
              blocked={props.blocked}
              marks={layer.marks}
              tags={layer.tags}
              origin={drag ? (spots[drag.i] ?? null) : null}
            />
            <Handles
              {...{ view, selected, handlers }}
              spots={layer.shown}
              marks={layer.marks}
              onRing={ring}
            />
          </>
        )}
      </MapFrame>
      <p className="mt-1 text-body-sm text-ink/80 tabular-nums">
        {view && fill(words.axes, edgesIn(view.cam, view.size))}
      </p>
      <OthersLines
        tags={layer.tags}
        shown={layer.clusters !== null}
        asOf={props.others?.asOf ?? ""}
        inView={words.inView}
      />
    </>
  );
}

type View = NonNullable<ReturnType<typeof useView>["view"]>;

/** Above this many members on no spot, "Add member"'s list has a filter. */
const FIND_FROM = 8;

/** "Add member"'s list: the roster's members on no spot, A to Z, each a 44 px button that places them; a
 * filter by name for a long list. */
function AddMember(props: {
  words: PlanMapWords;
  absent: Member[];
  onPick: (uid: number) => void;
}) {
  const { words: w, absent } = props;
  const [query, setQuery] = useState("");
  const collator = new Intl.Collator(w.frame.locale);
  const q = query.trim().toLocaleLowerCase(w.frame.locale);
  const shown = absent
    .filter((m) => m.name.toLocaleLowerCase(w.frame.locale).includes(q))
    .sort((a, b) => collator.compare(a.name, b.name));
  return (
    <div
      id="map-plan-add-member"
      data-plan-add-member=""
      className="mt-2 border-l-4 border-plum pl-3"
    >
      <p className="text-body-sm">{absent.length === 0 ? w.addMemberNone : w.addMemberHint}</p>
      {absent.length > FIND_FROM && (
        <label className="mt-2 block text-body-sm font-semibold">
          {w.addMemberFind}
          <input
            type="text"
            className={`${FIELD} mt-1`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      )}
      {shown.length > 0 && (
        <ul className="mt-2 flex max-h-56 flex-wrap gap-1 overflow-y-auto">
          {shown.map((m) => (
            <li key={m.uid}>
              <button type="button" className={chip()} onClick={() => props.onPick(m.uid)}>
                <bdi translate="no">{m.name}</bdi>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Add member", which opens its list on a row of its own under the controls; a pick closes it. */
function AddMemberControl(props: {
  words: PlanMapWords;
  absent: Member[];
  onPlace: (uid: number) => void;
}) {
  const [listing, setListing] = useState(false);
  return (
    <>
      <button
        type="button"
        className={chip(listing)}
        aria-expanded={listing}
        aria-controls="map-plan-add-member"
        onClick={() => setListing(!listing)}
      >
        {props.words.addMember}
      </button>
      {listing && (
        <div className="order-last basis-full">
          <AddMember
            words={props.words}
            absent={props.absent}
            onPick={(uid) => {
              setListing(false);
              props.onPlace(uid);
            }}
          />
        </div>
      )}
    </>
  );
}

/** The toolbar, as the desk's true-scale map's (issue 1118): Fit, + and − as its icon buttons (Fit gliding),
 * then the chips: the "Add spots" toggle, "Add member" with its list, and the "Other alliances" layer. */
function Controls(props: {
  words: PlanMapWords;
  adding: boolean;
  onAdding: (on: boolean) => void;
  view: View | null;
  framed: Framed;
  onFit: () => void;
  by: (k: number) => void;
  others: PlanMapOthers | null;
  absent: Member[];
  onPlace: (uid: number) => void;
}) {
  const { words, view, by, others } = props;
  const zoom = view
    ? zoomOf(view.cam, fitAllOf(props.framed, view.size), view.size)
    : { fit: true, canIn: false, canOut: false };
  const sign = (s: string) => <span aria-hidden="true">{s}</span>;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1">
      <span className="flex gap-px">
        <Control
          icons
          label={words.fit}
          icon={ICON.fit}
          aria-pressed={zoom.fit}
          onClick={props.onFit}
        />
        <Control icons label={words.zoomIn} disabled={!zoom.canIn} onClick={() => by(2)}>
          {sign("+")}
        </Control>
        <Control icons label={words.zoomOut} disabled={!zoom.canOut} onClick={() => by(0.5)}>
          {sign("−")}
        </Control>
      </span>
      <button
        type="button"
        className={chip(props.adding)}
        aria-pressed={props.adding}
        onClick={() => props.onAdding(!props.adding)}
      >
        {words.add}
      </button>
      <AddMemberControl words={words} absent={props.absent} onPlace={props.onPlace} />
      {others && (
        <button
          type="button"
          className={chip(others.clusters !== null)}
          aria-pressed={others.clusters !== null}
          onClick={() => others.onToggle(others.clusters === null)}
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
