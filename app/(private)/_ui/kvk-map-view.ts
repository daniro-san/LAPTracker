// The officers' KvK map's view (issue 817; D163 amendment 2026-11-28f), with no React: what the server hands
// the client scene (each member's last known place, marks and sheet facts already in words; the other
// alliances' clusters), the fit view centred on the castle, zoom and pan, the groups of members too close
// together to tap apart, Find, the layers and filters, and where each label goes. Nothing is computed from
// how near the castle a member is. Places are in map squares (Y grows upward, as in the game); the plot is
// 100 units square.
import { GRID } from "@/config/kvk-map";
import type { KillBand } from "@/lib/private/kvk-map";
import type { ShieldSuggestion } from "@/lib/shield-check";

import { CASTLE, EXTENT, RING, SELECTED, type Extent } from "./kvk-map-art-size";
import type { TimelineData } from "./kvk-map-live";
import type { CityMark } from "./RoomCityLayer";

/** The plot's inner margin at the fit view, in plot units: room for a label beside an edge house. */
const PAD = 12;
/** The smallest span the fit and home views frame, in map squares. */
const MIN_SPAN = 20;
/** The closest zoom: this many map squares across the plot. */
export const CLOSEST = 20;
/** Find frames its member in at most this many map squares across. */
const FIND_SPAN = 40;
/** A tap target, in plot units: 15.5 of 100 is 45 px on the 293 px plot at 360 px, more when wider. Two
 * marks are never nearer than this, so their targets never overlap. */
export const HIT = 15.5;
/** A label's room in plot units at 360 px (12 px text): one line's height, one letter's width, a name's cap. */
const LINE = 5.2;
const LETTER = 2.6;
const NAME_MAX = 30;

export type Mark = KillBand | "unknown";
export type Shield = ShieldSuggestion;

/** A member as the readout, Find and the sheet show them. */
export interface SceneMember {
  uid: number;
  name: string;
  /** Kills gained since Start, as text ("+1.2K", "0"); null at Start or when not known. */
  kills: string | null;
  /** The detail sheet's rows, label then value, in words. */
  facts: [string, string][];
  /** The member card. */
  href: string;
}

export interface SceneDot extends SceneMember {
  x: number;
  y: number;
  band: Mark;
  shield: Shield;
  /** "Shield: Fri 23:40" beside a shield seen: its scan's time. */
  shieldText: string | null;
}

/** A member with no marker at this reading, and why in words. */
export interface SceneAbsent extends SceneMember {
  why: string;
}

export interface SceneData {
  /** In name order, then the absent: the readout's order, so `data-at` matches it. */
  dots: SceneDot[];
  absent: SceneAbsent[];
  castle: { x: number; y: number };
  /** The other tracked alliances: "TAG · n" at the centre of their members' last known places. */
  /** `label` is "TAG · n"; `tag` and `count` are its parts, for a tag-only label and the line of those with
   * no room (the true-scale map). */
  clusters: { label: string; tag: string; count: string; x: number; y: number }[];
  /** Kills are drawn: not at Start, and once someone gained some. */
  hasGains: boolean;
  /** Shields are drawn: before the war's start only. */
  shields: boolean;
  /** The KvK and reading shown: a group's list closes when it changes. */
  reading: string;
  /** The reading's place in the KvK's list: a member's trail is drawn up to it (issue 1044). */
  readingIndex: number;
  /** The route and the KvK a member's timeline is read from. */
  timeline: { url: string; event: number };
  /** The Now view (issue 1088): every member's places and trail over the chosen days, by uid, so none is
   * asked for. */
  trails?: Record<number, TimelineData>;
  /** The war room's map (D187): the game's cities under the marks, its planned cities (the city split) with
   * their alliances' tags, and no member count while it shows no member. The desk's maps have none. */
  room?: { cities: CityMark[] };
}

/** The fit view frames everything round the castle; the other is a box of `span` squares round (cx, cy). */
export type View = { level: "fit" } | { level: "city"; cx: number; cy: number; span: number };
export interface Frame {
  cx: number;
  cy: number;
  span: number;
}
export interface Layers {
  shields: boolean;
  kills: boolean;
  names: boolean;
}
export interface Filters {
  band: Mark[];
  shield: Shield[];
}
export interface SceneState {
  view: View;
  layers: Layers;
  filters: Filters;
  /** The member whose sheet is open, by uid, so it stays theirs when the reading changes. */
  selected: number | null;
  /** The tapped group's members, by uid, and the reading it was tapped at (see `groupOf`). */
  group: { members: number[]; reading: string } | null;
}

const NO_FILTERS: Filters = { band: [], shield: [] };

export const START: SceneState = {
  view: { level: "fit" },
  layers: { shields: true, kills: true, names: true },
  filters: NO_FILTERS,
  selected: null,
  group: null,
};

export type Point = { cx: number; cy: number };
export type Box = { x: number; y: number; w: number; h: number };

/** Every member, in the readout's order. */
export const everyone = (data: SceneData): (SceneDot | SceneAbsent)[] => [
  ...data.dots,
  ...data.absent,
];

const padded = (range: number) => (Math.max(range, MIN_SPAN) * 100) / (100 - 2 * PAD);

export const inGrid = (n: number) => Math.min(GRID.last, Math.max(GRID.first, n));

/** The fit view: centred on the castle, wide enough for every member and for the other alliances' centres
 * inside the grid (one outside it would shrink the members to a point). */
export function fitOf(data: SceneData): Frame {
  const { x, y } = data.castle;
  const centres = data.clusters.map((c) => ({ x: inGrid(c.x), y: inGrid(c.y) }));
  const reach = [...data.dots, ...centres].map((p) =>
    Math.max(Math.abs(p.x - x), Math.abs(p.y - y)),
  );
  return { cx: x, cy: y, span: padded(2 * Math.max(0, ...reach)) };
}

/** The first step closer: round the own members, at most half the fit view's span. */
export function homeOf(data: SceneData): Frame {
  const fit = fitOf(data);
  if (data.dots.length === 0) return { ...fit, span: Math.max(CLOSEST, fit.span / 2) };
  const xs = data.dots.map((d) => d.x);
  const ys = data.dots.map((d) => d.y);
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.min(padded(Math.max(x2 - x1, y2 - y1)), fit.span / 2);
  return { cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, span: Math.max(CLOSEST, span) };
}

export const frameIn = (view: View, data: SceneData): Frame =>
  view.level === "fit" ? fitOf(data) : view;

/** Map squares to plot units in `frame`. */
export const project =
  (f: Frame) =>
  (x: number, y: number): Point => ({
    cx: 50 + ((x - f.cx) * 100) / f.span,
    cy: 50 - ((y - f.cy) * 100) / f.span,
  });

/** The plot's edges in map squares, inside the grid, as the words under it name them. */
export const edgesOf = (f: Frame) => ({
  x1: Math.round(inGrid(f.cx - f.span / 2)),
  x2: Math.round(inGrid(f.cx + f.span / 2)),
  y1: Math.round(inGrid(f.cy - f.span / 2)),
  y2: Math.round(inGrid(f.cy + f.span / 2)),
});

export const canZoomIn = (view: View) => view.level === "fit" || view.span > CLOSEST;

/** Zooms `k` times closer, keeping what is under the plot's point `at` in place; as wide as the fit view
 * or wider is the fit view. */
export function zoomed(view: View, data: SceneData, k: number, at: Point): View {
  const f = frameIn(view, data);
  const span = Math.max(CLOSEST, f.span / k);
  if (span >= fitOf(data).span) return { level: "fit" };
  const shift = (f.span - span) / 100;
  return {
    level: "city",
    cx: inGrid(f.cx + (at.cx - 50) * shift),
    cy: inGrid(f.cy - (at.cy - 50) * shift),
    span,
  };
}

const MIDDLE: Point = { cx: 50, cy: 50 };

/** + : the fit view opens the home view; a closer one halves its span, down to CLOSEST. */
export const zoomIn = (view: View, data: SceneData): View =>
  view.level === "fit" ? { level: "city", ...homeOf(data) } : zoomed(view, data, 2, MIDDLE);

/** − : doubles the span, up to the fit view. */
export const zoomOut = (view: View, data: SceneData): View =>
  view.level === "fit" ? view : zoomed(view, data, 0.5, MIDDLE);

/** A drag of (dx, dy) plot units moves the box the other way, its middle inside the grid; fit stays. */
export function panned(view: View, dx: number, dy: number): View {
  if (view.level === "fit") return view;
  return {
    ...view,
    cx: inGrid(view.cx - (dx * view.span) / 100),
    cy: inGrid(view.cy + (dy * view.span) / 100),
  };
}

/** How a one-pointer drag pans, decided once it passes the slop: "any" way, sideways only, or not at all
 * (null, the page scrolls). A mouse or a pen pans any way; one finger pans only a mostly sideways drag, so a
 * vertical swipe over the map scrolls the page (the map is touch-action: pan-y). */
export type Axis = "any" | "sideways" | null;
export function axisOf(kind: string, dx: number, dy: number): Axis {
  if (kind !== "touch") return "any";
  return Math.abs(dx) > Math.abs(dy) ? "sideways" : null;
}

/** A move of (dx, dy) along the drag's axis. */
export const alongAxis = (axis: "any" | "sideways", dx: number, dy: number) => ({
  dx,
  dy: axis === "sideways" ? 0 : dy,
});

/** Find: everyone whose name holds `query`, any case, placed or not; none for an empty query. */
export function findOf(members: { name: string }[], query: string, limit = 8): number[] {
  const q = query.trim().toLocaleLowerCase();
  if (q === "") return [];
  return members
    .flatMap((d, i) => (d.name.toLocaleLowerCase().includes(q) ? [i] : []))
    .slice(0, limit);
}

/** A member passes when each filter group this reading shows is empty or holds its value. */
export const passes = (
  d: Pick<SceneDot, "band" | "shield">,
  f: Filters,
  data: Pick<SceneData, "hasGains" | "shields">,
) =>
  (!data.hasGains || f.band.length === 0 || f.band.includes(d.band)) &&
  (!data.shields || f.shield.length === 0 || f.shield.includes(d.shield));

/** One mark on the plot: a member, or a group of members too close together to tap apart. */
export interface Marker extends Point {
  /** Indexes in `dots`; the first one's place is where the mark is drawn. */
  members: number[];
  /** The true-scale map's: where the mark belongs, when it stands just outside the castle's drawing instead. */
  place?: Point;
}

/**
 * The marks at a zoom: each member joins the nearest mark closer than a tap target, else starts one, in name
 * order. So two marks are at least HIT apart, and a tap can mean only one. Members at one place stay a
 * group at every zoom.
 */
export function markersOf(data: SceneData, f: Frame, filters: Filters): Marker[] {
  const at = project(f);
  const marks: Marker[] = [];
  data.dots.forEach((d, i) => {
    if (!passes(d, filters, data)) return;
    const p = at(d.x, d.y);
    const near = marks
      .map((m) => ({ m, far: Math.hypot(m.cx - p.cx, m.cy - p.cy) }))
      .filter(({ far }) => far < HIT)
      .sort((a, b) => a.far - b.far)[0];
    if (near) near.m.members.push(i);
    else marks.push({ ...p, members: [i] });
  });
  const m = RING / 2;
  return marks.filter((p) => p.cx >= -m && p.cx <= 100 + m && p.cy >= -m && p.cy <= 100 + m);
}

/** The tapped group's members (indexes in `dots`) while its list may show: at its own reading, and only
 * while one mark still holds all of them; else null, so it never says members are together who are not.
 * `marks` are the plot's marks now (the true-scale plot measures its own). */
export function groupOf(
  data: SceneData,
  s: SceneState,
  marks: Marker[] = markersOf(data, frameIn(s.view, data), s.filters),
): number[] | null {
  if (!s.group || s.group.reading !== data.reading) return null;
  const members = s.group.members.map((uid) => data.dots.findIndex((d) => d.uid === uid));
  const mark = marks.find((m) => members.every((i) => m.members.includes(i)));
  return mark ? members : null;
}

const toggled = <T>(list: T[], v: T) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

export type SceneAction =
  | { type: "fit" | "in" | "out" | "close" | "clear" }
  /** The true-scale map's own moves (KvkMapTrueScale.tsx): Back, to the castle, and Fit of everyone. */
  | { type: "back" | "castle" | "all" }
  | { type: "pan"; dx: number; dy: number }
  | { type: "zoom"; k: number; at: Point }
  /** `details` opens a member's sheet: on the true-scale map a pick only chooses them (the strip under the
   * plot), and the strip's Details opens the sheet. */
  | { type: "pick" | "find" | "details"; i: number }
  /** A tapped group; `list` opens its list at once, where the true-scale map would zoom in on it. */
  | { type: "group"; members: number[]; list?: boolean }
  | { type: "layer"; key: keyof Layers }
  | { type: "band"; value: Mark }
  | { type: "shield"; value: Shield };

/** Find opens its member's sheet, and frames them close up when they have a place. */
function found(data: SceneData, s: SceneState, i: number): SceneState {
  const d = data.dots[i];
  const picked = { ...s, selected: everyone(data)[i]?.uid ?? null, group: null };
  if (!d) return picked;
  const span = Math.max(CLOSEST, Math.min(homeOf(data).span, FIND_SPAN));
  return { ...picked, view: { level: "city", cx: d.x, cy: d.y, span } };
}

/** A step that moves the map; null for one that does not. */
function viewStep(data: SceneData, view: View, a: SceneAction): View | null {
  switch (a.type) {
    case "fit":
      return { level: "fit" };
    case "in":
      return zoomIn(view, data);
    case "out":
      return zoomOut(view, data);
    case "pan":
      return panned(view, a.dx, a.dy);
    case "zoom":
      return zoomed(view, data, a.k, a.at);
    default:
      return null;
  }
}

/** The scene's one state step. */
export function sceneStep(data: SceneData, s: SceneState, a: SceneAction): SceneState {
  const view = viewStep(data, s.view, a);
  if (view) return { ...s, view };
  switch (a.type) {
    case "pick":
      return { ...s, selected: everyone(data)[a.i]?.uid ?? null, group: null };
    case "find":
      return found(data, s, a.i);
    case "group":
      return {
        ...s,
        group: {
          members: a.members.flatMap((i) => data.dots[i]?.uid ?? []),
          reading: data.reading,
        },
      };
    case "close":
      return { ...s, selected: null, group: null };
    case "clear":
      return { ...s, filters: NO_FILTERS };
    case "layer":
      return { ...s, layers: { ...s.layers, [a.key]: !s.layers[a.key] } };
    case "band":
      return { ...s, filters: { ...s.filters, band: toggled(s.filters.band, a.value) } };
    case "shield":
      return { ...s, filters: { ...s.filters, shield: toggled(s.filters.shield, a.value) } };
    default:
      return s;
  }
}

/** A single member's label lines: the name, kills as text, the shield's scan time, as the layers say. */
export function linesOf(d: SceneDot, data: SceneData, layers: Layers): string[] {
  return [
    layers.names ? d.name : null,
    layers.kills && data.hasGains ? d.kills : null,
    layers.shields && data.shields ? d.shieldText : null,
  ].filter((line) => line !== null);
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const boxAt = ({ cx, cy }: Point, size: number): Box => ({
  x: cx - size / 2,
  y: cy - size / 2,
  w: size,
  h: size,
});

/** The castle's drawing and 1 plot unit round it: a label goes there only when nowhere else is free. */
export const keepOutOf = (castle: Point, size = CASTLE + 2): Box => boxAt(castle, size);

/** Where labels go and how big they are, in the plot's units: `box` is where a label may be, `castle` the
 * side of the box round the castle a label keeps out of. The square plot's room is PLOT; the true-scale plot
 * (kvk-map-true-scale.ts) measures its own in pixels. */
export interface Room {
  box: Box;
  line: number;
  letter: number;
  nameMax: number;
  castle: number;
  /** Where no label may go inside `box`: the engraved map's border. */
  avoid?: Box[];
  /** The engraved map's: a card with no room for its lines one under another tries them side by side. */
  flat?: boolean;
  /** The engraved map's: a line's measured width with its tag's padding, in the room's units; else
   * `letter` estimates it. */
  measure?: (line: string) => number;
}
/** A room at `k` of the plot's units to a plot unit. */
export const roomIn = (
  box: Box,
  k: number,
  castle: number,
  avoid: Box[] = [],
  flat = false,
): Room => ({
  box,
  avoid,
  flat,
  line: LINE * k,
  letter: LETTER * k,
  nameMax: NAME_MAX * k,
  castle,
});
export const PLOT = roomIn({ x: 0, y: 0, w: 100, h: 100 }, 1, CASTLE + 2);

/** Something drawn on the plot that a label can stand by. */
export interface Place extends Point, Extent {}

/** The sizes a mark's place is measured with: the square map's (kvk-map-art-size.ts) unless given. */
export interface MarkSizes {
  extent: Record<keyof typeof EXTENT, Extent>;
  selected: { reach: number };
}
const SQUARE_SIZES: MarkSizes = { extent: EXTENT, selected: SELECTED };

/** A mark's size round its point, `k` plot's units to a plot unit: the selection's rings are part of the
 * selected one. */
export function placeOf(
  p: Point,
  kind: keyof typeof EXTENT,
  selected = false,
  k = 1,
  sizes: MarkSizes = SQUARE_SIZES,
): Place {
  const extent = sizes.extent[kind];
  const body = selected ? sizes.selected.reach : extent.body;
  return { cx: p.cx, cy: p.cy, body: body * k, reach: Math.max(body, extent.reach) * k };
}

/** Where a label's text goes: inside the box, held to the side (`ax`, `ay`: 0, 0.5 or 1 of the box) that
 * faces its mark, so text narrower than the box is never further from the mark. */
export interface LabelBox extends Box {
  ax: number;
  ay: number;
  /** Its lines side by side ("Name · +1.2K"), where the taller card had no room (`Room.flat`). */
  flat?: boolean;
}

/** The space between label and mark, in plot units. */
const SPACE = 0.2;
/** How much nearer its own mark than any other a label must be, in plot units. */
const NEARER = 0.5;

/** The 8 spots a label may take by its mark: under, above, right, left, then the corners. */
function spotsOf({ cx, cy, reach }: Place, w: number, h: number, space: number): LabelBox[] {
  const far = reach + space;
  const near = far * 0.75;
  return (
    [
      [cx, cy + far, 0.5, 0],
      [cx, cy - far, 0.5, 1],
      [cx + far, cy, 0, 0.5],
      [cx - far, cy, 1, 0.5],
      [cx + near, cy + near, 0, 0],
      [cx - near, cy + near, 1, 0],
      [cx + near, cy - near, 0, 1],
      [cx - near, cy - near, 1, 1],
    ] as const
  ).map(([x, y, ax, ay]) => ({ x: x - ax * w, y: y - ay * h, w, h, ax, ay }));
}

/** From a box to a round mark's edge, in plot units; negative when they touch. */
function gapTo(b: Box, p: Point, radius: number): number {
  const dx = Math.max(b.x - p.cx, 0, p.cx - b.x - b.w);
  const dy = Math.max(b.y - p.cy, 0, p.cy - b.y - b.h);
  return Math.hypot(dx, dy) - radius;
}

const inside = (b: Box, room: Box) =>
  b.x >= room.x && b.y >= room.y && b.x + b.w <= room.x + room.w && b.y + b.h <= room.y + room.h;

/** Every line of the label is nearer its own mark than any other, so none reads as another mark's. */
const byItsOwn = (
  b: Box,
  lines: number,
  own: Place,
  others: Place[],
  line: number,
  nearer: number,
) =>
  Array.from({ length: lines }, (_, n) => ({ ...b, y: b.y + n * line, h: line })).every((one) => {
    const mine = gapTo(one, own, own.body);
    return others.every((o) => gapTo(one, o, o.reach) >= mine + nearer);
  });

/**
 * Where each mark's label goes, in plot units, or null: for a mark with no lines, one that is not wholly
 * inside the plot, or one with no free spot (a tap, a move, a closer zoom or Find still names it). `places`
 * holds everything drawn, cut off or not. A label is never moved from its mark to fit: each spot is inside
 * the plot, off every other mark and label, and nearer its own mark than any other. It covers the castle
 * only when no other spot is free. `first` (the selected mark) is placed first, then the rest in order.
 * `room` gives the plot's units (PLOT: the square plot's).
 */
export function labelsOf(
  labels: string[][],
  places: Place[],
  castle: Point,
  first = -1,
  room: Room = PLOT,
): (LabelBox | null)[] {
  const keep = keepOutOf(castle, room.castle);
  // SPACE and NEARER are in plot units: they grow with the room's line, as the text does.
  const k = room.line / LINE;
  const boxes: (LabelBox | null)[] = labels.map(() => null);
  const order = labels.map((_, i) => i).sort((a, b) => Number(b === first) - Number(a === first));
  for (const i of order) {
    const lines = labels[i] ?? [];
    const own = places[i] as Place;
    if (lines.length === 0 || !inside(boxAt(own, 2 * own.reach), room.box)) continue;
    const others = places.filter((_, j) => j !== i);
    const pad = 2 * (room.letter / LETTER);
    const one = (s: string) => room.measure?.(s) ?? s.length * room.letter + pad;
    const width = (s: string, n: number) => (n === 0 ? Math.min(room.nameMax, one(s)) : one(s));
    const freeOf = (spots: LabelBox[], rows: number) =>
      spots.filter(
        (b) =>
          inside(b, room.box) &&
          !(room.avoid ?? []).some((a) => overlaps(b, a)) &&
          !boxes.some((o) => o && overlaps(b, o)) &&
          byItsOwn(b, rows, own, others, room.line, NEARER * k),
      );
    let free = freeOf(
      spotsOf(own, Math.max(...lines.map(width)), lines.length * room.line, SPACE * k),
      lines.length,
    );
    // Side by side: each line's width, and room for " · " between them.
    if (free.length === 0 && room.flat && lines.length > 1) {
      const wide =
        lines.reduce((sum, s, n) => sum + width(s, n), 0) + (lines.length - 1) * room.letter;
      free = freeOf(spotsOf(own, wide, room.line, SPACE * k), 1).map((b) => ({ ...b, flat: true }));
    }
    boxes[i] = free.find((b) => !overlaps(b, keep)) ?? free[0] ?? null;
  }
  return boxes;
}
