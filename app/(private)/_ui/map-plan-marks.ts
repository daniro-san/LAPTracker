// The map planner's marks at a view (issue 1113), with no React: the plan's spots drawn as the desk's own map
// draws members (issue 1088, kvk-map-marks.ts): spots too close to tap apart at this zoom share a numbered
// ring, the rest stand alone as a building, and up close (SPREAD_PX) every spot is a building on its ground; the selected spot and any the game refuses always stand alone, so
// the piece being moved and every red one stay in sight. Each lone spot kept for a member gets a boxed name
// tag, placed by the desk map's one tag rule with the other alliances' (kvk-map-others.ts): never over a mark,
// dropped where there is no room. Only the own alliance's members are ever named (D163).
import { PLACE_TILES } from "@/config/kvk-map";

import { ENGRAVED } from "./kvk-map-art-size";
import { marksOf, openedAt } from "./kvk-map-marks";
import { withOthers, type Tags } from "./kvk-map-others";
import { HALF, projectIn, PX, type Camera, type Size } from "./kvk-map-true-scale";
import { placeOf, type Filters, type Point, type SceneData } from "./kvk-map-view";
import type { Spot } from "./map-plan-edit";

type View = { cam: Camera; size: Size };

/** A mark: one spot, or several too close to tap apart (indexes in the plan's spots). A ring may stand off
 * its spots' place, beside the castle, with `place` where they are. */
export interface PlanMark extends Point {
  spots: number[];
  place?: Point;
}

const NONE: Filters = { band: [], shield: [] };

/** From this many pixels across a footprint, spots stand apart as buildings, never in rings: a building fits
 * on its own ground, and each one's 44 px handle reaches at most 4 px over the next. */
export const SPREAD_PX = 36;
/** From this many pixels across a footprint, every name is cut to its footprint's width rather than left
 * out: wide enough for about seven letters. */
const NAMES_PX = 60;

/** The spots at `idx` as the desk map's scene, so its grouping reads them: places only, no member's facts. */
const sceneOf = (spots: Spot[], idx: number[], castle: { x: number; y: number }): SceneData => ({
  dots: idx.map((i) => {
    const s = spots[i] as Spot;
    const none = { kills: null, facts: [], href: "", shieldText: null };
    return { uid: i, name: "", x: s.x, y: s.y, band: "unknown", shield: "unknown", ...none };
  }),
  absent: [],
  castle,
  clusters: [],
  hasGains: false,
  shields: false,
  reading: "",
  readingIndex: 0,
  timeline: { url: "", event: 0 },
});

/** The marks at the view: rings and buildings for the spots, each of `alone` (the selected spot and the
 * blocked ones) always a building of its own. */
export function planMarks(
  spots: Spot[],
  alone: Set<number>,
  view: View,
  castle: { x: number; y: number },
): PlanMark[] {
  // Once a footprint is SPREAD_PX wide, every building fits on its own ground: no rings.
  const spread = PLACE_TILES * view.cam.s >= SPREAD_PX;
  const idx = spots.flatMap((_, i) => (alone.has(i) || spread ? [] : [i]));
  const to = projectIn(view.cam, view.size);
  const grouped = marksOf(sceneOf(spots, idx, castle), view.cam, view.size, NONE).map((m) => ({
    cx: m.cx,
    cy: m.cy,
    spots: m.members.map((n) => idx[n] as number),
    ...(m.place ? { place: m.place } : {}),
  }));
  const lone = spots.flatMap((s, i) =>
    alone.has(i) || spread ? [{ ...to(s.x, s.y), spots: [i] }] : [],
  );
  return [...grouped, ...lone];
}

/** Where tapping a ring goes: the closer view that parts its spots (the desk map's rule), or null. */
export const ringOpened = (
  spots: Spot[],
  mark: PlanMark,
  view: View,
  castle: { x: number; y: number },
): Camera | null =>
  openedAt(
    sceneOf(spots, mark.spots, castle),
    mark.spots.map((_, n) => n),
    view.cam,
    view.size,
    NONE,
  );

/**
 * The tags at the view: each lone spot kept for a member gets its name (`nameOf`), the selected one placed
 * first; then the other alliances' "TAG · n" (`clusters`, none while the layer is off). Rings, the
 * footprints of the spots in them, and free spots have no tag but keep every tag off them. `boxes` and
 * `lines` start with the marks', in order; the other alliances' come last.
 */
export function planTags(
  spots: Spot[],
  marks: PlanMark[],
  selected: number | null,
  nameOf: (uid: number) => string | undefined,
  clusters: SceneData["clusters"],
  view: View,
  castle: { x: number; y: number },
): Tags {
  const sizes = { extent: ENGRAVED.extent, selected: ENGRAVED.selected };
  const lines = marks.map((m) => {
    const uid = m.spots.length === 1 ? spots[m.spots[0] as number]?.uid : null;
    const name = uid == null ? undefined : nameOf(uid);
    return name ? [name] : [];
  });
  const places = marks.map((m) =>
    placeOf(
      m,
      m.spots.length > 1 ? "group" : "house",
      m.spots.length === 1 && m.spots[0] === selected,
      PX,
      sizes,
    ),
  );
  // A ring's spots' footprints keep tags off them too (a lone spot's building already does).
  const to = projectIn(view.cam, view.size);
  const r = HALF * view.cam.s * Math.SQRT2;
  const under = marks.flatMap((m) =>
    m.spots.length > 1
      ? m.spots.map((i) => {
          const s = spots[i] as Spot;
          return { ...to(s.x, s.y), body: r, reach: r };
        })
      : [],
  );
  const first = marks.findIndex((m) => m.spots.length === 1 && m.spots[0] === selected);
  const all = { lines: [...lines, ...under.map(() => [])], places: [...places, ...under], first };
  // Up close, buildings side by side: each name fits its footprint's width, cut with "…" (a narrower ground
  // keeps the desk map's rule: a name with no room is left out until a closer zoom or a tap).
  const side = PLACE_TILES * view.cam.s;
  return withOthers(clusters, all, view, castle, side >= NAMES_PX ? side - 4 : undefined);
}
