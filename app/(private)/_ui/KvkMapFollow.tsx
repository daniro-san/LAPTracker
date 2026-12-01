"use client";

// Following a member on the true-scale desk map (issue 1044; D163 amendment 2026-11-30d): the readout's chosen
// member stays chosen from reading to reading (`useChosen`) and in view (KvkMapTrueScale's `useView`), their
// timeline is asked for once the choice rests and shared with their sheet, their trail through this KvK's
// readings so far is drawn faintly under the marks, and a place tapped in their sheet's list is drawn
// see-through (GhostPlace) with its line over the plot. On screen only, inside the plot's ph-no-capture.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import { useReadoutAt } from "@/app/_ui/charts/Readout";
import type { TrailAt } from "@/lib/private/kvk-map-words";

import {
  GhostContext,
  GhostLine,
  GhostMark,
  ghostTag,
  type GhostWords,
  type PlaceAt,
} from "./GhostPlace";
import { HOUSE } from "./kvk-map-art-size";
import {
  fitOf,
  HALF,
  keptInView,
  PX,
  sameView,
  type Camera,
  type Size,
} from "./kvk-map-true-scale";
import { mapUsed } from "./kvk-map-used";
import { everyone, type SceneAbsent, type SceneData, type SceneDot } from "./kvk-map-view";
import type { SceneWords } from "./KvkMapControls";
import { SharedTimeline, useTimeline, type TimelineState } from "./KvkMapTimeline";

/** What the plot draws for the chosen member: their trail, an older place of theirs, and how to hide it. */
export interface Follow {
  trail: TrailAt[];
  ghost: PlaceAt | null;
  words: GhostWords;
  hide: () => void;
}

type To = (x: number, y: number) => { cx: number; cy: number };

type Chosen = SceneDot | SceneAbsent | null;

/** The chosen member's place at this reading, or null when they have none here. */
const placedOf = (m: Chosen) => (m && !("why" in m) ? m : null);

/** The readout's member, followed by uid from reading to reading (null while nobody is chosen), and their
 * place at this reading. */
function useChosen(data: SceneData) {
  const at = useReadoutAt();
  const chosen: Chosen = at === null ? null : (everyone(data)[at] ?? null);
  return { chosen, placed: placedOf(chosen) };
}

/** The trail up to the reading shown, in pixels: a faint line, a square at the first place, a see-through
 * dot per later one and a ring at this reading's. Its places' tags are `followTagsOf`'s, over the marks. */
function Trail({ points, at, to }: { points: TrailAt[]; at: number; to: To }) {
  const shown = points.filter((p) => p.i <= at).map((p) => ({ ...p, ...to(p.x, p.y) }));
  const now = shown.find((p) => p.i === at);
  if (shown.length === 0) return null;
  return (
    <>
      <svg data-trail="" className="pointer-events-none absolute inset-0 size-full">
        {/* It draws on from the first place when another reading or range is shown (`trail-draw`,
            app/globals.css). */}
        <polyline
          key={`${at} ${shown.length}`}
          points={shown.map((p) => `${p.cx},${p.cy}`).join(" ")}
          pathLength={1}
          className="trail-draw fill-none stroke-plum/50"
          strokeWidth={1.5}
        />
        {shown.map((p, n) =>
          n === 0 ? (
            <rect
              key={p.i}
              data-trail-start=""
              x={p.cx - 3.5}
              y={p.cy - 3.5}
              width={7}
              height={7}
              className="fill-plum/50"
            />
          ) : (
            <circle
              key={p.i}
              data-trail-dot=""
              cx={p.cx}
              cy={p.cy}
              r={3}
              className="fill-plum/60"
            />
          ),
        )}
        {now && (
          <circle
            data-trail-now=""
            cx={now.cx}
            cy={now.cy}
            r={7}
            className="fill-none stroke-plum"
            strokeWidth={1.5}
          />
        )}
      </svg>
    </>
  );
}

/** A tag the chosen member's places want on the plot, at a point in pixels: the older place shown
 * (`ghost`), the trail's newest place, and its older ones. `KvkMapMarks`' `FollowTags` places them. */
export interface WantedTag {
  key: string;
  cx: number;
  cy: number;
  lines: string[];
  kind: "ghost" | "newest" | "older";
}

/** The tags the chosen member's places want, in the order they are placed: the older place shown, then one
 * per run of the same place on the trail (at its newest time), newest first. None twice at one place. */
export function followTagsOf(follow: Follow | undefined, at: number, to: To): WantedTag[] {
  if (!follow) return [];
  const { ghost, words } = follow;
  const shown = follow.trail.filter((p) => p.i <= at);
  const runs = shown.filter((p, n) => {
    const next = shown[n + 1];
    return !next || next.x !== p.x || next.y !== p.y;
  });
  const tag = (p: PlaceAt, key: string, kind: WantedTag["kind"]) => ({
    key,
    ...to(p.x, p.y),
    lines: ghostTag(p, words),
    kind,
  });
  const stops = runs
    .reverse()
    .filter((p) => !ghost || ghost.x !== p.x || ghost.y !== p.y)
    .map((p, n) => tag(p, `t${p.i}`, n === 0 && p === shown.at(-1) ? "newest" : "older"));
  return ghost ? [tag(ghost, "ghost", "ghost"), ...stops] : stops;
}

/** The older place on the plot: the member's building, see-through, on its dashed ground (its footprint or
 * a house's size). Its tag is placed with the trail's (`followTagsOf`). */
function Older({ ghost, to, s }: { ghost: PlaceAt; to: To; s: number }) {
  const { cx, cy } = to(ghost.x, ghost.y);
  // At least half again a house's size, so its ground shows round the building at every zoom.
  const side = Math.max(2 * HALF * s, 1.5 * HOUSE * PX);
  return (
    <svg className="pointer-events-none absolute inset-0 size-full">
      <GhostMark cx={cx} cy={cy} side={side} unit={PX} />
    </svg>
  );
}

/** Under the marks: the chosen member's trail and their older place; nothing while nobody is followed. */
export function FollowLayer(props: { follow?: Follow | undefined; at: number; to: To; s: number }) {
  const { follow, at, to, s } = props;
  if (!follow) return null;
  return (
    <>
      <Trail points={follow.trail} at={at} to={to} />
      {follow.ghost && <Older ghost={follow.ghost} to={to} s={s} />}
    </>
  );
}

/** Over the plot: the older place's line and the button that hides it. */
export function FollowLine({ follow }: { follow?: Follow | undefined }) {
  if (!follow?.ghost) return null;
  return <GhostLine ghost={follow.ghost} words={follow.words} onHide={follow.hide} />;
}

/** A trail the scene carries, as a timeline that has come. */
function carried(trails: NonNullable<SceneData["trails"]>, uid: number | undefined): TimelineState {
  const data = uid === undefined ? null : (trails[uid] ?? null);
  return { data, shown: data !== null, loading: false, failed: false, retry: () => undefined };
}

/** The chosen member's timeline: the Now view carries every member's trail; the KvK map asks for it once the
 * choice rests. */
function useTrail(data: SceneData, uid: number | null): TimelineState {
  const asked = useTimeline(data.trails ? null : uid, 300);
  return data.trails ? carried(data.trails, uid ?? undefined) : asked;
}

/** The view and how to move it, from `useView`, and how to close the member's sheet. */
interface Mover {
  view: { size: Size; cam: Camera } | null;
  go: (cam: Camera) => void;
  plot: RefObject<HTMLDivElement | null>;
  close: () => void;
}

/**
 * Following the readout's member: on another reading, a view that is not Fit moves at the same zoom so their
 * new place stays on the plot (Fit stays Fit: `useView`). Their timeline is asked for once the choice rests
 * (‹ › through the names asks for none on the way) and shared with their sheet. A tap on a place in it shows
 * that older place: the sheet closes and the view moves so it and the member's newest place are both on the
 * plot. It goes when another member is chosen. A member followed counts as `follow_member` (issue 1064).
 */
export function useFollow(
  data: SceneData,
  sceneWords: SceneWords,
  { view, go, plot, close }: Mover,
) {
  const { chosen, placed } = useChosen(data);
  const following = chosen !== null;
  useEffect(() => {
    if (following) mapUsed("follow_member");
  }, [following]);
  const shown = useRef(data);
  useEffect(() => {
    const before = shown.current;
    shown.current = data;
    if (before === data || !view || !placed) return;
    if (sameView(view.cam, fitOf(before, view.size), view.size)) return;
    const kept = keptInView(view.cam, view.size, [placed]);
    if (kept) go(kept);
  });
  const timeline = useTrail(data, chosen?.uid ?? null);
  const [tapped, setTapped] = useState<(PlaceAt & { uid: number }) | null>(null);
  const words: GhostWords = { ...sceneWords.ghost, mud: sceneWords.mud };
  const show = (place: PlaceAt) => {
    if (chosen) setTapped({ ...place, uid: chosen.uid });
    close();
    const kept = view && keptInView(view.cam, view.size, placed ? [place, placed] : [place]);
    if (kept) go(kept);
    plot.current?.scrollIntoView({ block: "nearest" });
  };
  const follow: Follow = {
    trail: timeline.shown ? (timeline.data?.trail ?? []) : [],
    ghost: tapped && tapped.uid === chosen?.uid ? tapped : null,
    words,
    hide: () => setTapped(null),
  };
  const shared = chosen && { uid: chosen.uid, state: timeline };
  return { follow, host: { show, words }, shared };
}

/** What the map's parts share while a member is followed: their timeline and what a tap on a place does. */
export const Followed = ({
  host,
  shared,
  children,
}: Pick<ReturnType<typeof useFollow>, "host" | "shared"> & { children: ReactNode }) => (
  <SharedTimeline value={shared}>
    <GhostContext value={host}>{children}</GhostContext>
  </SharedTimeline>
);
