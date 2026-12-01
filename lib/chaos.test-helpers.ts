// Test-only: Origin of the Curse 2026-12-05 from the real schedule, its ticks and /admin's presses (issue 951).
// Server time is UTC−2: its windows are 00:00–00:45 and 12:15–13:15 ST.
import { expect } from "vitest";

import { TEST_ENV, testContext } from "./app-context.test-helpers";
import type { Db } from "./db";
import { findOrCreateEvent, getEventInfo } from "./repo/events";
import { ORIGIN } from "./rerun.test-helpers";
import { executeSnapshot } from "./run";
import { eventsAround } from "./schedule";
import { runTick } from "./tick";

/** SNAPSHOT_WINDOW_MIN without the 45-minute limits, to test the rule of window 2's Before (12:15) alone. */
export const NO_LATE_LIMIT = 24 * 60;

const CFG = { ...TEST_ENV, SAMPLE_EVERY_MIN: 15 };
/** A time on Saturday 2026-12-05, UTC: "02:00" is 00:00 ST. */
export const utc = (hhmm: string) => new Date(`2026-12-05T${hhmm}:00Z`);
export const W1_END = utc("02:45"); // 00:45 ST
export const W2_START = utc("14:15"); // 12:15 ST

/** The scheduled event of 2026-12-05 from the real schedule, and a context at `hhmm` UTC. `lateMin` is
 * SNAPSHOT_WINDOW_MIN. */
export async function chaos(db: Db, hhmm: string, lateMin = 45) {
  const t = testContext(db, { ...CFG, SNAPSHOT_WINDOW_MIN: lateMin });
  t.clock.now = utc(hhmm);
  const planned = eventsAround(t.clock.now, CFG).find((e) => e.windows.length === 2);
  if (!planned) throw new Error("no Origin of the Curse in the schedule");
  expect(planned.windows).toEqual([
    { beforeAt: utc("02:00"), afterAt: W1_END },
    { beforeAt: W2_START, afterAt: utc("15:15") },
  ]);
  const event = await findOrCreateEvent(db, planned);
  const press = async (
    phase: "before" | "after",
    options: { force?: boolean; stale?: boolean; window?: number } = {},
  ) => {
    const info = await getEventInfo(db, event.id);
    if (!info) throw new Error("event gone");
    return executeSnapshot(t.ctx, db, {
      event: info,
      phase,
      window: options.window ?? 1,
      force: options.force ?? false,
      stale: options.stale ?? false,
      origin: ORIGIN,
    });
  };
  const tickAt = async (time: string) => {
    t.clock.now = new Date(utc(time).getTime() + 20_000);
    return runTick(t.ctx, db, ORIGIN);
  };
  return { ...t, event, press, tickAt };
}
