// Kills by time's range from the URL (2026-11-28): which two of an event's readings (lib/queries/kills-range.ts)
// a link names, the reading a range to the End runs to while the event runs, and the nearest complete or usable
// readings. Pure.
import { z } from "zod";

import type { RangeRead } from "./kills-range";
import { RANGE_PARAMS } from "./kills-range-params";

const KEY = z.union([
  z.literal("start"),
  z.literal("end"),
  z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/),
]);
const PARAMS = z.object({ [RANGE_PARAMS.from]: KEY, [RANGE_PARAMS.to]: KEY });

/** The event has no End yet: its last reading is not the last one it will have. */
export const isRunning = (reads: readonly RangeRead[]) => reads.at(-1)?.kind !== "after";

/** The reading a range to the End runs to: the End, or while there is none the newest usable reading after
 * the Start (the newest at all when none is usable). */
export const latestRead = (reads: readonly RangeRead[]): RangeRead | undefined =>
  (isRunning(reads) ? reads.findLast((r) => r.kind === "sample" && r.usable) : undefined) ??
  reads.at(-1);

/** The readings a range covers. `toKey`: the later one as the URL keeps it. While the event runs that is
 * `end` for the newest reading, or a slot still ahead, so the same address moves on with each new reading. */
export interface PickedRange {
  from: RangeRead;
  to: RangeRead;
  toKey: string;
}

/** The URL's later reading. `end`: `latestRead`. A slot that was read: that one. A slot that was not (still
 * ahead, missed, or after an early End): the newest usable reading before it. */
function pickTo(reads: readonly RangeRead[], key: string): Omit<PickedRange, "from"> | null {
  const latest = latestRead(reads);
  if (!latest) return null;
  if (key === "end") return { to: latest, toKey: key };
  const exact = reads.find((r) => r.key === key);
  if (exact) return { to: exact, toKey: key };
  const slot = Date.parse(key);
  const to = reads.findLast((r) => r.usable && r.at.getTime() <= slot);
  if (!to) return null;
  const ahead = isRunning(reads) && (reads.at(-1) as RangeRead).at.getTime() < slot;
  return { to, toKey: ahead ? key : to.key };
}

/**
 * The two readings the URL names, from earlier to later; else the first reading and the End, or the newest
 * reading while the event runs. Null with fewer than two readings.
 */
export function pickRange(
  reads: readonly RangeRead[],
  search: Record<string, unknown>,
): PickedRange | null {
  const [first, last] = [reads[0], latestRead(reads)];
  if (!first || !last || first === last) return null;
  const parsed = PARAMS.safeParse(search);
  if (parsed.success) {
    const from = reads.find((r) => r.key === parsed.data[RANGE_PARAMS.from]);
    const picked = pickTo(reads, parsed.data[RANGE_PARAMS.to]);
    if (from && picked && reads.indexOf(from) < reads.indexOf(picked.to))
      return { from, ...picked };
  }
  return { from: first, to: last, toKey: "end" };
}

/**
 * The latest range up to `range`'s end whose two readings have each of the event's alliances, from its own
 * start when that has, else from the nearest such reading before it, else from the first one; null when there
 * is none. The rows between two windows (D160) are not checked here: `killsRange`'s `coverage` is.
 */
export function completeRange(
  reads: readonly RangeRead[],
  range: PickedRange,
): Pick<PickedRange, "from" | "to"> | null {
  const full = reads.slice(0, reads.indexOf(range.to) + 1).filter((r) => r.full);
  const upTo = reads.slice(0, reads.indexOf(range.from) + 1);
  const from = full.findLast((r) => upTo.includes(r)) ?? full[0];
  const to = full.at(-1);
  return from && to && from !== to ? { from, to } : null;
}

/** The usable reading nearest in time to `target` among `candidates`; the earlier one on a tie. */
export function nearestUsable(
  candidates: readonly RangeRead[],
  target: RangeRead,
): RangeRead | null {
  let best: RangeRead | null = null;
  for (const r of candidates) {
    if (!r.usable) continue;
    const d = Math.abs(r.at.getTime() - target.at.getTime());
    if (!best || d < Math.abs(best.at.getTime() - target.at.getTime())) best = r;
  }
  return best;
}
