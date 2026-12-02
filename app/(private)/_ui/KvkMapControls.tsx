"use client";

// The KvK map scene's controls (issue 817; D163 amendment 2026-11-28f): Fit, +, −, Find and
// Names in one row (each 44 px) over the map, the other layers and the filters under it, the list to choose from in a tapped group, and a member's sheet: what
// a place and a time are, in it too, since it covers the note on a phone, their facts, their timeline (read when the sheet opens, for that member only) and
// the member card's link. Find also moves the readout to its member, and says why one has no marker. Nothing
// is hover-only; every word comes from the server. The timeline itself is KvkMapTimeline.tsx.
import { useState, type ButtonHTMLAttributes, type Dispatch, type ReactNode } from "react";

import { useReadoutGo } from "@/app/_ui/charts/Readout";
import { chip } from "@/lib/brand/components/controls";
import { Sheet, type SheetWords } from "@/lib/brand/components/Sheet";
import type { MudWords } from "@/lib/kvk-mud";
import { fill } from "@/lib/words";

import type { Notice } from "./kvk-map-live";
import {
  canZoomIn,
  everyone,
  findOf,
  groupOf,
  type Layers,
  type Mark,
  type Marker,
  type SceneAction,
  type SceneData,
  type SceneState,
  type Shield,
} from "./kvk-map-view";
import type { FrameWords } from "./KvkMapFrame";
import { MemberTimeline } from "./KvkMapTimeline";
import type { ExpandWords } from "./MapExpand";
import { Toggle } from "./MapToggle";

export const BUTTON_LOOK =
  "tint-button inline-flex min-h-11 min-w-11 items-center justify-center text-body-sm font-semibold disabled:opacity-40";
const BUTTON = `${BUTTON_LOOK} px-2`;

export interface SceneWords {
  /** What a last known place is and is not: always beside the plot, and in a member's sheet, which covers
   * it on a phone. */
  note: string;
  /** The sheet's and the timeline's times are not the places'. */
  times: string;
  /** Under the plot once a check changed the open reading's map (`noticeOf`). */
  notices: Record<Notice, string>;
  fit: string;
  zoomIn: string;
  zoomOut: string;
  find: string;
  findLabel: string;
  findNone: string;
  /** "Map squares: X {x1} to {x2}, Y {y1} to {y2}." */
  axes: string;
  /** The true-scale plot's castle arrow, and its line in map views, by `plural` in `locale`. */
  castle: string;
  castleViews: { one: string; other: string };
  /** How to zoom the true-scale plot. */
  zoomHint: string;
  /** The fold under the map with how to use it (issue 913): its head, and Fit's and a tap's line. */
  how: { head: string; tap: string };
  /** The engraved true-scale plot's own legend rows (issues 928 and 1044). */
  legend: Record<
    | "footprint"
    | "beyond"
    | "trail"
    | "ghost"
    | "castle"
    | "group"
    | "other"
    | "mud"
    | "dial"
    | "edge"
    | "sheet"
    | "hidden"
    | "callout"
    | "sheetHead",
    string
  >;
  /** The true-scale plot's older place (issue 1044): its line, its tag on the plot, how to hide it, how a
   * place is written and the line that says a place can be tapped. */
  ghost: Record<"label" | "tag" | "hide" | "place" | "tap", string>;
  /** A place's distance from the mud, in words. */
  mud: MudWords;
  locale: string;
  layers: Record<keyof Layers, string>;
  filters: string;
  filterNone: string;
  filterClear: string;
  bandHead: string;
  shieldHead: string;
  bands: Record<Mark, string>;
  shields: Record<Shield, string>;
  /** "{n} members close together on the map" */
  group: string;
  card: string;
  timeline: Record<
    | "head"
    | "reading"
    | "kills"
    | "might"
    | "note"
    | "places"
    | "placesNote"
    | "loading"
    | "failed"
    | "retry",
    string
  >;
  sheet: SheetWords;
  /** The true-scale plot's Expand (MapExpand.tsx). */
  expand: ExpandWords;
  /** The engraved true-scale map's own words (issue 928): the frame's warning and scale, Back, the view's
   * list, Fit to most, the mud's label and the turrets' names. */
  a2: A2Words;
}

export interface A2Words {
  frame: FrameWords;
  /** The one line over the map; the full note is behind it. */
  noteShort: string;
  /** The plot's label for a screen reader, and the strip's button that opens a member's sheet. */
  plot: string;
  details: string;
  /** "Other alliances in view: BRK 88, TIN 91": those with no room for a label on the plot. */
  others: string;
  back: string;
  view: { one: string; other: string };
  viewGroup: string;
  viewZoom: string;
  viewList: string;
  fitMost: string;
  fitAll: string;
  turrets: Record<"north" | "south" | "east" | "west", string>;
}

/** Whether the view is Fit's, and what +, − and, on the true-scale map, Back can still do. */
export interface ZoomNow {
  fit: boolean;
  canIn: boolean;
  canOut: boolean;
  canBack?: boolean;
}

export type Props = {
  data: SceneData;
  words: SceneWords;
  state: SceneState;
  dispatch: Dispatch<SceneAction>;
  /** The true-scale plot's (kvk-map-true-scale.ts): its view and marks are not in `state`. */
  zoom?: ZoomNow;
  marks?: Marker[];
};

/** Find: a field and the members whose name holds what was typed, each a 44 px button; one with no marker
 * says why. */
function Find({ data, words, dispatch }: Pick<Props, "data" | "words" | "dispatch">) {
  const [query, setQuery] = useState("");
  const members = everyone(data);
  const found = findOf(members, query);
  // The readout around the scene names the member Find picked, as a tap on its house does.
  const go = useReadoutGo();
  return (
    <div className="mt-2">
      <label className="block text-body-sm font-medium" htmlFor="kvk-map-find">
        {words.findLabel}
      </label>
      <input
        id="kvk-map-find"
        type="search"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="mt-1 min-h-11 w-full border border-rule bg-paper px-3"
      />
      {query.trim() !== "" && found.length === 0 && (
        <p className="mt-1 text-body-sm">{words.findNone}</p>
      )}
      <div className="mt-1 flex flex-wrap gap-2">
        {found.map((i) => {
          const m = members[i];
          return (
            m && (
              <button
                key={m.uid}
                type="button"
                className={chip()}
                onClick={() => {
                  dispatch({ type: "find", i });
                  go(i);
                }}
              >
                <bdi translate="no">{m.name}</bdi>
                {"why" in m && ` · ${m.why}`}
              </button>
            )
          );
        })}
      </div>
    </div>
  );
}

/** A layer's on/off chip; `dense` with less room on its sides and by its ✓, so Names stays in the true-scale row at
 * 360 px in every language (issue 913). */
function LayerChip(
  props: Pick<Props, "words" | "state" | "dispatch"> & { layer: keyof Layers; dense?: boolean },
) {
  const { words, state, dispatch, layer, dense = false } = props;
  return (
    <Toggle
      on={state.layers[layer]}
      data-layer={layer}
      className={`${chip(state.layers[layer])} ${dense ? "gap-0.5! px-1.5!" : ""}`}
      onClick={() => dispatch({ type: "layer", key: layer })}
    >
      {words.layers[layer]}
    </Toggle>
  );
}

/** The true-scale map's icons, 20 px in a 44 px button, as the approved prototype draws them. */
export const ICON = {
  /** A crosshair over a small castle: Fit centres the map on the castle, never Expand's corner brackets. */
  fit: "M10 1v3M10 16v3M1 10h3M16 10h3M3.8 10a6.2 6.2 0 1 0 12.4 0a6.2 6.2 0 1 0-12.4 0M7.4 12.4V9.2h1.1v.9h1V8.2h1v1.9h1v-.9h1.1v3.2Z",
  back: "M8 2.5L3 7.5l5 5M3.5 7.5H12a5 5 0 0 1 0 10h-2",
  find: "M13 13l4 4M8.5 3a5.5 5.5 0 1 0 0 11a5.5 5.5 0 0 0 0-11",
} as const;
const Icon = ({ d }: { d: string }) => (
  <svg
    viewBox="0 0 20 20"
    aria-hidden="true"
    className="size-5 fill-none stroke-current stroke-[1.8] [stroke-linecap:round] [stroke-linejoin:round]"
  >
    <path d={d} />
  </svg>
);

/** One control: on the true-scale map (`icons`) its icon, or its sign, with its name as the label; on the
 * square map its name as text, or its sign with the name as the label. The map planner's row uses the
 * true-scale map's (issue 1118). */
export function Control({
  icons,
  label,
  icon,
  children,
  ...rest
}: {
  icons: boolean;
  label: string;
  icon?: string;
  children?: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  const named = icons || children !== undefined;
  return (
    <button
      type="button"
      className={icons ? `${BUTTON_LOOK} px-0 text-xl aria-pressed:underline` : BUTTON}
      aria-label={named ? label : undefined}
      title={icons ? label : undefined}
      {...rest}
    >
      {icon && icons ? <Icon d={icon} /> : (children ?? label)}
    </button>
  );
}

/** The square map's zoom: its view is the scene's state. */
const squareZoom = (state: SceneState): ZoomNow => ({
  fit: state.view.level === "fit",
  canIn: canZoomIn(state.view),
  canOut: state.view.level !== "fit",
});

/** Fit, +, −, Find and Names: 44 px each, in one row where they fit. The true-scale map's row (`zoom` given)
 * is the approved prototype's: icons for Fit, Back, +, − and Find, and Names at the row's end, so it stays
 * one row at 360 px in every language (issue 928). */
export function Controls({ data, words, state, dispatch, zoom }: Props) {
  const [finding, setFinding] = useState(false);
  const icons = zoom !== undefined;
  const now = zoom ?? squareZoom(state);
  const sign = (s: string) => <span aria-hidden="true">{s}</span>;
  return (
    <>
      <div className={`mt-1 flex flex-wrap items-center ${icons ? "gap-px" : "gap-1"}`}>
        <Control
          icons={icons}
          label={words.fit}
          icon={ICON.fit}
          aria-pressed={now.fit}
          onClick={() => dispatch({ type: "fit" })}
        />
        {icons && (
          <Control
            icons
            label={words.a2.back}
            icon={ICON.back}
            disabled={!now.canBack}
            onClick={() => dispatch({ type: "back" })}
          />
        )}
        <Control
          icons={icons}
          label={words.zoomIn}
          disabled={!now.canIn}
          onClick={() => dispatch({ type: "in" })}
        >
          {sign("+")}
        </Control>
        <Control
          icons={icons}
          label={words.zoomOut}
          disabled={!now.canOut}
          onClick={() => dispatch({ type: "out" })}
        >
          {sign("−")}
        </Control>
        <Control
          icons={icons}
          label={words.find}
          icon={ICON.find}
          aria-expanded={finding}
          onClick={() => setFinding(!finding)}
        />
        <span className={icons ? "ms-auto" : ""}>
          <LayerChip layer="names" dense={icons} {...{ words, state, dispatch }} />
        </span>
      </div>
      {finding && <Find data={data} words={words} dispatch={dispatch} />}
    </>
  );
}

/** Under the map, behind Filters: the layers and filters of kills (once there are gains) and of shields
 * (before the war); nothing when the reading has neither. */
export function Filters({ data, words, state, dispatch }: Props) {
  const group = <T extends string>(
    head: string,
    type: "band" | "shield",
    values: T[],
    label: Record<T, string>,
  ) => (
    <fieldset className="mt-2">
      <legend className="mb-1 text-body-sm font-semibold">{head}</legend>
      <div className="flex flex-wrap gap-2">
        {values.map((v) => {
          const on = (state.filters[type] as string[]).includes(v);
          return (
            <Toggle
              key={v}
              on={on}
              className={chip(on)}
              onClick={() => dispatch({ type, value: v } as SceneAction)}
            >
              {label[v]}
            </Toggle>
          );
        })}
      </div>
    </fieldset>
  );
  if (!data.hasGains && !data.shields) return null;
  return (
    <details className="mt-1">
      <summary className="tint-button flex min-h-11 cursor-pointer items-center font-semibold text-plum">
        {words.filters}
      </summary>
      <div className="flex flex-wrap gap-2">
        {data.shields && <LayerChip layer="shields" {...{ words, state, dispatch }} />}
        {data.hasGains && <LayerChip layer="kills" {...{ words, state, dispatch }} />}
      </div>
      {data.hasGains &&
        group(words.bandHead, "band", ["more", "fewer", "none", "unknown"], words.bands)}
      {data.shields &&
        group(words.shieldHead, "shield", ["on", "not_seen", "unknown"], words.shields)}
    </details>
  );
}

/** A tapped group's members, in name order, each a 44 px button that opens their sheet. */
function GroupList(props: Pick<Props, "data" | "dispatch"> & { members: number[] }) {
  const { data, dispatch, members } = props;
  const go = useReadoutGo();
  return (
    <ul className="text-body-sm">
      {members.map((i) => {
        const m = data.dots[i];
        return (
          m && (
            <li key={m.uid} className="border-t border-rule first:border-t-0">
              <button
                type="button"
                className="tint-button flex min-h-11 w-full items-center justify-between gap-3 text-left font-semibold"
                onClick={() => {
                  dispatch({ type: "pick", i });
                  go(i);
                }}
              >
                <bdi translate="no">{m.name}</bdi>
                <span className="tabular-nums">{m.kills}</span>
              </button>
            </li>
          )
        );
      })}
    </ul>
  );
}

/** The sheet a tap opens: a member, or a group to choose one from. One dialog for both, so choosing a
 * member changes its content and leaves one step back to the map. */
export function ScenePick({ data, words, state, dispatch, marks }: Props) {
  const d = everyone(data).find((m) => m.uid === state.selected);
  const group = d ? null : groupOf(data, state, marks);
  if (!d && !group) return null;
  return (
    <Sheet
      labelledBy="kvk-map-sheet"
      title={d ? <bdi translate="no">{d.name}</bdi> : fill(words.group, { n: group?.length ?? 0 })}
      words={words.sheet}
      onCancel={() => dispatch({ type: "close" })}
    >
      <div className="ph-no-capture">
        {d ? (
          <>
            <p className="text-body-sm leading-snug font-medium">{words.note}</p>
            <p className="mt-2 text-body-sm font-semibold">{words.times}</p>
            <dl className="text-body-sm">
              {d.facts.map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-3 border-t border-rule py-2 first:border-t-0"
                >
                  <dt className="shrink-0 text-ink/80">{label}</dt>
                  <dd className="text-right font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <h3 className="mt-3 font-semibold">{words.timeline.head}</h3>
            <p className="text-body-sm font-semibold">{words.times}</p>
            <MemberTimeline key={d.uid} words={words} uid={d.uid} />
            <a
              href={d.href}
              className="mt-2 inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4"
            >
              {words.card}
            </a>
          </>
        ) : (
          <GroupList {...{ data, dispatch }} members={group ?? []} />
        )}
      </div>
    </Sheet>
  );
}
