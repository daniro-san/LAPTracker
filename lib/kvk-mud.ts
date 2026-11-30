// "Fighting in the mud" (issue 1005, D163 amendments 2026-11-29): the one rule for whether a city stands in
// the castle zone, for the desk (lib/private/kvk-mud.ts, on its members' history rows) and the public event
// page (lib/queries/kvk-mud.ts, on sample places, in SQL so no place leaves the database). Both evaluators are
// built from the same points and distance (config/kvk-map.ts), and a test holds them equal. The desk map's
// distance in words (issue 1044) is the same rule's distance past MUD_TILES. Pure.
import { sql, type SQL } from "drizzle-orm";

import { CASTLE_ZONE, MUD_TILES } from "../config/kvk-map";
import { fill, plural } from "./words";

/** The readings' grid: every 15 minutes from the hour, as the event's samples (D69). */
export const MUD_SLOT_MIN = 15;
export const MUD_SLOT_MS = MUD_SLOT_MIN * 60_000;

/** How many tiles a city stands outside the mud: its distance to the nearest castle-zone point (the larger
 * of |dx| and |dy|) past MUD_TILES; 0 in the mud. */
export const tilesFromMud = (p: { x: number; y: number }) =>
  Math.max(
    0,
    Math.min(...CASTLE_ZONE.map((c) => Math.max(Math.abs(p.x - c.x), Math.abs(p.y - c.y)))) -
      MUD_TILES,
  );

/** Whether a city stands within MUD_TILES of a castle-zone point. */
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
export const inTheMudSql = (x: SQL, y: SQL): SQL =>
  sql`(${sql.join(
    CASTLE_ZONE.map(
      (c) =>
        sql`greatest(abs(${x} - ${sql.raw(String(c.x))}), abs(${y} - ${sql.raw(String(c.y))})) <= ${sql.raw(String(MUD_TILES))}`,
    ),
    sql` or `,
  )})`;
