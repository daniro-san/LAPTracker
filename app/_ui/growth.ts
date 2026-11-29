// The growth card's ranges and change lines (issue 822), shared by the alliance page and the player page
// (issue 824). Daily reads only: no 1d range, as the site reads once a day.
import { daysBetween } from "@/lib/calendar-time";
import type { Dictionary } from "@/lib/copy";
import { GROWTH_RANGES, type GrowthRange } from "@/lib/growth-range";
import { fill } from "@/lib/words";

import { signOf } from "./format";

export { GROWTH_RANGES, inRange, type GrowthRange } from "@/lib/growth-range";
export const DEFAULT_RANGE: GrowthRange = 30;

/** `?range=7d` → 7; anything else is the default. */
export const rangeOf = (value: unknown): GrowthRange =>
  GROWTH_RANGES.find((r) => value === `${r}d`) ?? DEFAULT_RANGE;

/** `+258.8M over 7 days`: the range's last value less its first, over the days between them. Null with fewer
 * than two points, so an unknown change is left out, and when the last one's data is newer but its day is not
 * (a lookup just after midnight can store data from before it, D133). */
export function changeLine(
  points: { day: string; value: number }[],
  format: (n: number) => string,
  copy: Dictionary,
): string | null {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || first === last) return null;
  const change = last.value - first.value;
  const n = daysBetween(first.day, last.day);
  if (n < 1) return null;
  const words = copy.alliancePage;
  if (change === 0) return fill(n === 1 ? words.sameOne : words.same, { n });
  const text = `${signOf(change)}${format(Math.abs(change))}`;
  return fill(n === 1 ? words.overOne : words.over, { change: text, n });
}
