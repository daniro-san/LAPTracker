"use client";

// The officers' KvK map's scene (issue 817; D163 amendment 2026-11-28f): D68's small client part, with every
// number and word computed on the server (kvk-map-view.ts holds the steps). The castle is drawn large as a
// reference point, under everything, and takes no tap. Each member with a last known place is a house;
// members too close together to tap apart are one house with their count, and a tap on it opens the list to
// choose from. Fit centres on the castle; +, −, two fingers and Find go closer; a drag pans. A tap goes to
// the house it is on, else to the label it is on, else to the one mark within reach. The note that says what
// a place is stays beside the plot. No path, arrow or ring joins or measures places. The plot is aria-hidden
// (the readout, the lists and the sheet say the same) and, with the sheet, inside ph-no-capture.
import { useEffect, useReducer, useRef, type PointerEvent, type RefObject } from "react";

import { useReadoutAt } from "@/app/_ui/charts/Readout";
import { CastleGlyph, HouseGlyph, ShieldBubble } from "@/lib/brand/components/MapGlyphs";
import { fill } from "@/lib/words";

import {
  CASTLE,
  HIT,
  HOUSE,
  RING,
  START,
  alongAxis,
  axisOf,
  edgesOf,
  frameIn,
  labelsOf,
  linesOf,
  markersOf,
  project,
  sceneStep,
  type Axis,
  type Box,
  type Mark,
  type Marker,
  type Point,
  type SceneAction,
  type SceneData,
  type SceneDot,
  type SceneState,
} from "./kvk-map-view";
import { Chips, Controls, ScenePick, type Props, type SceneWords } from "./KvkMapControls";

export type { SceneWords };

/** A drag starts past this many pixels; a shorter move is a tap. */
const SLOP = 6;
const HALO =
  "[text-shadow:0_0_2px_var(--color-paper),0_0_2px_var(--color-paper),0_0_3px_var(--color-paper)]";

/** The kills band's mark at a house's corner: plum and larger for more, hollow for none. */
function BandMark({ band, cx, cy }: { band: Mark; cx: number; cy: number }) {
  const [x, y] = [cx + HOUSE / 2, cy - HOUSE / 2];
  if (band === "none")
    return <circle cx={x} cy={y} r={1.3} className="fill-paper stroke-ink" strokeWidth={0.5} />;
  if (band === "fewer") return <circle cx={x} cy={y} r={1.2} className="fill-ink/60" />;
  if (band === "more") return <circle cx={x} cy={y} r={1.8} className="fill-plum" />;
  return null;
}

/** A member's house on a paper disc, so it stays clear over the castle, with a ring for a shield seen. */
export function Member({ shield, cx, cy }: { shield: boolean } & Point) {
  return (
    <>
      <circle cx={cx} cy={cy} r={HOUSE * 0.75} className="fill-paper/85" />
      {shield && <ShieldBubble cx={cx} cy={cy} size={RING} className="text-plum" />}
      <HouseGlyph cx={cx} cy={cy} size={HOUSE} className="text-ink" />
    </>
  );
}

/** Several members too close together to tap apart: a house in a drawn disc; its count is HTML (D68). */
export function Group({ cx, cy }: Point) {
  return (
    <>
      <circle cx={cx} cy={cy} r={RING / 2} className="fill-paper stroke-ink" strokeWidth={0.6} />
      <HouseGlyph cx={cx} cy={cy - 2} size={HOUSE * 0.8} className="text-ink" />
    </>
  );
}

/** What a tap on a mark does, read from the element: the readout's member, or a group to choose from. */
const targetOf = (m: Marker) =>
  m.members.length === 1 ? { "data-at": m.members[0] } : { "data-group": m.members.join(",") };

/** The other alliances' muted discs and "TAG · n", at the centre of their members' last known places. */
function Clusters({ data, at }: { data: SceneData; at: (x: number, y: number) => Point }) {
  return data.clusters.map((c, i) => {
    const p = at(c.x, c.y);
    return (
      <span
        key={i}
        className={`pointer-events-none absolute -translate-x-1/2 text-xs whitespace-nowrap text-ink/70 ${HALO}`}
        style={{
          left: `${Math.min(92, Math.max(8, p.cx))}%`,
          top: `${Math.min(95, Math.max(2, p.cy + 3.5))}%`,
        }}
      >
        <bdi translate="no">{c.label}</bdi>
      </span>
    );
  });
}

/** One mark's drawing, inside its 45 px tap target. */
function MarkGlyph({
  mark,
  data,
  state,
  chosen,
}: {
  mark: Marker;
  data: SceneData;
  state: SceneState;
  chosen: boolean;
}) {
  const p = { cx: mark.cx, cy: mark.cy };
  const d = data.dots[mark.members[0] as number] as SceneDot;
  const single = mark.members.length === 1;
  const shield = state.layers.shields && data.shields && d.shield === "on";
  return (
    <g {...targetOf(mark)} className="pointer-events-auto cursor-pointer">
      {single ? (
        <g data-glyph={shield ? "shield" : "house"}>
          <Member shield={shield} {...p} />
          {state.layers.kills && data.hasGains && <BandMark band={d.band} {...p} />}
        </g>
      ) : (
        <Group {...p} />
      )}
      {chosen && (
        <circle {...p} r={RING / 2 + 0.6} className="fill-none stroke-seal" strokeWidth={0.6} />
      )}
      <circle {...p} r={HIT / 2} className="fill-transparent" />
    </g>
  );
}

/** A single member's label: the name, kills and shield time, one line each. */
function Label({
  box,
  lines,
  i,
  chosen,
}: {
  box: Box;
  lines: string[];
  i: number;
  chosen: boolean;
}) {
  return (
    <span
      data-at={i}
      data-label=""
      className={`absolute cursor-pointer text-center text-xs leading-tight ${HALO} ${chosen ? "font-semibold" : ""}`}
      style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%` }}
    >
      {lines.map((line, n) => (
        <bdi key={n} translate="no" className="block truncate">
          {line}
        </bdi>
      ))}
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
  const isChosen = (m: Marker) => at !== null && m.members.includes(at);
  const lines = marks.map((m) =>
    m.members.length === 1
      ? linesOf(data.dots[m.members[0] as number] as SceneDot, data, state.layers)
      : [],
  );
  const boxes = labelsOf(lines, marks, castle, marks.findIndex(isChosen));
  return (
    <>
      <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full">
        <g data-castle="">
          <CastleGlyph {...castle} size={CASTLE} className="text-ink/60" />
        </g>
        {data.clusters.map((c, i) => (
          <circle
            key={i}
            {...to(c.x, c.y)}
            r={3.2}
            className="fill-ink/15 stroke-ink/40"
            strokeWidth={0.4}
          />
        ))}
        {marks.map((m) => (
          <MarkGlyph key={m.members[0]} mark={m} chosen={isChosen(m)} {...{ data, state }} />
        ))}
      </svg>
      <Clusters data={data} at={to} />
      {marks.map((m, n) => {
        const box = boxes[n];
        const i = m.members[0] as number;
        if (m.members.length > 1)
          return (
            <span
              key={i}
              className="pointer-events-none absolute -translate-x-1/2 text-xs leading-none font-semibold tabular-nums"
              style={{ left: `${m.cx}%`, top: `${m.cy + 0.6}%` }}
            >
              {m.members.length}
            </span>
          );
        return box && <Label key={i} box={box} lines={lines[n] ?? []} i={i} chosen={isChosen(m)} />;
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
      className="relative mt-2 aspect-square w-full max-w-md touch-pan-y overflow-hidden border border-rule select-none"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClickCapture={(e) => {
        // The click that ends a drag is not a tap: neither the sheet nor the readout picks it up.
        if (drag.current?.moved) e.stopPropagation();
        drag.current = null;
      }}
      onClick={(e) => {
        const el = (e.target as Element).closest<HTMLElement | SVGElement>(
          "[data-at], [data-group]",
        );
        if (!el) return;
        const { at, group } = el.dataset;
        if (group) dispatch({ type: "group", members: group.split(",").map(Number) });
        else dispatch({ type: "pick", i: Number(at) });
      }}
    >
      <Field data={data} state={state} />
    </div>
  );
}

/** Says when the filters leave nobody on the map, with the way to clear them. */
function NoMatch({ data, words, state, dispatch }: Props) {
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

/** The scene for a given state: what the client component draws, and what tests render. */
export function SceneView(props: Props) {
  const { data, words, state, dispatch } = props;
  return (
    <>
      <Controls {...props} />
      <Chips {...props} />
      <NoMatch {...props} />
      <div className="mt-2 gap-x-4 sm:flex sm:items-start">
        <p data-note="" className="text-body-sm font-medium sm:order-last sm:mt-2 sm:flex-1">
          {words.note}
        </p>
        <div className="w-full max-w-md">
          <Plot data={data} state={state} dispatch={dispatch} />
          <p className="mt-1 text-body-sm text-ink/80 tabular-nums">
            {fill(words.axes, edgesOf(frameIn(state.view, data)))}
          </p>
        </div>
      </div>
      <ScenePick {...props} />
    </>
  );
}

export function KvkMapScene({ data, words }: { data: SceneData; words: SceneWords }) {
  const [state, dispatch] = useReducer(
    (s: SceneState, a: SceneAction) => sceneStep(data, s, a),
    START,
  );
  return <SceneView data={data} words={words} state={state} dispatch={dispatch} />;
}
