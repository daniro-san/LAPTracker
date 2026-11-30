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
// Expand gives the map and its readout the whole window (MapExpand.tsx).
import { useReducer, useState, type Dispatch, type RefObject } from "react";

import { fill, plural } from "@/lib/words";

import {
  castleAway,
  edgesIn,
  fitAllOf,
  fitOf,
  foundAt,
  marksOf,
  openedAt,
  zoomOf,
  type Camera,
  type TurretName,
} from "./kvk-map-true-scale";
import {
  groupOf,
  sceneStep,
  START,
  type SceneAction,
  type SceneData,
  type SceneState,
} from "./kvk-map-view";
import { Controls, Filters, ScenePick, type Props, type SceneWords } from "./KvkMapControls";
import { FollowLine, Followed, useFollow, type Follow } from "./KvkMapFollow";
import { MapFrame } from "./KvkMapFrame";
import { FitMost, InView } from "./KvkMapInView";
import { Field, PastEdge } from "./KvkMapMarks";
import { NoMatch, tapOn } from "./KvkMapScene";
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
  return (
    <div data-true-scale="">
      <p data-note="" className="text-body-sm leading-snug font-medium">
        {words.note}
      </p>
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
          onClick: (e: { target: EventTarget }) => setNamed(tapAt(e.target, dispatch)),
        }}
      >
        {view && <Field {...{ data, words, state, view, marks, follow, named }} />}
        {view && zoom.fit && <PastEdge data={data} view={view} />}
      </MapFrame>
      {view && <FitMost {...parts} view={view} />}
      <p className="mt-1 text-body-sm text-ink/80 group-data-[map-expanded]/expand:hidden">
        {words.zoomHint}
      </p>
      <NoMatch {...props} />
      <p className="sr-only">{view && fill(words.axes, edgesIn(view.cam, view.size))}</p>
      <p role="status" className="text-body-sm font-medium">
        {notice}
      </p>
      {view && <InView {...parts} marks={marks} size={view.size} />}
      <Filters {...full} />
      <ScenePick {...full} />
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
    default:
      return null;
  }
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
  // The view is d3-zoom's: the buttons, Find and a group's tap move it there; everything else is the
  // scene's step. Find also picks its member; a group that glides open needs no list.
  const dispatch = (a: SceneAction) => {
    if (a.type === "back") return back();
    if (a.type === "in" || a.type === "out") return void by(a.type === "in" ? 2 : 0.5);
    const to = view && moveOf(a, data, view, state);
    if (to) jump(to);
    if (!to || a.type === "find") step(a);
  };
  const marks = view ? marksOf(data, view.cam, view.size, state.filters) : [];
  // A group that no longer holds is forgotten, so its list never opens again by itself.
  if (view && state.group && !groupOf(data, state, marks)) step({ type: "close" });
  return (
    <Followed host={host} shared={shared}>
      <TrueSceneView {...{ data, words, notice, state, dispatch, view, plot, follow, canBack }} />
    </Followed>
  );
}
