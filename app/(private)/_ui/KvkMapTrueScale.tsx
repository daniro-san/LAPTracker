"use client";

// The officers' KvK map at true scale (issue 928, map A2; behind the `kvk-map-a2` flag, else KvkMapScene.tsx):
// the plot uses the card's whole width, its height held by the window, square on a phone. Places, the castle
// and its turrets are drawn at their footprint in tiles; marks, labels and tap targets keep the phone's pixel
// size. Gestures are d3-zoom's (D175): a mouse drag pans, Ctrl or ⌘ with the wheel (a trackpad pinch) zooms,
// two fingers pan and pinch; one finger and a plain wheel scroll the page, so it never gets stuck here. Fit,
// +, −, Find and Names are the same controls as the square map's. Off the plot, the castle has an arrow at
// the edge and a line above the controls in map views (D163 amendment 2026-11-30b); in view, two marks in
// strips below and left of the plot give its X and Y, explained under the plot, with how to zoom. The plot is aria-hidden
// (the readout, the lists and the sheet say the same) and, with the sheet, inside ph-no-capture; nothing of
// the view goes to the address, storage, logs or analytics. kvk-map-true-scale.ts holds the steps. The readout's
// member is followed from reading to reading and kept in view, with their trail and a tapped older place
// (KvkMapFollow.tsx, issue 1044). Expand, in the plot's corner, gives the map and its readout the whole
// window, where one finger moves the map (MapExpand.tsx, issue 1071).
import { select } from "d3-selection";
import { zoom, ZoomTransform, type D3ZoomEvent } from "d3-zoom";
import { useEffect, useReducer, useRef, useState, type RefObject } from "react";

import { useReadoutAt } from "@/app/_ui/charts/Readout";
import { fill, plural } from "@/lib/words";

import { HOUSE, RING } from "./kvk-map-art-size";
import {
  CASTLE_HALF,
  castleAway,
  castleTicks,
  clampCam,
  edgesIn,
  fitOf,
  foundAt,
  fromTransform,
  gestureOf,
  labelRoom,
  limitsOf,
  marksOf,
  projectIn,
  PX,
  sameView,
  toTransform,
  wheelOf,
  zoomOf,
  type Camera,
  type CastleAway,
  type Framed,
  type Size,
} from "./kvk-map-true-scale";
import {
  groupOf,
  labelsOf,
  linesOf,
  passes,
  placeOf,
  roomIn,
  sceneStep,
  START,
  type Box,
  type Marker,
  type SceneAction,
  type SceneData,
  type SceneDot,
  type SceneState,
} from "./kvk-map-view";
import {
  CastleArrow,
  CastleGround,
  CastleTick,
  Chosen,
  Cluster,
  Footprint,
  GridGround,
  GROUND,
  GroupCount,
} from "./KvkMapArt";
import { Controls, Filters, ScenePick, type Props, type SceneWords } from "./KvkMapControls";
import { FollowLayer, FollowLine, Followed, useFollow, type Follow } from "./KvkMapFollow";
import { Label, MarkGlyph, NoMatch, tapOn, targetOf } from "./KvkMapScene";
import { EXPANDED, ExpandButton } from "./MapExpand";

/** The plot's box: the card's width, square on a phone, 4:3 from 640, 16:9 from 1024, at most 72% of the
 * window's height; one finger and a plain wheel scroll the page. In the expanded layer (MapExpand.tsx) it
 * is the window's height less the lines above it, and one finger moves the map. The map planner's plot is
 * the same. */
export const PLOT = `relative aspect-square max-h-[72svh] min-h-[240px] w-full touch-pan-y overflow-hidden bg-ink/10 select-none sm:aspect-[4/3] lg:aspect-video group-data-[map-expanded]/expand:h-[calc(100dvh-10rem)] group-data-[map-expanded]/expand:max-h-none group-data-[map-expanded]/expand:touch-none ${GROUND}`;

/** A drag starts past this many pixels; a shorter move is a tap. */
const SLOP = 6;

type View = { size: Size; cam: Camera };

const asTransform = (cam: Camera, size: Size) => {
  const t = toTransform(cam, size);
  return new ZoomTransform(t.k, t.x, t.y);
};

/** A box in pixels as the share of the plot the labels' CSS places it by. */
const shareOf = (b: Box, { w, h }: Size) => ({
  x: (b.x / w) * 100,
  w: (b.w / w) * 100,
  y: (b.y / h) * 100,
  h: (b.h / h) * 100,
});

/** The ground, in tiles: the grid (the game's map; beyond it, the plot's grey is not), the castle with its
 * turrets and each shown member's footprint. */
function Ground({ data, state, view }: Pick<Props, "data" | "state"> & { view: View }) {
  const t = toTransform(view.cam, view.size);
  return (
    <svg className="pointer-events-none absolute inset-0 size-full">
      <g transform={`translate(${t.x} ${t.y}) scale(${t.k})`}>
        <GridGround />
        <CastleGround {...data.castle} />
        {data.dots.map(
          (d) => passes(d, state.filters, data) && <Footprint key={d.uid} x={d.x} y={d.y} />,
        )}
      </g>
    </svg>
  );
}

/** A drawing in plot units at a point in pixels, at the phone's size. */
const scaled = (p: { cx: number; cy: number }) => `translate(${p.cx} ${p.cy}) scale(${PX})`;

/** The castle's arrow, and "Castle" by it on the plot's side, inside the plot. */
function CastleMark({ away, size, word }: { away: CastleAway; size: Size; word: string }) {
  const box = {
    x: Math.min(Math.max(away.at.cx - 40, 2), size.w - 82),
    y: away.at.cy + (away.at.cy > size.h / 2 ? -36 : 16),
    w: 80,
    h: 20,
  };
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 size-full">
        <g data-castle-arrow="" transform={scaled(away.at)}>
          <CastleArrow cx={0} cy={0} angle={away.angle} />
        </g>
      </svg>
      <Label box={{ ...shareOf(box, size), ax: 0.5, ay: 0.5 }} lines={[word]} />
    </>
  );
}

type Ticks = ReturnType<typeof castleTicks>;

/** The strips below and left of the plot that hold the castle's X and Y marks, in pixels. */
const STRIP = 12;

/** The castle's X and Y marks, in the strips outside the plot, pointing at it. */
const CastleTicks = ({ ticks, size }: { ticks: Ticks; size: Size }) => (
  <svg
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 size-full overflow-visible"
  >
    {ticks?.across != null && (
      <g
        data-castle-tick="across"
        transform={scaled({ cx: STRIP + ticks.across, cy: size.h + STRIP - 1 })}
      >
        <CastleTick cx={0} cy={0} angle={0} />
      </g>
    )}
    {ticks?.down != null && (
      <g data-castle-tick="down" transform={scaled({ cx: 1, cy: ticks.down })}>
        <CastleTick cx={0} cy={0} angle={90} />
      </g>
    )}
  </svg>
);

/** Under the plot: what the castle's edge marks are, while one shows (its room kept, so the lines under it
 * don't move), and how to zoom. */
const UnderPlot = ({
  ticks,
  words,
  castle,
}: {
  ticks: Ticks;
  words: SceneWords;
  castle: SceneData["castle"];
}) => (
  <>
    <p data-castle-ticks="" className="mt-1 min-h-lh text-body-sm text-ink/80 tabular-nums">
      {ticks && (ticks.across ?? ticks.down) != null && fill(words.castleTicks, castle)}
    </p>
    {/* In the expanded layer its own hint says how the map moves there. */}
    <p className="text-body-sm text-ink/80 group-data-[map-expanded]/expand:hidden">
      {words.zoomHint}
    </p>
  </>
);

/** The marks again as targets, above the labels: a tap on a house is always that house. */
const Targets = ({ marks }: { marks: Marker[] }) => (
  <svg className="pointer-events-none absolute inset-0 size-full">
    {marks.map((m) => (
      <circle
        key={m.members[0]}
        cx={m.cx}
        cy={m.cy}
        r={(m.members.length === 1 ? HOUSE * 0.75 : RING / 2) * PX}
        {...targetOf(m)}
        className="pointer-events-auto cursor-pointer fill-transparent"
      />
    ))}
  </svg>
);

/** Everything on the plot at the view: the ground in tiles, then the marks, labels and targets in pixels. */
function Field({
  data,
  words,
  state,
  view,
  marks,
  follow,
}: Pick<Props, "data" | "words" | "state"> & {
  view: View;
  marks: Marker[];
  follow?: Follow | undefined;
}) {
  const at = useReadoutAt();
  const { size, cam } = view;
  const to = projectIn(cam, size);
  const castle = to(data.castle.x, data.castle.y);
  const away = castleAway(cam, size, data.castle);
  const clusters = data.clusters.map((c) => ({ ...to(c.x, c.y), label: c.label }));
  const isChosen = (m: Marker) => at !== null && m.members.includes(at);
  const firstOf = (m: Marker) => data.dots[m.members[0] as number] as SceneDot;
  const seen = (d: SceneDot) => state.layers.shields && data.shields && d.shield === "on";
  const kindOf = (m: Marker) =>
    m.members.length > 1 ? "group" : seen(firstOf(m)) ? "shield" : "house";
  const lines = [
    ...marks.map((m) => (m.members.length > 1 ? [] : linesOf(firstOf(m), data, state.layers))),
    ...clusters.map((c) => [c.label]),
  ];
  const places = [
    ...marks.map((m) => placeOf(m, kindOf(m), isChosen(m), PX)),
    ...clusters.map((c) => placeOf(c, "cluster", false, PX)),
  ];
  const castleBox = 2 * CASTLE_HALF * cam.s + 2 * PX;
  const room = roomIn(labelRoom(cam, size), PX, castleBox);
  const boxes = labelsOf(lines, places, castle, marks.findIndex(isChosen), room);
  return (
    <>
      <Ground {...{ data, state, view }} />
      <FollowLayer follow={follow} at={data.readingIndex} to={to} s={cam.s} />
      <svg className="pointer-events-none absolute inset-0 size-full">
        {clusters.map((c, i) => (
          <g key={i} data-cluster="" transform={scaled(c)}>
            <Cluster cx={0} cy={0} />
          </g>
        ))}
        {marks.map((m) => (
          <g key={m.members[0]} transform={scaled(m)}>
            <MarkGlyph mark={{ ...m, cx: 0, cy: 0 }} chosen={false} {...{ data, state }} />
            {isChosen(m) && (
              <g data-selected="">
                <Chosen cx={0} cy={0} />
              </g>
            )}
          </g>
        ))}
      </svg>
      {away && <CastleMark away={away} size={size} word={words.castle} />}
      {marks.map(
        (m) =>
          m.members.length > 1 && (
            <GroupCount
              key={m.members[0]}
              cx={(m.cx / size.w) * 100}
              cy={(m.cy / size.h) * 100}
              n={m.members.length}
            />
          ),
      )}
      {boxes.map((box, n) => {
        const mark = marks[n];
        const on = mark ? { at: mark.members[0] as number, chosen: isChosen(mark) } : {};
        return (
          box && (
            <Label key={n} box={{ ...box, ...shareOf(box, size) }} lines={lines[n] ?? []} {...on} />
          )
        );
      })}
      <Targets marks={marks} />
    </>
  );
}

/** The scene at a view: what the client component draws, and what tests render. `view` is null until the
 * plot is measured; `plot` is where d3-zoom listens. */
export function TrueSceneView({
  notice = null,
  view,
  plot,
  follow,
  ...props
}: Props & {
  notice?: string | null;
  view: View | null;
  plot?: RefObject<HTMLDivElement | null>;
  /** The chosen member's trail and older place (issue 1044). */
  follow?: Follow | undefined;
}) {
  const { data, words, state, dispatch } = props;
  const marks = view ? marksOf(data, view.cam, view.size, state.filters) : [];
  const zoom = view
    ? zoomOf(view.cam, fitOf(data, view.size), view.size)
    : { fit: true, canIn: false, canOut: false };
  const away = view && castleAway(view.cam, view.size, data.castle);
  const full = { ...props, zoom, marks };
  return (
    <div data-true-scale="">
      <p data-note="" className="text-body-sm leading-snug font-medium">
        {words.note}
      </p>
      {/* Its room is always kept, so the map never moves when the castle comes into view. */}
      <p data-castle-line="" className="mt-2 min-h-lh text-body-sm font-medium tabular-nums">
        {away && fill(plural(away.views, words.castleViews, words.locale), { n: away.views })}
      </p>
      <Controls {...full} />
      <FollowLine follow={follow} />
      {/* The strips below and left of the plot hold the castle's X and Y marks. */}
      <div className="relative mt-1" style={{ paddingLeft: STRIP, paddingBottom: STRIP }}>
        <div
          ref={plot}
          aria-hidden="true"
          data-level={zoom.fit ? "fit" : "city"}
          className={PLOT}
          onClick={(e) => tapOn(e.target, dispatch)}
        >
          {view && <Field {...{ data, words, state, view, marks, follow }} />}
        </div>
        <ExpandButton />
        {view && (
          <CastleTicks ticks={castleTicks(view.cam, view.size, data.castle)} size={view.size} />
        )}
      </div>
      <UnderPlot
        ticks={view && castleTicks(view.cam, view.size, data.castle)}
        {...{ words }}
        castle={data.castle}
      />
      <NoMatch {...props} />
      <p className="mt-1 text-body-sm text-ink/80 tabular-nums">
        {view && fill(words.axes, edgesIn(view.cam, view.size))}
      </p>
      <p role="status" className="text-body-sm font-medium">
        {notice}
      </p>
      <Filters {...full} />
      <ScenePick {...full} />
    </div>
  );
}

/**
 * d3-zoom on the plot, and the view it reports. The plot's size is measured; a new size keeps the view's
 * centre and scale (inside the limits), or Fit's when the view was Fit. `clampCam` is d3-zoom's constrain too,
 * so a gesture, a button and a resize follow one rule. The map planner (MapPlanMap.tsx) uses it too, with its
 * plan's spots as the places Fit frames.
 */
export function useView(data: Framed) {
  const plot = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View | null>(null);
  const live = useRef<{ view: View | null; data: Framed }>({ view: null, data });
  const [behaviour] = useState(() => zoom<HTMLDivElement, unknown>());
  const go = (cam: Camera) => {
    const el = plot.current;
    const size = live.current.view?.size;
    if (el && size) behaviour.transform(select(el), asTransform(clampCam(cam, size), size));
  };
  useEffect(() => {
    const el = plot.current;
    if (!el) return;
    const sel = select(el);
    let size: Size | null = null;
    behaviour
      .filter((e: Event) => gestureOf(e, el.closest(EXPANDED) !== null))
      .wheelDelta(wheelOf)
      .clickDistance(SLOP)
      .constrain((t) => (size ? asTransform(clampCam(fromTransform(t, size), size), size) : t))
      .on("zoom", (e: D3ZoomEvent<HTMLDivElement, unknown>) => {
        if (!size) return;
        const next = { size, cam: fromTransform(e.transform, size) };
        live.current.view = next;
        setView(next);
      });
    sel.call(behaviour).on("dblclick.zoom", null);
    // d3-zoom leaves a Ctrl or ⌘ wheel at a zoom limit uncancelled, and the browser then zooms the page.
    const keep = (e: WheelEvent) => void (gestureOf(e) && e.preventDefault());
    el.addEventListener("wheel", keep, { passive: false });
    const watch = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const next = { w: entry.contentRect.width, h: entry.contentRect.height };
      if (next.w === 0 || next.h === 0) return;
      const was = live.current.view;
      const fitted = !was || sameView(was.cam, fitOf(live.current.data, was.size), was.size);
      size = next;
      const { min, max } = limitsOf(next);
      behaviour.scaleExtent([min, max]).extent([
        [0, 0],
        [next.w, next.h],
      ]);
      const cam = fitted ? fitOf(live.current.data, next) : clampCam(was.cam, next);
      behaviour.transform(sel, asTransform(cam, next));
    });
    watch.observe(el);
    return () => {
      watch.disconnect();
      sel.on(".zoom", null);
      el.removeEventListener("wheel", keep);
    };
  }, [behaviour]);
  // Another reading: a view at Fit stays at Fit, for the new places.
  useEffect(() => {
    const { view: was, data: before } = live.current;
    live.current.data = data;
    if (was && before !== data && sameView(was.cam, fitOf(before, was.size), was.size))
      go(fitOf(data, was.size));
  });
  return {
    plot,
    view,
    go,
    by: (k: number) => plot.current && behaviour.scaleBy(select(plot.current), k),
  };
}

export function KvkMapTrueScale(props: {
  data: SceneData;
  words: SceneWords;
  notice: string | null;
}) {
  const { data, words, notice } = props;
  const [state, step] = useReducer((s: SceneState, a: SceneAction) => sceneStep(data, s, a), START);
  const { plot, view, go, by } = useView(data);
  const close = () => step({ type: "close" });
  const { follow, host, shared } = useFollow(data, words, { view, go, plot, close });
  // The view is d3-zoom's: the buttons and Find move it there; everything else is the scene's step.
  const dispatch = (a: SceneAction) => {
    if (a.type === "fit" && view) return go(fitOf(data, view.size));
    if (a.type === "in" || a.type === "out") return void by(a.type === "in" ? 2 : 0.5);
    const d = a.type === "find" ? data.dots[a.i] : undefined;
    if (d && view) go(foundAt(d, view.size));
    step(a);
  };
  const marks = view ? marksOf(data, view.cam, view.size, state.filters) : [];
  // A group that no longer holds is forgotten, so its list never opens again by itself.
  if (view && state.group && !groupOf(data, state, marks)) step({ type: "close" });
  return (
    <Followed host={host} shared={shared}>
      <TrueSceneView {...{ data, words, notice, state, dispatch, view, plot, follow }} />
    </Followed>
  );
}
