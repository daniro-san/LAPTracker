// The time of a player read's data (issue 971). A /v1/players answer is usually the tracker's saved copy,
// often about a day old, so our `read_at` is when we asked, never when the data was true. A field with its
// own time uses it: the map scan's `map_updated_at` (shield), `last_seen_at`, a history row's `observed_at`,
// a squad's `seen_at`. The other facts (might, kills, VIP, alliance, server, language) take the copy's
// time: `read_at` less the age the answer states (`age_seconds`). With no age stated, the time is unknown
// (null), never `read_at`.
import { sql, type AnyColumn } from "drizzle-orm";

/** The copy's time: `readAt` less the stated age in seconds; null when no usable age is stated. */
export function copyTimeOf(readAt: Date, ageSeconds: number | null): Date | null {
  if (ageSeconds === null || !Number.isFinite(ageSeconds) || ageSeconds < 0) return null;
  return new Date(readAt.getTime() - Math.round(ageSeconds * 1000));
}

/**
 * The SQL order "newest data first" on a data-time column: a read with an unknown time comes after every
 * read with a known one (Postgres puts nulls first in a plain `desc`). Callers add `read_at` after it.
 */
export const newestDataFirst = (time: AnyColumn) => sql`${time} desc nulls last`;
