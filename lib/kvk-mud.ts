// "Fighting in the mud" (issue 1005, D163 amendments 2026-11-29): the one rule for whether a city stands in
// the castle zone, for the desk (lib/private/kvk-mud.ts, on its members' history rows) and the public event
// page (lib/queries/kvk-mud.ts, on sample places, in SQL so no place leaves the database). Both evaluators are
// built from the same square (MUD, config/kvk-map.ts), and a test holds them equal. The desk map's distance in
// words (issue 1044) is the same rule's distance to that square. Pure.
import { sql, type SQL } from "drizzle-orm";

import { MUD } from "../config/kvk-map";
import { fill, plural } from "./words";

/** The readings' grid: every 15 minutes from the hour, as the event's samples (D69). */
export const MUD_SLOT_MIN = 15;
export const MUD_SLOT_MS = MUD_SLOT_MIN * 60_000;

/** Tiles lo to hi on one axis, edges included. */
export interface Span {
  lo: number;
  hi: number;
}

/** How many tiles a place stands outside a square of tiles `x` on X and `y` on Y: the larger of its X and Y
 * distances to it; 0 on it or inside. */
export const tilesFrom = (p: { x: number; y: number }, x: Span, y: Span = x) =>
  Math.max(0, x.lo - p.x, p.x - x.hi, y.lo - p.y, p.y - y.hi);

/** How many tiles a city stands outside the mud's square (MUD); 0 on it or inside. */
export const tilesFromMud = (p: { x: number; y: number }) => tilesFrom(p, MUD);

/** Whether a city stands inside the mud's square, edges included. */
export const inTheMud = (p: { x: number; y: number }) => tilesFromMud(p) === 0;

/** The words for where a place stands from the mud. */
export interface MudWords {
  in: string;
  /** "{n} tile(s) from the mud", by `plural` in `locale`. */
  away: { one: string; other: string };
  locale: string;
}

/** "In the mud", or "N tiles from the mud" (issue 1044). */
export function mudWords(p: { x: number; y: number }, words: MudWords): string {
  const n = tilesFromMud(p);
  return n === 0 ? words.in : fill(plural(n, words.away, words.locale), { n });
}

/** `inTheMud` as an SQL condition on two integer expressions; null when either is null. */
export const inTheMudSql = (x: SQL, y: SQL): SQL => {
  const [lo, hi] = [sql.raw(String(MUD.lo)), sql.raw(String(MUD.hi))];
  return sql`(${x} between ${lo} and ${hi} and ${y} between ${lo} and ${hi})`;
};
