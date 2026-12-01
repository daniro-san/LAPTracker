"use client";

// The map planner's pieces as things to take (issue 1113): over each lone piece a transparent handle, a tap
// target at least 44 px and never smaller than its footprint, and over each ring one that glides in on it.
// Pointer Events, the platform's (D172: one handle, one gesture; no library needed): a press and a move past
// SLOP drags the piece, its footprint following the tile under it as the piece was grabbed (`dragTo`), green
// where the game allows it and red with the reason where it doesn't; letting go on green moves it (the same
// step as a tap or a nudge), on red leaves it where it was; a press with no move is a tap. Held near the
// plot's edge, the piece pans the map along (issue 1118, `edgePan`), faster nearer the edge. A second finger
// (or any other pointer) pressed on the plot during a press ends it where it began: no move, no tap (issue
// 1118), and the map's own two-finger gesture is left to d3-zoom. A mouse drags any piece; a finger drags the selected one
// (`touch-none`), so a finger on any other piece still scrolls the page (or, expanded, moves the map). d3-zoom
// leaves a press on a handle that drags alone (`data-drag`, useMapView.ts). Handles are aria-hidden with the
// plot; the card under the map moves the selected spot by keys and arrows.
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from "react";

import { PLACE_TILES } from "@/config/kvk-map";
import type { Blocked } from "@/lib/private/map-plan-rules";

import { HIT_PX, projectIn } from "./kvk-map-true-scale";
import { dragTo, edgePan, type Spot } from "./map-plan-edit";
import type { PlanMark } from "./map-plan-marks";
import type { View } from "./useMapView";

/** A move shorter than this, in pixels, is a tap. */
const SLOP = 6;

/** The piece being dragged: which, the tile under it, and why the game refuses it there (null: allowed). */
export type Drag = { i: number; x: number; y: number; why: Blocked | null };

type Press = {
  i: number;
  id: number;
  x0: number;
  y0: number;
  grab: { dx: number; dy: number };
  /** This pointer may drag the piece: a mouse, or a finger on the selected piece. */
  free: boolean;
  moved: boolean;
  last: Drag | null;
  /** The pointer on the plot now, in pixels. */
  px: number;
  py: number;
  /** The view when the piece was pressed, and how many frames it has been held at the edge. */
  view: View;
  held: number;
};

/** The pointer on the plot, held inside it: a piece dragged past the edge stops there, in sight. */
function pointOn(plot: RefObject<HTMLDivElement | null>, e: PointerEvent) {
  const box = plot.current?.getBoundingClientRect();
  if (!box) return [e.clientX, e.clientY];
  const inside = (n: number, max: number) => Math.min(Math.max(n, 0), max);
  return [inside(e.clientX - box.left, box.width), inside(e.clientY - box.top, box.height)];
}

/** Near the plot's edge, one pan a frame while the piece is held there (`edgePan`), the piece kept under the
 * pointer (`show`); it stops away from the edge, at the map's limit, or with `stop`. */
function useEdgeRoll(
  press: RefObject<Press | null>,
  show: (p: Press, v: View) => void,
  panBy: (dx: number, dy: number) => View | null,
) {
  const frame = useRef(0);
  const roll = (v: View) => {
    frame.current = 0;
    const p = press.current;
    const { dx, dy } = p ? edgePan(p.px, p.py, v.size, p.held++) : { dx: 0, dy: 0 };
    if (!p || (dx === 0 && dy === 0)) {
      if (p) p.held = 0;
      return;
    }
    const now = panBy(dx, dy);
    if (!now || (now.cam.cx === v.cam.cx && now.cam.cy === v.cam.cy)) return;
    show(p, now);
    frame.current = requestAnimationFrame(() => roll(now));
  };
  const stop = () => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
  };
  useEffect(() => stop, []);
  return {
    follow: (v: View) => {
      if (!frame.current) frame.current = requestAnimationFrame(() => roll(v));
    },
    stop,
  };
}

/** The drag under way, and each handle's pointer listeners. */
export function usePieceDrag(
  plot: RefObject<HTMLDivElement | null>,
  view: View | null,
  spots: Spot[],
  selected: number | null,
  on: { tap: (i: number) => void; drop: (d: Drag) => void },
  map: { panBy: (dx: number, dy: number) => View | null; viewNow: () => View | null },
) {
  const { panBy } = map;
  const [drag, setDrag] = useState<Drag | null>(null);
  const press = useRef<Press | null>(null);
  /** The tile under the dragged piece at view `v`, shown when it changed. */
  const show = (p: Press, v: View) => {
    const d = { i: p.i, ...dragTo(v, spots, p.i, p.grab, p.px, p.py) };
    if (p.last?.x === d.x && p.last.y === d.y) return;
    p.last = d;
    setDrag(d);
  };
  const edge = useEdgeRoll(press, show, panBy);
  const end = () => {
    edge.stop();
    press.current = null;
    setDrag(null);
  };
  const handlers = (i: number) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const s = spots[i];
      // A second finger never takes a piece: it is the map's (and cancels a drag, `otherPointer`).
      if (e.button !== 0 || !e.isPrimary || !view || !s) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      const [px = 0, py = 0] = pointOn(plot, e);
      const p = projectIn(view.cam, view.size)(s.x, s.y);
      const free = e.pointerType === "mouse" || selected === i;
      const grab = { dx: px - p.cx, dy: py - p.cy };
      const start = { x0: px, y0: py, px, py, view, held: 0 };
      press.current = { i, id: e.pointerId, grab, free, moved: false, last: null, ...start };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const p = press.current;
      if (!p || p.id !== e.pointerId || !view) return;
      const [px = 0, py = 0] = pointOn(plot, e);
      if (!p.moved && Math.hypot(px - p.x0, py - p.y0) < SLOP) return;
      p.moved = true;
      if (!p.free) return;
      [p.px, p.py] = [px, py];
      // The view shown now: an edge pan may have moved it since this render.
      const now = map.viewNow() ?? view;
      show(p, now);
      edge.follow(now);
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const p = press.current;
      if (!p || p.id !== e.pointerId) return;
      end();
      if (!p.moved) on.tap(p.i);
      // Let go where the game refuses it, the piece stays where it was: nothing to undo.
      else if (p.last && !p.last.why) on.drop(p.last);
    },
    onPointerCancel: end,
    // The tap was taken on the pointer's release: the plot's click must not take it again.
    onClick: (e: MouseEvent<HTMLElement>) => e.stopPropagation(),
  });
  /** The plot's capture-phase press: another pointer than the piece's cancels the drag. */
  const otherPointer = (e: PointerEvent) => {
    const p = press.current;
    if (!p || p.id === e.pointerId) return;
    end();
    // The map goes back to where the drag began, with the piece in sight (an edge pan may have moved it).
    const now = map.viewNow();
    const s = p.view.cam.s;
    if (now) panBy((p.view.cam.cx - now.cam.cx) * s, (now.cam.cy - p.view.cam.cy) * s);
  };
  return { drag, handlers, otherPointer };
}

const HANDLE = "pointer-events-auto absolute -translate-1/2 cursor-grab rounded-full";

/** A handle over each lone piece and each ring, in pixels. */
export function Handles(props: {
  view: View;
  spots: Spot[];
  marks: PlanMark[];
  selected: number | null;
  handlers: ReturnType<typeof usePieceDrag>["handlers"];
  onRing: (m: PlanMark) => void;
}) {
  const { view, spots, marks, selected } = props;
  const to = projectIn(view.cam, view.size);
  const side = Math.max(HIT_PX, PLACE_TILES * view.cam.s);
  return marks.map((m) => {
    if (m.spots.length > 1)
      return (
        <span
          key={`r${m.spots[0]}`}
          data-plan-ring-go=""
          className={`${HANDLE} cursor-zoom-in`}
          style={{ left: m.cx, top: m.cy, width: HIT_PX, height: HIT_PX }}
          onClick={(e) => {
            e.stopPropagation();
            props.onRing(m);
          }}
        />
      );
    const i = m.spots[0] as number;
    const s = spots[i] as Spot;
    const p = to(s.x, s.y);
    const lifted = selected === i;
    return (
      <span
        key={i}
        data-drag={lifted ? "all" : "mouse"}
        data-piece-at={i}
        className={`${HANDLE} ${lifted ? "touch-none" : ""}`}
        style={{ left: p.cx, top: p.cy, width: side, height: side }}
        {...props.handlers(i)}
      />
    );
  });
}
