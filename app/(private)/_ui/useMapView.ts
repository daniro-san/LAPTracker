"use client";

// d3-zoom on a true-scale plot (D175), and the view it reports: the desk KvK map (KvkMapTrueScale.tsx) and the
// map planner (MapPlanMap.tsx). The plot's size is measured; a new size keeps the view's centre and scale
// (inside the limits), or Fit's when the view was Fit. `clampCam` is d3-zoom's constrain too, so a gesture, a
// button and a resize follow one rule. `jump` and `back` glide there (eased, D175 amendment 2026-11-30c) and
// keep the view they leave for Back, as a gesture does; a run of moves within ONE_STEP_MS is one step. The
// views kept for Back stay in memory only: never in the address or storage.
import { select } from "d3-selection";
import { zoom, ZoomTransform, type D3ZoomEvent } from "d3-zoom";
import { useEffect, useReducer, useRef, useState } from "react";

import {
  clampCam,
  fitOf,
  fromTransform,
  gestureOf,
  limitsOf,
  sameView,
  toTransform,
  wheelOf,
  type Camera,
  type Framed,
  type Size,
} from "./kvk-map-true-scale";
import { EXPANDED } from "./MapExpand";

export type View = { size: Size; cam: Camera };

/** A drag starts past this many pixels; a shorter move is a tap. */
const SLOP = 6;
/** How long an eased move takes. */
const GLIDE_MS = 420;
/** Moves closer together than this are one step back. */
const ONE_STEP_MS = 1200;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const asTransform = (cam: Camera, size: Size) => {
  const t = toTransform(cam, size);
  return new ZoomTransform(t.k, t.x, t.y);
};

/** The camera `t` of the way (0 to 1) from `a` to `b`: the centre along a line, the scale by equal ratios, so
 * a zoom feels the same at every scale. */
const between = (a: Camera, b: Camera, t: number): Camera => ({
  cx: a.cx + (b.cx - a.cx) * t,
  cy: a.cy + (b.cy - a.cy) * t,
  s: a.s * (b.s / a.s) ** t,
});

type Zoom = ReturnType<typeof zoom<HTMLDivElement, unknown>>;

/** The views kept for Back, and when the last one was kept. */
function useHistory(live: { current: { view: View | null } }) {
  const history = useRef<{ views: Camera[]; at: number }>({ views: [], at: 0 });
  const [, kept] = useReducer((n: number) => n + 1, 0);
  const remember = (always = true) => {
    const was = live.current.view;
    const h = history.current;
    const now = performance.now();
    const again = !always && now - h.at < ONE_STEP_MS;
    h.at = now;
    const last = h.views.at(-1);
    if (!was || again || (last && sameView(last, was.cam, was.size))) return;
    h.views.push(was.cam);
    if (h.views.length > 30) h.views.shift();
    kept();
  };
  /** The newest view kept that is not the one shown, taken off the list. */
  const previous = (now: View | null) => {
    const views = history.current.views;
    let to = views.pop();
    while (to && now && sameView(to, now.cam, now.size)) to = views.pop();
    kept();
    return to;
  };
  const canBack = (now: View | null) =>
    now !== null && history.current.views.some((c) => !sameView(c, now.cam, now.size));
  return { remember, previous, canBack };
}

/** A press on a planner's piece that drags it alone (MapPlanDrag.tsx): any press on the selected piece
 * (`data-drag="all"`), a mouse's on another; the map stays where it is. */
const draggedAlone = (e: Event) => {
  const on = (e.target as Element | null)?.closest?.("[data-drag]")?.getAttribute("data-drag");
  return on === "all" || (on === "mouse" && e.type.startsWith("mouse"));
};

/** d3-zoom's listeners on the plot, its limits on each new size, and Fit kept on a resize. */
function useListeners(
  plot: { current: HTMLDivElement | null },
  behaviour: Zoom,
  live: { current: { view: View | null; data: Framed } },
  hooks: {
    fit: (data: Framed, size: Size) => Camera;
    onGesture: () => void;
    onView: (v: View) => void;
  },
) {
  useEffect(() => {
    const el = plot.current;
    if (!el) return;
    const sel = select(el);
    let size: Size | null = null;
    behaviour
      .filter((e: Event) => gestureOf(e, el.closest(EXPANDED) !== null) && !draggedAlone(e))
      .wheelDelta(wheelOf)
      .clickDistance(SLOP)
      .constrain((t) => (size ? asTransform(clampCam(fromTransform(t, size), size), size) : t))
      .on("start", (e: D3ZoomEvent<HTMLDivElement, unknown>) => {
        if (e.sourceEvent) hooks.onGesture();
      })
      .on("zoom", (e: D3ZoomEvent<HTMLDivElement, unknown>) => {
        if (size) hooks.onView({ size, cam: fromTransform(e.transform, size) });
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
      const fitted = !was || sameView(was.cam, hooks.fit(live.current.data, was.size), was.size);
      size = next;
      const { min, max } = limitsOf(next);
      behaviour.scaleExtent([min, max]).extent([
        [0, 0],
        [next.w, next.h],
      ]);
      const cam = fitted ? hooks.fit(live.current.data, next) : clampCam(was.cam, next);
      behaviour.transform(sel, asTransform(cam, next));
    });
    watch.observe(el);
    return () => {
      watch.disconnect();
      sel.on(".zoom", null);
      el.removeEventListener("wheel", keep);
    };
    // The listeners are set once: `hooks` reads only refs and state setters.
  }, [plot, behaviour, live]);
}

/**
 * The plot's view. `fit` is what Fit frames: the KvK map's most members (`fitOf`); the map planner passes
 * `fitAllOf`, every spot.
 */
export function useView(data: Framed, fit: (data: Framed, size: Size) => Camera = fitOf) {
  const plot = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View | null>(null);
  const live = useRef<{ view: View | null; data: Framed }>({ view: null, data });
  const [behaviour] = useState(() => zoom<HTMLDivElement, unknown>());
  const glide = useRef(0);
  const { remember, previous, canBack } = useHistory(live);
  const set = (cam: Camera, size: Size) => {
    const el = plot.current;
    if (el) behaviour.transform(select(el), asTransform(clampCam(cam, size), size));
  };
  const go = (cam: Camera) => {
    cancelAnimationFrame(glide.current);
    if (live.current.view) set(cam, live.current.view.size);
  };
  /** Moves there eased, like a hand sliding the map; at once where motion is reduced. A gesture stops it. */
  const ease = (cam: Camera) => {
    const from = live.current.view;
    if (!from || matchMedia("(prefers-reduced-motion: reduce)").matches) return go(cam);
    const to = clampCam(cam, from.size);
    const start = performance.now();
    cancelAnimationFrame(glide.current);
    const step = (now: number) => {
      const t = easeInOut(Math.min(1, (now - start) / GLIDE_MS));
      set(between(from.cam, to, t), from.size);
      if (t < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  };
  useListeners(plot, behaviour, live, {
    fit,
    onGesture: () => {
      cancelAnimationFrame(glide.current);
      remember(false);
    },
    onView: (next) => {
      live.current.view = next;
      setView(next);
    },
  });
  // Another reading: a view at Fit stays at Fit, for the new places.
  useEffect(() => {
    const { view: was, data: before } = live.current;
    live.current.data = data;
    if (was && before !== data && sameView(was.cam, fit(before, was.size), was.size))
      go(fit(data, was.size));
  });
  return {
    plot,
    view,
    go,
    /** Glides there and keeps the view it leaves for Back. */
    jump: (cam: Camera) => {
      remember();
      ease(cam);
    },
    /** The view shown now, even before React shows it (a pan during a drag). */
    viewNow: () => live.current.view,
    /** Moves the map by (dx, dy) pixels at once, inside the limits; answers the view it shows then. */
    panBy: (dx: number, dy: number): View | null => {
      const was = live.current.view;
      if (!was) return null;
      go({ ...was.cam, cx: was.cam.cx + dx / was.cam.s, cy: was.cam.cy - dy / was.cam.s });
      return live.current.view;
    },
    by: (k: number) => {
      remember();
      if (plot.current) behaviour.scaleBy(select(plot.current), k);
    },
    canBack: canBack(live.current.view),
    back: () => {
      const to = previous(live.current.view);
      if (to) ease(to);
    },
  };
}
