// Other alliances' tags on the engraved plot (A2, issue 928), one rule for the desk's KvK and Now maps and the
// map planner (issue 1093): each alliance's "TAG · n" is placed with the marks' own tags, before them (after a
// chosen mark), and never over a mark; with no room it tries its tag alone, and one shown by its tag alone or
// with no room for that is named with its count in the "Other alliances in view" line under the map. Only
// centres and sizes: never a member of another alliance (D163).
import { ENGRAVED } from "./kvk-map-art-size";
import { measured, TAG_PAD, textScale } from "./kvk-map-measure";
import { labelRoom } from "./kvk-map-sheet";
import { castleSide, projectIn, PX, type Camera, type Size } from "./kvk-map-true-scale";
import {
  labelsOf,
  placeOf,
  roomIn,
  type LabelBox,
  type Place,
  type Room,
  type SceneData,
} from "./kvk-map-view";

/** Each mark's lines and where its tag goes, then the other alliances'. */
export interface Tags {
  lines: string[][];
  boxes: (LabelBox | null)[];
  /** Other alliances on the plot with no room for "TAG · n": named with their count in a line under the map,
   * so the count is never lost (issue 1081). */
  unlabelled: SceneData["clusters"];
  /** Where each of the war room's planned cities' tags goes (`withOthers`' `cities`), or null. */
  cities: (LabelBox | null)[];
}

/** Whether a mark's point is on the plot. */
export const onPlot = (m: { cx: number; cy: number }, size: Size) =>
  m.cx >= 0 && m.cx <= size.w && m.cy >= 0 && m.cy <= size.h;

/** The engraved plot's room for tags at a view, in pixels, at the reader's text size. */
function tagRoomOf(cam: Camera, size: Size): Room {
  const { box, avoid } = labelRoom(cam, size);
  const wide = roomIn(box, PX, castleSide(cam) * ENGRAVED.castleSpan + 2 * PX, avoid, true);
  const text = textScale();
  return {
    ...wide,
    line: wide.line * text,
    // A name's tag holds about 8.6 of its 12 px letters' height before "…", as the prototype's.
    nameMax: (12 * 8.6 + TAG_PAD) * text,
    measure: (line: string) => measured(line, text) ?? (line.length * wide.letter + TAG_PAD) * text,
  };
}

/**
 * The marks' tags (`lines`, `places`, `first`: the chosen mark's index or -1) with the other alliances' at
 * the view, and the war room's planned cities' (`cities`, placed after the alliances'). A mark with no lines
 * gets no tag but keeps every tag off it.
 */
export function withOthers(
  clusters: SceneData["clusters"],
  marks: { lines: string[][]; places: Place[]; first: number },
  view: { cam: Camera; size: Size },
  castle: { x: number; y: number },
  cities: { lines: string[][]; places: Place[] } = { lines: [], places: [] },
): Tags {
  const { cam, size } = view;
  const to = projectIn(cam, size);
  const points = clusters.map((c) => to(c.x, c.y));
  const sizes = { extent: ENGRAVED.extent, selected: ENGRAVED.selected };
  // Other alliances' labels are placed before the members' (after the chosen member's), and never dropped
  // (panel, round 2): an alliance's mark always says which it is.
  const lines = [...clusters.map((c) => [c.label]), ...cities.lines, ...marks.lines];
  const places = [
    ...points.map((p) => placeOf(p, "cluster", false, PX, sizes)),
    ...cities.places,
    ...marks.places,
  ];
  const n = clusters.length;
  const m = n + cities.lines.length;
  const first = marks.first < 0 ? -1 : m + marks.first;
  const room = tagRoomOf(cam, size);
  const at = to(castle.x, castle.y);
  // An alliance's label never covers a member's mark (labelsOf keeps every label off the other marks); one
  // with no room for "TAG · n" tries its tag alone; either way short of "TAG · n", it is named under the map.
  let all = labelsOf(lines, places, at, first, room);
  if (all.slice(0, n).some((b) => b === null)) {
    clusters.forEach((c, i) => void (all[i] === null && (lines[i] = [c.tag])));
    all = labelsOf(lines, places, at, first, room);
  }
  const unlabelled = clusters.filter(
    (c, i) =>
      (all[i] === null || lines[i]?.[0] !== c.label) &&
      onPlot(points[i] as { cx: number; cy: number }, size),
  );
  return {
    lines: [...lines.slice(m), ...lines.slice(0, n)],
    boxes: [...all.slice(m), ...all.slice(0, n)],
    unlabelled,
    cities: all.slice(n, m),
  };
}
