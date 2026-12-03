// The map plan's PNG laid out for a phone in Discord (owner's feedback, 2026-12-03): a member opens it, finds
// their name or number, and goes to that X, Y in the game. The picture frames the formation itself, never the
// whole plan: spots in groups of fewer than FAR_MAX + 1, apart from the biggest group, are far spots, listed as
// text with their X, Y and never drawn, so one far spot never shrinks the formation. A group wider or taller
// than one sheet holds at TILE_MIN pixels a tile is cut into sheets along whole rows and columns of spots.
// Pure layout, no canvas: map-plan-png.ts draws it.
import { HALF } from "./kvk-map-true-scale";
import { byNumber, type Spot } from "./map-plan-edit";

/** Spots whose centres are at most this many tiles apart on both axes are one group. */
export const LINK_TILES = 15;
/** A group of at most this many spots, apart from the biggest, is listed as far spots, never drawn. */
export const FAR_MAX = 3;
/** The smallest and largest tile on a sheet, in pixels: at the smallest, a spot is 84 pixels across. */
export const TILE_MIN = 28;
export const TILE_MAX = 48;
/** Tiles of margin round a sheet's spots. */
export const MARGIN = 1;
/** A sheet's map, at most, in pixels. */
export const MAP_W = 980;
export const MAP_H = 1300;

export interface Frame {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}
/** One sheet: its own spots (indexes, by number), what it frames, and its tile in pixels. */
export interface Sheet {
  spots: number[];
  frame: Frame;
  tile: number;
}

const chebyshev = (a: Spot, b: Spot) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** The spots in groups: each spot with every spot within LINK_TILES of one in its group. Biggest first. */
export function groupsOf(spots: Spot[]): number[][] {
  const group = spots.map(() => -1);
  const groups: number[][] = [];
  spots.forEach((_, start) => {
    if (group[start] !== -1) return;
    const members = [start];
    group[start] = groups.length;
    for (let k = 0; k < members.length; k++) {
      const a = spots[members[k] as number] as Spot;
      spots.forEach((b, j) => {
        if (group[j] === -1 && chebyshev(a, b) <= LINK_TILES) {
          group[j] = groups.length;
          members.push(j);
        }
      });
    }
    groups.push(members);
  });
  return groups.sort((a, b) => b.length - a.length);
}

/** Cuts `idx` across (columns) or `down` (rows) into runs of whole rows (or columns) at most `most` tiles across with their
 * margin: as few runs as `most` allows, as even as the rows allow. */
function cut(spots: Spot[], idx: number[], down: boolean, most: number): number[][] {
  // Rows from the top of the map (the highest Y) and columns from the left.
  const at = (i: number) => (down ? -(spots[i] as Spot).y : (spots[i] as Spot).x);
  const sorted = [...idx].sort((a, b) => at(a) - at(b));
  const runsAt = (limit: number) => {
    const runs: number[][] = [];
    let from = 0;
    for (const i of sorted) {
      const run = runs.at(-1);
      if (run && at(i) - from + 2 * HALF + 2 * MARGIN <= limit) run.push(i);
      else {
        runs.push([i]);
        from = at(i);
      }
    }
    return runs;
  };
  const fewest = runsAt(most).length;
  for (let limit = 2 * HALF + 2 * MARGIN; ; limit++) {
    const runs = runsAt(limit);
    if (runs.length <= fewest) return runs;
  }
}

const frameOf = (spots: Spot[], idx: number[]): Frame => {
  const xs = idx.map((i) => (spots[i] as Spot).x);
  const ys = idx.map((i) => (spots[i] as Spot).y);
  const pad = HALF + MARGIN;
  return {
    x1: Math.min(...xs) - pad,
    x2: Math.max(...xs) + pad,
    y1: Math.min(...ys) - pad,
    y2: Math.max(...ys) + pad,
  };
};

/** The sheets and the far spots (indexes, by number). */
export function sheetsOf(spots: Spot[]): { sheets: Sheet[]; far: number[] } {
  const groups = groupsOf(spots);
  const drawn = groups.filter((g, n) => n === 0 || g.length > FAR_MAX);
  const far = groups.filter((g) => !drawn.includes(g)).flat();
  const sheets = drawn.flatMap((group) => {
    const columns = cut(spots, group, false, Math.floor(MAP_W / TILE_MIN));
    const widest = Math.max(...columns.map((c) => frameOf(spots, c)).map((f) => f.x2 - f.x1));
    const tile = Math.max(TILE_MIN, Math.min(TILE_MAX, Math.floor(MAP_W / widest)));
    return columns.flatMap((column) =>
      cut(spots, column, true, Math.floor(MAP_H / tile)).map((run) => ({
        spots: inOrder(spots, run),
        frame: frameOf(spots, run),
        tile,
      })),
    );
  });
  return { sheets, far: inOrder(spots, far) };
}

const inOrder = (spots: Spot[], idx: number[]) => {
  const has = new Set(idx);
  return byNumber(spots).filter((i) => has.has(i));
};

/** The name list: every spot kept for a member, by name (the reader's alphabet), then by number. */
export function byName(spots: Spot[], nameOf: (s: Spot) => string | undefined, locale: string) {
  const named = byNumber(spots).filter((i) => nameOf(spots[i] as Spot) !== undefined);
  const name = (i: number) => nameOf(spots[i] as Spot) as string;
  return named.sort((a, b) => name(a).localeCompare(name(b), locale, { sensitivity: "base" }));
}
