// The one-off check of kills gained (D173, issue 929, part V2): before any page uses the new figures, the real
// readers run in production on stored public events, and their answers are compared with an independent SQL's
// in memory (lib/kills-check-run.ts). Off until KILLS_CHECK_WINDOW has dates.
// - When: in its own `after`, only on a tick that opened the database anyway, Monday to Friday in server time,
//   never during an event window, a reading, the daily read or a squads queue. Each tick takes at most one
//   window's finished End, once per version and End (a crash included), and no more Ends than the release
//   allows. A crash, a timeout or a check over 90 s stops every End until the version changes.
// - What: the window's readings; and on the ranges KILLS_PLAN_SQL picks (at most 8) every alliance, member,
//   status, figure, place and list order, the totals, and every player's timeline. Both sides read one
//   database state: the readers run inside this check's read-only repeatable-read transaction.
// - What it stores: one `kills.check` row in run_logs, with counts, fixed codes, the code version, and the id,
//   state and finish time of each reading it used. Never a figure, a name, a player's uid, a tag, a digest or
//   an error's text. `pass` means the two agree on everything that must be checked, also on an incomplete End;
//   with nothing at all to compare, only when that is proved (`nothing_usable`).
//   A difference is `mismatch`; a missing or empty check, or a row off the event's list, is `not_proven`.
// - Cost: no upstream call, cache or secret. It stops at 120 s, 120 statements, 120,000 stored values or a 1 MB
//   result, and at the first failure.
// REMOVE (PR G): this file, lib/kills-check-run.ts, lib/kills-check-sql.ts, lib/kills-calc-sql.ts,
// lib/kills-steps-sql.ts, lib/kills-compare.ts, lib/repo/kills-checks.ts, scripts/kills-proof.sql, `windowTimelines` in
// lib/queries/kills.ts, their tests and the call in app/api/tick/route.ts. Keep the rest of
// lib/queries/kills.ts.
import { after } from "next/server";

import type { AppContext } from "./app-context";
import type { Db } from "./db";
import type { Env } from "./env";
import {
  CHECK_LIMITS,
  compareEnd,
  noCounts,
  stopping,
  type Counts,
  type Limits,
  type Reason,
  type Stop,
} from "./kills-check-run";
import { redact } from "./redact";
import { claimKillsCheck, finishKillsCheck, type KillsCheckEnd } from "./repo/kills-checks";
import { dailyReadDue, inEventWindow, serverWeekday, type ScheduleConfig } from "./schedule";

/** Raise it to check every End again: after any change to a rule, a query, or how rows are saved. */
export const KILLS_CHECK_VERSION = 2;

/**
 * When the check may run, as UTC instants (`2026-12-08T10:00:00Z`), and how many Ends this version may check
 * in all: 1 first, then the rest once that one was looked at. Null: it is off. Set by the release.
 */
export const KILLS_CHECK_WINDOW: { from: string; to: string; ends: number } | null = {
  // First run (orchestrator, owner's go-ahead 2026-11-30): one End, Monday to Friday before Origin of the Curse.
  // The first End (6 Nov) passed on 2026-11-30 at 18:00 UTC with no mismatch, so every public End may be checked (5).
  from: "2026-11-30T15:30:00Z",
  to: "2026-12-04T20:00:00Z",
  ends: 5,
};

/** No check starts this close to an event, or this soon after one that hasn't finished. */
const QUIET_MS = 5 * 60_000;

/** A row that still says `started` can be another tick's running check: twice the tick's maxDuration, 300 s,
 * so that two servers' clocks can't make it look finished. */
const BUSY_MS = 10 * 60_000;

/** A check that took longer stops the rest: someone has to decide again. */
const SLOW_MS = 90_000;

/**
 * The tick stops waiting for a check this long after it began, whatever its connection does. `query_timeout`
 * can't do it: it has to allow one statement all of CHECK_LIMITS.ms, and the rollback waits for it again.
 */
const ABANDON_MS = CHECK_LIMITS.ms + 10_000;

/** Every type of range was compared or doesn't exist, and something was compared at all, or it is proved that
 * nothing could be. */
function coverage(counts: Counts): Reason | null {
  const types = Object.values(counts.range_types);
  if (counts.nothing_usable) {
    const none = types.every((t) => t.state === "does_not_exist" && t.reason !== null);
    return none && counts.readings > 0 ? null : "incomplete_coverage";
  }
  const compared = [counts.ranges, counts.alliances, counts.members, counts.timelines];
  if (Math.min(...compared) === 0) return "nothing_compared";
  const missing = types.some((t) => t.state === "not_proven");
  return missing || counts.ranges < counts.ranges_planned ? "incomplete_coverage" : null;
}

/** The verdict on a run that reached its end, or stopped with a reason. */
function verdict(counts: Counts, stopped: Reason | null) {
  const { bad_gain = 0, ...differences } = counts.mismatches;
  if (Object.keys(differences).length > 0) return { result: "mismatch", reason: stopped };
  const reason =
    stopped ??
    (bad_gain > 0 ? "bad_gain" : null) ??
    coverage(counts) ??
    (counts.off_list > 0 ? "off_list" : null);
  return { result: reason ? "not_proven" : "pass", reason };
}

export interface KillsCheckDeps {
  now: () => Date;
  env: Pick<ScheduleConfig, "SNAPSHOT_WINDOW_MIN"> & Pick<Env, "VERCEL_GIT_COMMIT_SHA">;
  /** KILLS_CHECK_WINDOW's. */
  ends: number;
}

/** Checks the next End, if any: "none" when there is nothing to do, else what its row now says. */
export async function killsCheck(
  db: Db,
  deps: KillsCheckDeps,
  limits: Limits = CHECK_LIMITS,
): Promise<string> {
  const started = performance.now();
  const base = (end: KillsCheckEnd) => ({
    version: KILLS_CHECK_VERSION,
    code_version: deps.env.VERCEL_GIT_COMMIT_SHA ?? null,
    end_finished_at: end.finishedAt,
  });
  const rules = {
    version: KILLS_CHECK_VERSION,
    ends: deps.ends,
    quietMs: QUIET_MS,
    busyMs: BUSY_MS,
    slowMs: SLOW_MS,
    windowMs: deps.env.SNAPSHOT_WINDOW_MIN * 60_000,
  };
  const claim = await claimKillsCheck(db, deps.now(), rules, (end) => ({
    ...base(end),
    result: "not_proven",
    reason: "started",
  }));
  if (!claim) return "none";
  const counts = noCounts();
  const reason = await stopping("sql_failed", () =>
    compareEnd(db, claim.end, { counts, limits, deadline: started + limits.ms }),
  ).then(
    () => null,
    (stop: Stop) => stop.reason,
  );
  const outcome = verdict(counts, reason);
  const data = { ...base(claim.end), ...outcome, ...counts };
  const saved = await finishKillsCheck(
    db,
    claim.id,
    redact({ ...data, duration_ms: Math.round(performance.now() - started) }),
  );
  return saved ? outcome.result : "row_gone";
}

/** Whether the check may start now: inside its dates and, until it ends, on a weekday in server time and
 * outside every event window and the daily read's. */
export function killsCheckDue(
  now: Date,
  env: ScheduleConfig,
  window: typeof KILLS_CHECK_WINDOW = KILLS_CHECK_WINDOW,
): boolean {
  if (!window || now < new Date(window.from) || now >= new Date(window.to)) return false;
  // When it starts, and when the tick stops waiting for it.
  return [now, new Date(now.getTime() + ABANDON_MS)].every((at) => {
    const day = serverWeekday(at, env);
    return day >= 1 && day <= 5 && !inEventWindow(at, env) && dailyReadDue(at, env) === null;
  });
}

/** The check on its own connection. */
async function runKillsCheck(ctx: AppContext, ends: number): Promise<void> {
  try {
    const { db, close } = ctx.openDb({
      max: 1,
      connectionTimeoutMillis: 5_000,
      query_timeout: CHECK_LIMITS.ms + 1_000,
    });
    try {
      console.info("kills.check", {
        result: await killsCheck(db, { now: ctx.now, env: ctx.env, ends }),
      });
    } finally {
      await close();
    }
  } catch {
    // A code only: an error's text can quote a query's values. The claimed row still says `started`.
    console.error("kills.check_failed");
  }
}

/**
 * After a tick that opened the database: the check, on one connection of its own. It is never awaited, and a
 * failure is one fixed code on the console, so it can't delay or stop any other work. True when scheduled.
 */
export function scheduleKillsCheck(
  ctx: AppContext,
  window: typeof KILLS_CHECK_WINDOW = KILLS_CHECK_WINDOW,
): boolean {
  if (!window || !killsCheckDue(ctx.now(), ctx.env, window)) return false;
  after(async () => {
    let timer: NodeJS.Timeout | undefined;
    const abandoned = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        // Its row says `started` unless it still ends by itself. If it hadn't finished comparing in time,
        // it can only be `timeout`.
        console.error("kills.check_abandoned");
        resolve();
      }, ABANDON_MS);
    });
    await Promise.race([runKillsCheck(ctx, window.ends), abandoned]);
    clearTimeout(timer);
  });
  return true;
}
