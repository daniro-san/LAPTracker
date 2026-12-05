"use client";
// The readout under a chart whose columns are too narrow to tap one by one (D158 rule 7 (a)): one line that
// names the chosen column, its number with its unit and what it is out of, with 44 px ‹ › steps. A tap on a
// column (`data-at="<i>"` inside the chart) jumps straight to it, and the chosen column is marked
// (`aria-current`). The line is announced (`aria-live`). The choice is in the address fragment
// (`#at-<id>-<i>`, replaceState: no jump, no history entry), so Back to the page shows the same column. The
// chart itself stays server-rendered; this is D68's one small client part. The busiest or newest column is
// chosen first. A `ReadoutLink` inside the chart shows the next level of the chosen column, if it has one
// (D158 rule 7 (b)).
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import type { PublicDrilldownKind, PublicDrilldownSurface } from "@/lib/analytics/events";

import { DrilldownLink } from "../DrilldownLink";

/** The column the readout around a part has chosen. */
const Chosen = createContext<number | null>(null);
/** Chooses a column of the readout around a part, as its steps do (a search inside the chart). */
const Choose = createContext<(i: number) => void>(() => undefined);

/** The readout's own step: a part inside it (the KvK map's Find) moves the line to a column. */
export const useReadoutGo = () => useContext(Choose);

/** The column the readout around a part has chosen (null outside one): a part marks it in its own render,
 * so the mark survives the part's elements being drawn again (the KvK map's pan, zoom and filters). */
export const useReadoutAt = () => useContext(Chosen);

/** The chart's parts get the chosen column and the readout's step. */
function Provide({
  at,
  go,
  part,
}: {
  at: number | null;
  go: (i: number) => void;
  part: ReactNode;
}) {
  return (
    <Choose.Provider value={go}>
      <Chosen.Provider value={at}>{part}</Chosen.Provider>
    </Choose.Provider>
  );
}

export interface ReadoutItem {
  /** Set when the items may change under the reader (the KvK map's members): the choice follows its id. */
  id?: number;
  /** "11:00–11:15", the column's name. */
  label: string;
  /** "10.2K kills · 5 alliances": its numbers with their units and what they are out of. */
  line: string;
}

const STEP =
  "tint-button flex min-h-11 min-w-11 shrink-0 items-center justify-center text-lg font-semibold disabled:opacity-40";

/** The column the fragment names for this readout, or null. */
export function atOf(hash: string, id: string, count: number): number | null {
  const m = new RegExp(`^#at-${id}-(\\d+)$`).exec(hash);
  const i = m ? Number(m[1]) : NaN;
  return Number.isInteger(i) && i >= 0 && i < count ? i : null;
}

/** The chosen column, or null for none: an item with an id is where that id is now, and is no longer chosen
 * once it is gone (never whoever took its place). */
export function placeOf(
  items: ReadoutItem[],
  picked: { at: number | null; id: number | undefined },
): number | null {
  if (picked.id === undefined) return picked.at;
  const now = items.findIndex((x) => x.id === picked.id);
  return now >= 0 ? now : null;
}

/** The chosen column and the step that chooses another. The address fragment keeps a position, so it is
 * neither read nor written for items with an id: theirs can be someone else's later. */
function useChoice(id: string, items: ReadoutItem[], initial: number | null) {
  const [picked, setPicked] = useState({
    at: initial,
    id: initial === null ? undefined : items[initial]?.id,
  });
  const byId = items.some((x) => x.id !== undefined);
  useEffect(() => {
    const from = byId ? null : atOf(window.location.hash, id, items.length);
    if (from !== null) setPicked({ at: from, id: undefined });
  }, [id, items.length, byId]);
  const choose = (i: number) => setPicked({ at: i, id: items[i]?.id });
  return { at: placeOf(items, picked), byId, choose };
}

/** The chosen column's name and numbers, or the prompt while there is none. */
function Line({ item, prompt }: { item: ReadoutItem | undefined; prompt: string | undefined }) {
  if (!item) return prompt;
  return (
    <>
      <span className="font-semibold">{item.label}</span>
      {" · "}
      {item.line}
    </>
  );
}

export function Readout(props: {
  /** Unique on the page: the fragment's name. */
  id: string;
  items: ReadoutItem[];
  /** The column chosen first; null for none (with `prompt`), where either step chooses the first one. */
  initial: number | null;
  /** The line while no column is chosen. */
  prompt?: string;
  words: { earlier: string; later: string };
  /** Kept at the bottom of the window while the chart scrolls (many strips: the fight clock). */
  sticky?: boolean;
  children: ReactNode;
  /** Under the readout line: what the chosen column opens (a `ReadoutLink`). */
  after?: ReactNode;
}) {
  const { id, items } = props;
  const { at, byId, choose } = useChoice(id, items, props.initial);
  const box = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    for (const el of box.current?.querySelectorAll<HTMLElement>("[data-at]") ?? [])
      el.setAttribute("aria-current", String(el.dataset.at === String(at)));
    if (!moved.current || byId) return;
    const url = new URL(window.location.href);
    url.hash = `at-${id}-${at}`;
    try {
      window.history.replaceState(window.history.state, "", url);
    } catch {
      // Refused by the browser's limit on history changes: keep the address.
    }
  }, [at, id, byId]);
  const go = (i: number) => {
    moved.current = true;
    choose(Math.max(0, Math.min(items.length - 1, i)));
  };
  const item = at === null ? undefined : items[at];
  // A tap on a column is a shortcut to it; the steps below are the keyboard's and the screen reader's way.
  return (
    <div>
      <div
        ref={box}
        onClick={(e) => {
          const col = (e.target as HTMLElement).closest<HTMLElement>("[data-at]");
          if (col) go(Number(col.dataset.at));
        }}
      >
        <Provide at={at} go={go} part={props.children} />
      </div>
      {(item || (props.prompt && items.length > 0)) && (
        <div
          className={`mt-2 flex items-center gap-1 border-y border-rule ${props.sticky ? "sticky bottom-0 z-[5] bg-paper" : ""}`}
        >
          <button
            type="button"
            aria-label={props.words.earlier}
            disabled={at === 0}
            onClick={() => go(at === null ? 0 : at - 1)}
            className={STEP}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <p
            aria-live="polite"
            className="min-w-0 flex-1 py-1 text-center text-body-sm tabular-nums"
          >
            <Line item={item} prompt={props.prompt} />
          </p>
          <button
            type="button"
            aria-label={props.words.later}
            disabled={at === items.length - 1}
            onClick={() => go(at === null ? 0 : at + 1)}
            className={STEP}
          >
            <span aria-hidden="true">›</span>
          </button>
        </div>
      )}
      <Chosen.Provider value={at}>{props.after}</Chosen.Provider>
    </div>
  );
}

/**
 * The link to the chosen column's next level, a chart of its parts ("11:00–11:15 by alliance ›"), where the
 * columns it names have one: nothing for a column with no entry. Inside a `Readout`; a tap counts
 * `drilldown_opened` with a bucket of the parts.
 */
export function ReadoutLink(props: {
  links: { at: number; href: string; label: string; count: number }[];
  surface: PublicDrilldownSurface;
  kind: PublicDrilldownKind;
}) {
  const at = useContext(Chosen);
  const hit = props.links.find((l) => l.at === at);
  if (!hit) return null;
  return (
    <DrilldownLink
      href={hit.href}
      scroll={false}
      prefetch={false}
      surface={props.surface}
      kind={props.kind}
      count={hit.count}
      className="tint-button inline-flex min-h-11 items-center px-1 text-body-sm font-semibold underline"
    >
      {hit.label}
    </DrilldownLink>
  );
}

/** Inside a `Readout`'s `after`: its children only while column `at` is chosen (the desk's who list of one
 * slot, issue 284). The children are server-rendered; this only shows or hides them. */
export function ReadoutChosen({ at, children }: { at: number; children: ReactNode }) {
  return useContext(Chosen) === at ? children : null;
}
