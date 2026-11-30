// The growth card's ranges (issue 822), shared by the chart (app/_ui/growth.ts) and the player's summary above
// it (lib/queries/player-progress.ts), so both take the same daily reads (issue 969).
import { addDays } from "./calendar-time";

export const GROWTH_RANGES = [7, 30, 90] as const;
export type GrowthRange = (typeof GROWTH_RANGES)[number];

/** The points of the `days` days up to the newest one, both ends included; oldest first in, oldest first out. */
export function inRange<T extends { day: string }>(points: T[], days: number): T[] {
  const last = points.at(-1);
  if (!last) return [];
  const from = addDays(last.day, -days);
  return points.filter((p) => p.day >= from);
}
