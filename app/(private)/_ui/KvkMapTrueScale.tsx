"use client";

// The officers' KvK map at true scale (issue 928, map A2; behind the `kvk-map-a2` flag, else KvkMapScene.tsx),
// drawn as the approved "engraved" prototype of 2026-11-29 (D163 amendment 2026-11-30f): the framed 1–1000
// sheet with its rulers, scale bar and the castle's tabs (KvkMapFrame.tsx), the mud, the castle and its
// turrets as symbols zoomed out and at their footprint up close, each member as an engraved building with its
// kills plate and, up close, its 3 × 3 ground, groups as numbered rings, other alliances as dotted marks, and
// names in boxed tags (KvkMapMarks.tsx). Gestures are d3-zoom's (D175, useMapView.ts): a mouse drag pans, Ctrl
// or ⌘ with the wheel (a trackpad pinch) zooms, two fingers pan and pinch; one finger and a plain wheel scroll
// the page. Tapping a group glides in on it, and where no closer view parts it, its list opens. Fit shows
// most members: arrows at the edge count the rest, and "Show everyone" frames them all. Back returns to the
// views before. Off the plot, the castle has a dial at the edge and a line above the controls in map views
// (D163 amendment 2026-11-30b). The plot is aria-hidden ("In this view", the readout, the lists and the sheet
// say the same) and, with the sheet, inside ph-no-capture; nothing of the view goes to the address, storage,
// logs or analytics. The readout's member is followed from reading to reading (KvkMapFollow.tsx, issue 1044).
// Expand gives the map and its readout the whole window (MapExpand.tsx). The war room's scene (`room`, D187)
// has the game's cities under its marks, as the planner draws them, with its planned cities (RoomCityLayer.tsx).
import {
  useId,
  useReducer,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type RefObject,
} from "react";

import { useReadoutAt, useReadoutGo } from "@/app/_ui/charts/Readout";
import { fill, plural } from "@/lib/words";

import { Caret } from "./InsightsSets";
import { marksOf, openedAt, othersAt } from "./kvk-map-marks";
import {
  castleAway,
  edgesIn,
  fitAllOf,
  fitOf,
  foundAt,
  zoomOf,
  type Camera,
  type TurretName,
} from "./kvk-map-true-scale";
import {
  everyone,
  groupOf,
  sceneStep,
  START,
  type Marker,
  type SceneAction,
  type SceneData,
  type SceneState,
} from "./kvk-map-view";
import { Controls, Filters, ScenePick, type Props, type SceneWords } from "./KvkMapControls";
import { FollowLine, Followed, useFollow, type Follow } from "./KvkMapFollow";
import { MapFrame } from "./KvkMapFrame";
import { FitMost, InView } from "./KvkMapInView";
import { Field, PastEdge, tagsOf, type Ctx, type Tags } from "./KvkMapMarks";
import { NoMatch, tapOn } from "./KvkMapScene";
import { useMapPick } from "./MapPick";
import { RoomCityLayer } from "./RoomCityLayer";
import { useView, type View } from "./useMapView";

/** A tap on the plot: a turret names itself; the castle's dial goes to it; an arrow at the edge frames
 * everyone; else a member or a group (`tapOn`). Returns the turret tapped, or null. */
function tapAt(target: EventTarget, dispatch: Dispatch<SceneAction>): TurretName | null {
  const el = target as Element;
  const turret = el.closest<SVGElement>("[data-turret]")?.dataset.turret;
  if (turret) return turret as TurretName;
  if (el.closest("[data-castle-go]")) dispatch({ type: "castle" });
  else if (el.closest("[data-past-edge]")) dispatch({ type: "all" });
  else tapOn(target, dispatch);
  return null;
}

/** "Castle: 3 map views away" while it is off the plot. Its room is always kept, so the map never moves when
 * the castle comes into view. */
function CastleLine({ data, words, view }: Pick<Props, "data" | "words"> & { view: View | null }) {
  const away = view && castleAway(view.cam, view.size, data.castle);
  return (
    <p data-castle-line="" className="mt-2 min-h-lh text-body-sm font-medium tabular-nums">
      {away && fill(plural(away.views, words.castleViews, words.locale), { n: away.views })}
    </p>
  );
}

/** The marks' tags at the view, round the readout's chosen member, with the other alliances spaced from the
 * marks (issue 1081): one computation for the plot and the line under it. */
function useTags(data: SceneData, state: SceneState, view: View | null, marks: Marker[]) {
  const at = useReadoutAt();
  const isChosen = (m: Marker) => at !== null && m.members.includes(at);
  const ctx: Ctx | null = view && {
    data: { ...data, clusters: othersAt(data.clusters, marks, view.cam, view.size) },
    state,
    view,
    marks,
    isChosen,
  };
  return { ctx, tags: ctx && tagsOf(ctx) };
}

/** "Other alliances in view: BRK 88, TIN 91": those on the plot with no room for "TAG · n". The desk's
 * maps and the planner's (issue 1093). */
export function Others({ tags, text }: { tags: Tags | null; text: string }) {
  const list = tags?.unlabelled ?? [];
  if (list.length === 0) return null;
  return (
    <p data-others="" className="mt-1 text-body-sm tabular-nums">
      {fill(text, { list: list.map((c) => `${c.tag} ${c.count}`).join(", ") })}
    </p>
  );
}

/** What +, − and Fit can do at the view; nothing before the plot is measured. */
const zoomNow = (data: SceneData, view: View | null) =>
  view
    ? zoomOf(view.cam, fitOf(data, view.size), view.size)
    : { fit: true, canIn: false, canOut: false };

/** The scene at a view: what the client component draws, and what tests render. `view` is null until the
 * plot is measured; `plot` is where d3-zoom listens. */
export function TrueSceneView({
  notice = null,
  view,
  plot,
  follow,
  canBack = false,
  ...props
}: Props & {
  notice?: string | null;
  view: View | null;
  plot?: RefObject<HTMLDivElement | null>;
  /** The chosen member's trail and older place (issue 1044). */
  follow?: Follow | undefined;
  canBack?: boolean;
}) {
  const { data, words, state, dispatch } = props;
  const [named, setNamed] = useState<TurretName | null>(null);
  const marks = view ? marksOf(data, view.cam, view.size, state.filters) : [];
  const zoom = { ...zoomNow(data, view), canBack };
  const full = { ...props, zoom, marks };
  const parts = { data, words, dispatch };
  const { ctx, tags } = useTags(data, state, view, marks);
  const axes = useId();
  return (
    <div data-true-scale="">
      {/* One line always in view; the full note behind it (review of 2026-11-30, item 11). The foot of the
          map says it again, and the member's sheet has the full note. */}
      <details data-note="" className="group/set text-body-sm leading-snug">
        <summary className="tint-button flex min-h-11 cursor-pointer list-none items-center font-semibold [&::-webkit-details-marker]:hidden">
          {words.a2.noteShort}
          <Caret />
        </summary>
        <p className="font-medium">{words.note}</p>
      </details>
      <CastleLine data={data} words={words} view={view} />
      <Controls {...full} />
      <FollowLine follow={follow} />
      <MapFrame
        view={view}
        castle={data.castle}
        words={words.a2.frame}
        plot={plot}
        attrs={{
          "data-level": zoom.fit ? "fit" : "city",
          role: "group",
          tabIndex: 0,
          "aria-label": words.a2.plot,
          "aria-describedby": axes,
          className: "outline-none",
          onClick: (e: { target: EventTarget }) => setNamed(tapAt(e.target, dispatch)),
          onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => keyOn(e, dispatch),
        }}
        strip={<Mine data={data} words={words} dispatch={dispatch} />}
      >
        <RoomCityLayer view={view} room={data.room} areas={data.clusters} />
        {ctx && tags && <Field {...{ ctx, tags, words, follow, named }} />}
        {view && zoom.fit && <PastEdge data={data} view={view} />}
      </MapFrame>
      {view && <FitMost {...parts} view={view} />}
      <Others tags={tags} text={words.a2.others} />
      <NoMatch {...props} />
      <p id={axes} className="sr-only">
        {view && fill(words.axes, edgesIn(view.cam, view.size))}
      </p>
      <p role="status" className="text-body-sm font-medium">
        {notice}
      </p>
      {view && <InView {...parts} marks={marks} size={view.size} />}
      <Filters {...full} />
      <ScenePick {...full} />
    </div>
  );
}

/** The plot's keys, as the prototype's: arrows move the map, + and − zoom, 0 is Fit. */
const KEYS: Record<string, SceneAction> = {
  ArrowLeft: { type: "pan", dx: 60, dy: 0 },
  ArrowRight: { type: "pan", dx: -60, dy: 0 },
  ArrowUp: { type: "pan", dx: 0, dy: 60 },
  ArrowDown: { type: "pan", dx: 0, dy: -60 },
  "+": { type: "in" },
  "=": { type: "in" },
  "-": { type: "out" },
  "0": { type: "fit" },
};

function keyOn(e: KeyboardEvent<HTMLDivElement>, dispatch: Dispatch<SceneAction>) {
  const a = KEYS[e.key];
  if (!a || e.ctrlKey || e.metaKey || e.altKey || e.target !== e.currentTarget) return;
  e.preventDefault();
  dispatch(a);
}

/** Under the plot while a member is chosen (a tap, Find or ‹ ›): their name and kills, and Details, which
 * opens their sheet. So the first pick never covers the map (review of 2026-11-30, item 6). */
function Mine({ data, words, dispatch }: Pick<Props, "data" | "words" | "dispatch">) {
  const at = useReadoutAt();
  const m = at === null ? undefined : everyone(data)[at];
  if (at === null || !m) return null;
  return (
    <div
      data-mine=""
      className="flex items-center gap-2 border-t border-ink bg-plum ps-2 text-xs leading-tight font-semibold text-paper tabular-nums"
    >
      <p className="m-0 min-w-0 flex-1 truncate">
        <bdi translate="no">{m.name}</bdi>
        {m.kills && ` · ${m.kills}`}
      </p>
      <button
        type="button"
        className="inline-flex min-h-11 items-center px-3 underline underline-offset-2"
        onClick={() => dispatch({ type: "details", i: at })}
      >
        {words.a2.details}
      </button>
    </div>
  );
}

/** Where a move of the view goes, or null for a step that is not a move here. */
function moveOf(a: SceneAction, data: SceneData, view: View, state: SceneState): Camera | null {
  const { size, cam } = view;
  switch (a.type) {
    case "fit":
      return fitOf(data, size);
    case "all":
      return fitAllOf(data, size);
    case "castle": {
      // Close enough to see what is round it (about 300 tiles across), no closer than the view already was,
      // nor wider than Fit.
      const s = Math.max(fitOf(data, size).s, Math.min(cam.s, Math.min(size.w, size.h) / 300));
      return { cx: data.castle.x, cy: data.castle.y, s };
    }
    case "group":
      return a.list ? null : openedAt(data, a.members, cam, size, state.filters);
    case "find": {
      const d = data.dots[a.i];
      return d ? foundAt(d, size) : null;
    }
    case "pan":
      return { cx: cam.cx - a.dx / cam.s, cy: cam.cy + a.dy / cam.s, s: cam.s };
    default:
      return null;
  }
}

/** The scene's step after an action, or null: a pick or Find only chooses the member (the readout and the
 * strip) and closes any list; Details opens their sheet; a move needs none. */
function stepOf(a: SceneAction, moved: boolean): SceneAction | null {
  if (a.type === "pick" || a.type === "find") return { type: "close" };
  if (a.type === "details") return { type: "pick", i: a.i };
  return moved ? null : a;
}

export function KvkMapTrueScale(props: {
  data: SceneData;
  words: SceneWords;
  notice: string | null;
}) {
  const { data, words, notice } = props;
  const [state, step] = useReducer((s: SceneState, a: SceneAction) => sceneStep(data, s, a), START);
  const { plot, view, go, jump, by, back, canBack } = useView(data);
  const close = () => step({ type: "close" });
  const { follow, host, shared } = useFollow(data, words, { view, go, plot, close });
  // The view is d3-zoom's: the buttons, the keys, Find and a group's tap move it there; everything else is
  // the scene's step. A pick or Find only chooses the member (the readout and the strip); Details opens their
  // sheet; a group that glides open needs no list.
  const dispatch = (a: SceneAction) => {
    if (a.type === "back") return back();
    if (a.type === "in" || a.type === "out") return void by(a.type === "in" ? 2 : 0.5);
    const to = view && moveOf(a, data, view, state);
    // A key's pan follows the key at once; every other move glides.
    if (to) (a.type === "pan" ? go : jump)(to);
    const next = stepOf(a, Boolean(to));
    if (next) step(next);
  };
  // A name tapped in a list on the page (MapPick.tsx) is chosen as Find chooses it, and the map comes into view.
  const choose = useReadoutGo();
  useMapPick((uid) => {
    const i = everyone(data).findIndex((m) => m.uid === uid);
    if (i < 0) return;
    plot.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    dispatch({ type: "find", i });
    choose(i);
  });
  const marks = view ? marksOf(data, view.cam, view.size, state.filters) : [];
  // A group that no longer holds is forgotten, so its list never opens again by itself.
  if (view && state.group && !groupOf(data, state, marks)) step({ type: "close" });
  return (
    <Followed host={host} shared={shared}>
      <TrueSceneView {...{ data, words, notice, state, dispatch, view, plot, follow, canBack }} />
    </Followed>
  );
}
