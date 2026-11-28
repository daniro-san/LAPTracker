// Which of an event's alliances a view has and which it is missing (PR 945). The expected ones are the
// event's own list (`events.alliance_ids`, the copy its Start's run made of the tracked set, D133), never the
// rows found: a reading that stopped early (its deadline, a 429, the quota) has no row for the alliances it
// did not reach. One place, so the pages, the pictures and the Discord messages name the same ones.
import { inArray, sql } from "drizzle-orm";

import type { Db } from "../db";
import { events } from "../schema";

/**
 * Each event's alliances in its list's order; null when the list cannot be trusted: it is empty, or a stored
 * row is of an alliance that is not on it. It is never guessed from the rows. Only a code is logged.
 */
export async function expectedAlliances(
  db: Db,
  eventIds: readonly number[],
): Promise<Map<number, number[] | null>> {
  if (eventIds.length === 0) return new Map();
  const rows = await db
    .select({
      id: events.id,
      ids: events.allianceIds,
      unlisted: sql<boolean>`exists (
        select 1 from snapshots s join alliance_snapshots a on a.snapshot_id = s.id
        where s.event_id = "events"."id" and a.union_id <> all("events"."alliance_ids")
      )`,
    })
    .from(events)
    .where(inArray(events.id, [...eventIds]));
  return new Map(
    rows.map(({ id, ids, unlisted }) => {
      if (ids.length > 0 && unlisted) console.warn("event.alliance_list", { code: "unlisted" });
      return [id, ids.length === 0 || unlisted ? null : ids];
    }),
  );
}

export interface Coverage {
  /** How many alliances the event has; null when its list cannot be trusted. */
  expected: number | null;
  /** The alliances the view's figures are from. */
  covered: number[];
  /** The event's other alliances; none when `expected` is null. */
  missing: number[];
}

export function coverageOf(
  expected: readonly number[] | null,
  covered: Iterable<number>,
): Coverage {
  const has = new Set(covered);
  return {
    expected: expected?.length ?? null,
    covered: [...has].sort((a, b) => a - b),
    missing: (expected ?? []).filter((id) => !has.has(id)),
  };
}
