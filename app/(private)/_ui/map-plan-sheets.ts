// The map plan's PNG laid out for a phone in Discord (owner's feedback, 2026-12-03): a member opens it, finds
// their name or number, and goes to that X, Y in the game. The picture frames the formation itself, never the
// whole plan. Spots within LINK_TILES of each other form a group; when any group has more than FAR_MAX spots,
// the smaller groups are far spots, listed as text with their X, Y and never drawn, so one far spot never
// shrinks the formation (when none has, every group is drawn). Each drawn group is cut into parts along whole
// columns and rows of spots, so a part is at most MAP_W × MAP_H pixels at TILE_MIN or more a tile and holds
// at most PART_MAX spots: as few parts as that allows, with the least empty ground. Pure layout, no canvas:
// map-plan-png.ts draws it.
import { HALF } from "./kvk-map-true-scale";
import { byNumber, type Spot } from "./map-plan-edit";

/** Spots whose centres are at most this many tiles apart on both axes are one group. */
export const LINK_TILES = 15;
/** While a bigger group exists, a group of at most this many spots is listed as far spots, never drawn. */
export const FAR_MAX = 3;
/** The smallest and largest tile on a part, in pixels: at the smallest, a spot is 108 pixels across. */
export const TILE_MIN = 36;
export const TILE_MAX = 48;
/** Tiles of margin round a part's spots. */
export const MARGIN = 0.5;
/** A part's map, at most, in pixels, and its spots at most, so its list stays a phone's screen or two. */
export const MAP_W = 940;
export const MAP_H = 1100;
export const PART_MAX = 32;

export interface Frame {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}
/** One part: its own spots (indexes, by number), what it frames, and its tile in pixels. */
export interface Sheet {
  spots: number[];
  frame: Frame;
  tile: number;
}

const chebyshev = (a: Spot, b: Spot) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** The spots in groups: each spot with every spot within LINK_TILES of one in its group. Biggest first, then
 * by their lowest number, so the order never depends on the spots' order. */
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
  const lowest = (g: number[]) => Math.min(...g.map((i) => (spots[i] as Spot).n));
  return groups.sort((a, b) => b.length - a.length || lowest(a) - lowest(b));
}

export const frameOf = (spots: Spot[], idx: number[]): Frame => {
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

/** The tiles a cut leaves empty: each run's frame less its spots' grounds. */
const emptyOf = (spots: Spot[], runs: number[][]) =>
  runs.reduce((sum, run) => {
    const f = frameOf(spots, run);
    return sum + (f.x2 - f.x1) * (f.y2 - f.y1) - run.length * (2 * HALF) ** 2;
  }, 0);

/**
 * Cuts `idx` into runs of whole columns (or, `down`, whole rows from the top), each at most `most` tiles across
 * with its margin and at most `cap` spots: as few runs as those allow and, among the cuts with that many, the
 * one with the least empty ground.
 */
function cut(spots: Spot[], idx: number[], down: boolean, most: number, cap = Infinity) {
  const at = (i: number) => (down ? -(spots[i] as Spot).y : (spots[i] as Spot).x);
  const lines = new Map<number, number[]>();
  for (const i of [...idx].sort((a, b) => at(a) - at(b)))
    lines.set(at(i), [...(lines.get(at(i)) ?? []), i]);
  const runsAt = (limit: number) => {
    const runs: number[][] = [];
    let from = 0;
    for (const [v, line] of lines) {
      const run = runs.at(-1);
      if (run && v - from + 2 * HALF + 2 * MARGIN <= limit && run.length + line.length <= cap)
        run.push(...line);
      else {
        runs.push([...line]);
        from = v;
      }
    }
    return runs;
  };
  const fewest = runsAt(most).length;
  let best = runsAt(most);
  for (let limit = Math.ceil(2 * HALF + 2 * MARGIN); limit < most; limit++) {
    const runs = runsAt(limit);
    if (runs.length === fewest && emptyOf(spots, runs) < emptyOf(spots, best)) best = runs;
  }
  return best;
}

/** The parts and the far spots (indexes, by number). */
export function sheetsOf(spots: Spot[]): { sheets: Sheet[]; far: number[] } {
  const groups = groupsOf(spots);
  const big = groups.filter((g) => g.length > FAR_MAX);
  const drawn = big.length ? big : groups;
  const far = groups.filter((g) => !drawn.includes(g)).flat();
  const sheets = drawn.flatMap((group) => {
    const columns = cut(spots, group, false, Math.floor(MAP_W / TILE_MIN));
    const widest = Math.max(...columns.map((c) => frameOf(spots, c)).map((f) => f.x2 - f.x1));
    const tile = Math.max(TILE_MIN, Math.min(TILE_MAX, Math.floor(MAP_W / widest)));
    return columns.flatMap((column) =>
      cut(spots, column, true, Math.floor(MAP_H / tile), PART_MAX).map((run) => ({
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

/** The name list: every spot kept for a member, by name in the reader's alphabet, leading symbols left out
 * ("~~Night~~" under N) and numbers read as numbers ("Raven5" before "Raven18"), then by number. */
export function byName(spots: Spot[], nameOf: (s: Spot) => string | undefined, locale: string) {
  const named = byNumber(spots).filter((i) => nameOf(spots[i] as Spot) !== undefined);
  const name = (i: number) => {
    const whole = nameOf(spots[i] as Spot) as string;
    return whole.replace(/^[^\p{L}\p{N}]+/u, "") || whole;
  };
  const order = { sensitivity: "base", numeric: true } as const;
  return named.sort((a, b) => name(a).localeCompare(name(b), locale, order));
}
