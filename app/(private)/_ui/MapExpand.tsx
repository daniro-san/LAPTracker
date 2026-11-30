"use client";

// Expand for the true-scale maps (issue 1071): the desk KvK map (KvkMapBody.tsx at true scale) and the map
// planner (MapPlanEditor.tsx). `MapExpand` wraps a map and what works with it; Expand, in the plot's corner,
// makes that wrapper a fixed layer over the whole window (100dvh, inside the safe areas, above the bottom
// tabs) and asks for real fullscreen where the element has `requestFullscreen` (not on an iPhone); a refusal
// leaves the layer as it is, without a message. The same element stays mounted, so the map keeps its view
// (KvkMapTrueScale's `useView` keeps the centre and zoom on a new size). Close (44 px) and Escape close it,
// as does leaving the browser's fullscreen; the page behind does not scroll (app/globals.css) and Tab stays
// inside it. In the layer one finger moves the map (`gestureOf`), which the hint at its top says.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { BUTTON_LOOK } from "./KvkMapControls";

/** The layer while it is expanded: what the plot, the scroll lock and the gestures look for. */
export const EXPANDED = "[data-map-expanded]";

export interface ExpandWords {
  expand: string;
  close: string;
  /** How the map moves in the layer, where one finger no longer scrolls a page. */
  hint: string;
}

const Expand = createContext<{ expanded: boolean; toggle: () => void; words: ExpandWords } | null>(
  null,
);

const LAYER =
  "fixed inset-0 z-50 h-dvh overflow-y-auto overscroll-contain bg-paper pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))]";

const FOCUSABLE = "a[href], button:not(:disabled), input, select, textarea, summary, [tabindex]";

/** Real fullscreen where the element has it; without it, or refused, the expanded layer stays as it is. */
export function fullscreenOn(el: Pick<Element, "requestFullscreen">): Promise<void> {
  if (typeof el.requestFullscreen !== "function") return Promise.resolve();
  return el.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
}

/** Tab from the last control goes to the first, Shift+Tab from the first to the last, and focus from
 * outside comes back in. */
function keepFocus(layer: HTMLElement, e: KeyboardEvent) {
  const all = [...layer.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.tabIndex >= 0 && el.getClientRects().length > 0,
  );
  const [first, last] = [all[0], all.at(-1)];
  if (!first || !last) return;
  const at = document.activeElement;
  const inside = at instanceof Node && layer.contains(at);
  const to = !inside
    ? first
    : e.shiftKey
      ? at === first
        ? last
        : null
      : at === last
        ? first
        : null;
  if (!to) return;
  e.preventDefault();
  to.focus();
}

export function MapExpand({ words, children }: { words: ExpandWords; children: ReactNode }) {
  const layer = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const toggle = () => {
    const el = layer.current;
    if (!el) return;
    if (expanded) {
      if (document.fullscreenElement === el) void document.exitFullscreen();
      return setExpanded(false);
    }
    setExpanded(true);
    // Inside the tap: the browser grants fullscreen only to a user's gesture.
    void fullscreenOn(el);
  };
  useEffect(() => {
    const el = layer.current;
    if (!expanded || !el) return;
    let full = false;
    const onFull = () => {
      const now = document.fullscreenElement === el;
      if (full && !now) setExpanded(false);
      full = now;
    };
    const onKey = (e: KeyboardEvent) => {
      // A sheet over the map (a member's, Delete's question) answers its own keys.
      if (e.target instanceof Element && e.target.closest("dialog")) return;
      if (e.key === "Escape") setExpanded(false);
      if (e.key === "Tab") keepFocus(el, e);
    };
    document.addEventListener("fullscreenchange", onFull);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onFull);
      document.removeEventListener("keydown", onKey);
      if (document.fullscreenElement === el) void document.exitFullscreen();
    };
  }, [expanded]);
  return (
    <div
      ref={layer}
      data-map-expanded={expanded ? "" : undefined}
      className={`group/expand ${expanded ? LAYER : ""}`}
    >
      {expanded && <p className="mb-1 text-body-sm text-ink/80">{words.hint}</p>}
      <Expand value={{ expanded, toggle, words }}>{children}</Expand>
    </div>
  );
}

/** Expand, or Close in the layer: 44 px in the plot's top right corner (its box is `relative`). Nothing
 * outside a `MapExpand`. */
export function ExpandButton() {
  const on = useContext(Expand);
  if (!on) return null;
  return (
    <button
      type="button"
      data-map-expand=""
      className={`${BUTTON_LOOK} absolute top-1 right-1 z-10 border border-rule bg-paper px-2`}
      onClick={on.toggle}
    >
      {on.expanded ? on.words.close : on.words.expand}
    </button>
  );
}
