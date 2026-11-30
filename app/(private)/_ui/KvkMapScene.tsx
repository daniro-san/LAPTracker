"use client";

// The officers' KvK map's scene (issue 817; D163 amendment 2026-11-28f): D68's small client part, with every
// number and word computed on the server (kvk-map-view.ts holds the steps). The castle is drawn large as a
// reference point, under everything, and takes no tap. Each member with a last known place is a house;
// members too close together to tap apart are one house with their count, and a tap on it opens the list to
// choose from. Fit centres on the castle; +, −, two fingers and Find go closer; a drag pans. A tap goes to
// the house it is on, else to the label it is on, else to the one mark within reach. The note that says what
// a place is stays beside the plot. No path, arrow or ring joins or measures places. The plot is aria-hidden
// (the readout, the lists and the sheet say the same) and, with the sheet, inside ph-no-capture.
// The drawing is KvkMapArt.tsx; this file is what moves and is tapped.
import { useEffect, useReducer, useRef, type PointerEvent, type RefObject } from "react";

import { useReadoutAt } from "@/app/_ui/charts/Readout";
import { fill } from "@/lib/words";

import { HOUSE, RING } from "./kvk-map-art-size";
import {
  HIT,
  START,
  alongAxis,
  axisOf,
  edgesOf,
  frameIn,
  groupOf,
  labelsOf,
  linesOf,
  markersOf,
  placeOf,
  project,
  sceneStep,
  type Axis,
  type LabelBox,
  type Marker,
  type SceneAction,
  type SceneData,
  type SceneDot,
  type SceneState,
} from "./kvk-map-view";
import {
  Castle,
  Cluster,
  CLUSTER_LABEL,
  GROUND,
  Group,
  GroupCount,
  House,
  KillsMark,
  LABEL,
  Selected,
} from "./KvkMapArt";
import { Controls, Filters, ScenePick, type Props, type SceneWords } from "./KvkMapControls";

export type { SceneWords };

/** A drag starts past this many pixels; a shorter move is a tap. */
const SLOP = 6;
/** What a tap on a mark does, read from the element: the readout's member, or a group to choose from. */
export const targetOf = (m: Marker) =>
  m.members.length === 1 ? { "data-at": m.members[0] } : { "data-group": m.members.join(",") };

const seenShield = (d: SceneDot, data: SceneData, state: SceneState) =>
  state.layers.shields && data.shields && d.shield === "on";

/** One mark's drawing, inside its 45 px tap target. */
export function MarkGlyph(props: {
  mark: Marker;
  data: SceneData;
  state: SceneState;
  chosen: boolean;
}) {
  const { mark, data, state, chosen } = props;
  const p = { cx: mark.cx, cy: mark.cy };
  const d = data.dots[mark.members[0] as number] as SceneDot;
  const shield = seenShield(d, data, state);
  return (
    <g {...targetOf(mark)} className="pointer-events-auto cursor-pointer">
      {mark.members.length === 1 ? (
        <g data-glyph={shield ? "shield" : "house"}>
          <House shield={shield} {...p} />
          {state.layers.kills && data.hasGains && <KillsMark band={d.band} {...p} />}
        </g>
      ) : (
        <Group {...p} />
      )}
      {chosen && (
        <g data-selected="">
          <Selected {...p} />
        </g>
      )}
      <circle {...p} r={HIT / 2} className="fill-transparent" />
    </g>
  );
}

/** A label, its text held to the side of its box that faces its mark. A member's label is a tap target of
 * its own (`at`); another alliance's is not. */
export function Label(props: {
  box: LabelBox;
  lines: string[];
  at?: number;
  chosen?: boolean;
  /** The engraved map's boxed name tag (issue 928); another alliance's label stays plain. */
  tag?: boolean;
}) {
  const { box, lines, at, chosen = false, tag = false } = props;
  const { x, y, w, h, ax, ay } = box;
  const look =
    at === undefined
      ? `pointer-events-none ${tag ? "rounded-xs bg-(--map-sheet)/85 px-0.5 text-xs leading-tight text-ink" : CLUSTER_LABEL}`
      : tag
        ? `cursor-pointer px-1 py-px text-xs leading-[1.2] font-semibold tabular-nums ${chosen ? "bg-plum text-paper" : "bg-(--map-sheet) text-ink shadow-[inset_0_0_0_1px_var(--map-line)]"}`
        : `cursor-pointer ${LABEL}`;
  return (
    <span
      data-at={at}
      data-label=""
      className={`absolute w-max ${look} ${chosen && !tag ? "font-semibold" : ""}`}
      style={{
        left: `${x + ax * w}%`,
        top: `${y + ay * h}%`,
        maxWidth: `${w}%`,
        transform: `translate(${-ax * 100}%, ${-ay * 100}%)`,
        textAlign: ax === 0 ? "left" : ax === 1 ? "right" : "center",
      }}
    >
      {box.flat ? (
        // A clear mark between a name and its number: "Willow6 0" must never read as 60.
        <span className="flex gap-1">
          {lines.map((line, n) => (
            <bdi key={n} translate="no" className={n === 0 ? "min-w-0 truncate" : "shrink-0"}>
              {n > 0 && "· "}
              {line}
            </bdi>
          ))}
        </span>
      ) : (
        lines.map((line, n) => (
          <bdi key={n} translate="no" className="block truncate">
            {line}
          </bdi>
        ))
      )}
    </span>
  );
}

/** Everything on the plot at the state's frame. */
function Field({ data, state }: Pick<Props, "data" | "state">) {
  // The readout's member (a tap, Find or ‹ ›), read on every render so it survives pan, zoom and filters.
  const at = useReadoutAt();
  const f = frameIn(state.view, data);
  const to = project(f);
  const castle = to(data.castle.x, data.castle.y);
  const marks = markersOf(data, f, state.filters);
  const clusters = data.clusters.map((c) => ({ ...to(c.x, c.y), label: c.label }));
  const isChosen = (m: Marker) => at !== null && m.members.includes(at);
  const firstOf = (m: Marker) => data.dots[m.members[0] as number] as SceneDot;
  const kindOf = (m: Marker) =>
    m.members.length > 1 ? "group" : seenShield(firstOf(m), data, state) ? "shield" : "house";
  // One set of rules for every label: a member's and another alliance's.
  const lines = [
    ...marks.map((m) => (m.members.length > 1 ? [] : linesOf(firstOf(m), data, state.layers))),
    ...clusters.map((c) => [c.label]),
  ];
  const places = [
    ...marks.map((m) => placeOf(m, kindOf(m), isChosen(m))),
    ...clusters.map((c) => placeOf(c, "cluster")),
  ];
  const boxes = labelsOf(lines, places, castle, marks.findIndex(isChosen));
  return (
    <>
      <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full">
        <g data-castle="">
          <Castle {...castle} />
        </g>
        {clusters.map((c, i) => (
          <g key={i} data-cluster="">
            <Cluster cx={c.cx} cy={c.cy} />
          </g>
        ))}
        {marks.map((m) => (
          <MarkGlyph key={m.members[0]} mark={m} chosen={isChosen(m)} {...{ data, state }} />
        ))}
      </svg>
      {marks.map(
        (m) =>
          m.members.length > 1 && (
            <GroupCount key={m.members[0]} cx={m.cx} cy={m.cy} n={m.members.length} />
          ),
      )}
      {boxes.map((box, n) => {
        const mark = marks[n];
        const on = mark ? { at: mark.members[0] as number, chosen: isChosen(mark) } : {};
        return box && <Label key={n} box={box} lines={lines[n] ?? []} {...on} />;
      })}
      {/* The drawn marks again as targets, above the labels: a tap on a house is always that house. */}
      <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full">
        {marks.map((m) => (
          <circle
            key={m.members[0]}
            cx={m.cx}
            cy={m.cy}
            r={m.members.length === 1 ? HOUSE * 0.75 : RING / 2}
            {...targetOf(m)}
            className="pointer-events-auto cursor-pointer fill-transparent"
          />
        ))}
      </svg>
    </>
  );
}

type Spot = { x: number; y: number };
/** A drag over the plot: the pointers down, the axis once past the slop (undefined before), and whether
 * it moved the map (then its click is not a tap). */
type Drag = { at: Map<number, Spot>; axis: Axis | undefined; moved: boolean };

/** The middle of two fingers and how far apart they are, in pixels. */
function pairOf(at: Map<number, Spot>) {
  const [a, b] = [...at.values()] as [Spot, Spot];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
}

/** Two fingers: the map follows their middle and zooms by how much they moved apart. */
function pinch(box: DOMRect, before: Drag["at"], after: Drag["at"], dispatch: Props["dispatch"]) {
  const [a, b] = [pairOf(before), pairOf(after)];
  const k = 100 / (box.width || 1);
  dispatch({ type: "pan", dx: (b.x - a.x) * k, dy: (b.y - a.y) * k });
  const at = { cx: (b.x - box.left) * k, cy: (b.y - box.top) * k };
  dispatch({ type: "zoom", k: b.far / a.far, at });
}

/** The plot's drag (axisOf's rules) and pinch; a pointer the browser takes for scrolling is cancelled. */
function useDrag(dispatch: Props["dispatch"]) {
  const drag = useRef<Drag | null>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const last = d?.at.get(e.pointerId);
    if (!d || !last) return;
    const box = e.currentTarget.getBoundingClientRect();
    const now = { x: e.clientX, y: e.clientY };
    if (d.at.size === 2) {
      const before = new Map(d.at);
      d.at.set(e.pointerId, now);
      [d.axis, d.moved] = ["any", true];
      return pinch(box, before, d.at, dispatch);
    }
    if (d.axis === null) return;
    const [dx, dy] = [now.x - last.x, now.y - last.y];
    if (d.axis === undefined) {
      if (Math.hypot(dx, dy) < SLOP) return;
      d.axis = axisOf(e.pointerType, dx, dy);
      if (d.axis === null) return;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    d.moved = true;
    d.at.set(e.pointerId, now);
    const k = 100 / (box.width || 1);
    dispatch({ type: "pan", ...alongAxis(d.axis, dx * k, dy * k) });
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.at.size === 0)
      drag.current = { at: new Map(), axis: undefined, moved: false };
    drag.current.at.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    drag.current?.at.delete(e.pointerId);
    if (drag.current && !drag.current.moved && drag.current.at.size === 0) drag.current = null;
  };
  return { drag, move, down, up };
}

/** Two fingers on the plot never scroll or zoom the page (React's touch listeners cannot say so). */
function useTwoFingers(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current;
    const hold = (e: TouchEvent) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    };
    el?.addEventListener("touchmove", hold, { passive: false });
    return () => el?.removeEventListener("touchmove", hold);
  }, [ref]);
}

/** A tap on the plot: the member or the group under it, else nothing. */
export function tapOn(target: EventTarget, dispatch: Props["dispatch"]) {
  const el = (target as Element).closest<HTMLElement | SVGElement>("[data-at], [data-group]");
  if (!el) return;
  const { at, group } = el.dataset;
  if (group) dispatch({ type: "group", members: group.split(",").map(Number) });
  else dispatch({ type: "pick", i: Number(at) });
}

/** The plot: a drag or a pinch moves the map (and is not a tap); a tap opens a member or a group.
 * touch-action: pan-y leaves a one-finger vertical swipe to the page, so a phone never gets stuck here. */
function Plot({ data, state, dispatch }: Omit<Props, "words">) {
  const { drag, move, down, up } = useDrag(dispatch);
  const ref = useRef<HTMLDivElement>(null);
  useTwoFingers(ref);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-level={state.view.level}
      className={`relative mt-1 aspect-square w-full max-w-md touch-pan-y overflow-hidden select-none ${GROUND}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClickCapture={(e) => {
        // The click that ends a drag is not a tap: neither the sheet nor the readout picks it up.
        if (drag.current?.moved) e.stopPropagation();
        drag.current = null;
      }}
      onClick={(e) => tapOn(e.target, dispatch)}
    >
      <Field data={data} state={state} />
    </div>
  );
}

/** Says when the filters leave nobody on the map, with the way to clear them. It is under the plot, so
 * the plot does not move when a check changes whom they hide. */
export function NoMatch({ data, words, state, dispatch }: Props) {
  if (data.dots.length === 0) return null;
  if (markersOf(data, frameIn({ level: "fit" }, data), state.filters).length > 0) return null;
  return (
    <p role="status" className="mt-2 flex flex-wrap items-center gap-x-2 text-body-sm">
      {words.filterNone}
      <button
        type="button"
        className="tint-button inline-flex min-h-11 items-center px-2 font-semibold underline"
        onClick={() => dispatch({ type: "clear" })}
      >
        {words.filterClear}
      </button>
    </p>
  );
}

/** The scene for a given state: what the client component draws, and what tests render. `notice` says
 * what may have changed under the reader. */
export function SceneView({ notice = null, ...props }: Props & { notice?: string | null }) {
  const { data, words, state, dispatch } = props;
  return (
    <>
      <div className="gap-x-4 sm:flex sm:items-start">
        <p
          data-note=""
          className="text-body-sm leading-snug font-medium sm:order-last sm:mt-2 sm:flex-1"
        >
          {words.note}
        </p>
        <div className="w-full max-w-md">
          <Controls {...props} />
          <Plot data={data} state={state} dispatch={dispatch} />
          <NoMatch {...props} />
          <p className="mt-1 text-body-sm text-ink/80 tabular-nums">
            {fill(words.axes, edgesOf(frameIn(state.view, data)))}
          </p>
          <p role="status" className="text-body-sm font-medium">
            {notice}
          </p>
        </div>
      </div>
      <Filters {...props} />
      <ScenePick {...props} />
    </>
  );
}

export function KvkMapScene(props: { data: SceneData; words: SceneWords; notice: string | null }) {
  const { data, words, notice } = props;
  const [state, dispatch] = useReducer(
    (s: SceneState, a: SceneAction) => sceneStep(data, s, a),
    START,
  );
  // A group that no longer holds is forgotten, so its list never opens again by itself.
  if (state.group && !groupOf(data, state)) dispatch({ type: "close" });
  return <SceneView {...{ data, words, notice, state, dispatch }} />;
}
