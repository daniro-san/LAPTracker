"use client";

// The KvK map scene's controls (issue 817; D163 amendment 2026-11-28f): Fit, +, −, Find and
// Names in one row (each 44 px) over the map, the other layers and the filters under it, the list to choose from in a tapped group, and a member's sheet: what
// a place and a time are, in it too, since it covers the note on a phone, their facts, their timeline (read when the sheet opens, for that member only) and
// the member card's link. Find also moves the readout to its member, and says why one has no marker. Nothing
// is hover-only; every word comes from the server.
import { createContext, use, useEffect, useEffectEvent, useState, type Dispatch } from "react";

import { useReadoutGo } from "@/app/_ui/charts/Readout";
import { chip } from "@/lib/brand/components/controls";
import { Sheet, type SheetWords } from "@/lib/brand/components/Sheet";
import { fill } from "@/lib/words";

import {
  askTimeline,
  type Notice,
  type TimelineAnswer,
  type TimelineData,
  type TimelineOf,
} from "./kvk-map-live";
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
import { TimelineTable } from "./KvkMapTimeline";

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
  /** The true-scale plot's line under it for the castle's X and Y marks, and how to zoom. */
  castleTicks: string;
  zoomHint: string;
  /** The true-scale plot's own legend rows: a place's footprint, the castle's square, the grey beyond the grid. */
  legend: { footprint: string; castleSquare: string; beyond: string };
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
}

/** Whether the view is Fit's, and what + and − can still do. */
export interface ZoomNow {
  fit: boolean;
  canIn: boolean;
  canOut: boolean;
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

/** A layer's on/off chip; `dense` with less room on its sides. */
function LayerChip(
  props: Pick<Props, "words" | "state" | "dispatch"> & { layer: keyof Layers; dense?: boolean },
) {
  const { words, state, dispatch, layer, dense = false } = props;
  return (
    <button
      type="button"
      aria-pressed={state.layers[layer]}
      data-layer={layer}
      className={`${chip(state.layers[layer])} ${dense ? "px-2!" : ""}`}
      onClick={() => dispatch({ type: "layer", key: layer })}
    >
      {words.layers[layer]}
    </button>
  );
}

/** Fit, +, −, Find and Names: 44 px each, in one row where they fit. The true-scale plot's row (`zoom`
 * given) is denser, so it stays one row at 360 px in English, Portuguese and French (issue 928). */
export function Controls({ data, words, state, dispatch, zoom }: Props) {
  const [finding, setFinding] = useState(false);
  const dense = zoom !== undefined;
  const button = dense ? `${BUTTON_LOOK} px-1.5` : BUTTON;
  const now = zoom ?? {
    fit: state.view.level === "fit",
    canIn: canZoomIn(state.view),
    canOut: state.view.level !== "fit",
  };
  return (
    <>
      <div className={`mt-1 flex flex-wrap items-center ${dense ? "gap-0.5" : "gap-1"}`}>
        <button
          type="button"
          className={button}
          aria-pressed={now.fit}
          onClick={() => dispatch({ type: "fit" })}
        >
          {words.fit}
        </button>
        <button
          type="button"
          className={button}
          aria-label={words.zoomIn}
          disabled={!now.canIn}
          onClick={() => dispatch({ type: "in" })}
        >
          <span aria-hidden="true">+</span>
        </button>
        <button
          type="button"
          className={button}
          aria-label={words.zoomOut}
          disabled={!now.canOut}
          onClick={() => dispatch({ type: "out" })}
        >
          <span aria-hidden="true">−</span>
        </button>
        <button
          type="button"
          className={button}
          aria-expanded={finding}
          onClick={() => setFinding(!finding)}
        >
          {words.find}
        </button>
        <LayerChip layer="names" dense={dense} {...{ words, state, dispatch }} />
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
            <button
              key={v}
              type="button"
              aria-pressed={on}
              className={chip(on)}
              onClick={() => dispatch({ type, value: v } as SceneAction)}
            >
              {label[v]}
            </button>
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

/** Where a timeline comes from: the card's own readings, and its check for when they changed. */
export interface TimelineSource extends TimelineOf {
  check: () => void;
  checking: boolean;
}
export const TimelineContext = createContext<TimelineSource>({
  url: "",
  event: 0,
  version: "",
  check: () => undefined,
  checking: false,
});

/** The rows, or what is said over the room the old ones keep. */
function TimelineView(props: {
  words: SceneWords["timeline"];
  data: TimelineData | null;
  shown: boolean;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  const { words, data, shown, loading, failed, onRetry } = props;
  return (
    <div className="grid">
      {!shown && (
        <p
          role="status"
          className="sticky top-20 col-start-1 row-start-1 mt-1 self-start text-body-sm"
        >
          {loading ? words.loading : words.failed}{" "}
          {failed && (
            <button
              type="button"
              className="tint-button inline-flex min-h-11 items-center px-2 font-semibold underline"
              onClick={onRetry}
            >
              {words.retry}
            </button>
          )}
        </p>
      )}
      {data && (
        <div className={`col-start-1 row-start-1 ${shown ? "" : "invisible"}`}>
          <TimelineTable data={data} words={words} />
        </div>
      )}
    </div>
  );
}

/** The newest answer, and the newest data, which only keeps its room while other data is asked for. */
type Timeline = { key: string; answer: TimelineAnswer; data: TimelineData | null };

const isData = (answer: TimelineAnswer | undefined): answer is TimelineData =>
  typeof answer === "object" && answer !== null;

/** The member's timeline: asked for when the sheet opens, and again when the card's readings change. An
 * answer from other readings is never shown: the card checks, and the timeline is then asked for again.
 * Until it comes, the old rows are hidden but keep their height, so the sheet does not scroll by itself;
 * Try again stays too, so it keeps the focus. */
function MemberTimeline({ words, uid }: Pick<Props, "words"> & { uid: number }) {
  const { url, event, version, check, checking } = use(TimelineContext);
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState<Timeline | null>(null);
  const key = [event, uid, version, tries].join("|");
  const take = useEffectEvent((answer: TimelineAnswer) => {
    setGot((was) => ({ key, answer, data: isData(answer) ? answer : (was?.data ?? null) }));
    if (answer === "changed") check();
  });
  useEffect(
    () => askTimeline({ url, event, version }, uid, (answer) => take(answer)),
    [url, event, version, uid, key],
  );
  const loading = got?.key !== key || (got.answer === "changed" && checking);
  const data = got?.data ?? null;
  const shown = !loading && isData(got?.answer);
  const failed = got !== null && !isData(got.answer);
  return (
    <TimelineView
      {...{ data, shown, loading, failed }}
      words={words.timeline}
      onRetry={() => setTries(tries + 1)}
    />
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
