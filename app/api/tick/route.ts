// POST /api/tick — the scheduler's entry point (plan §3.1). cron-job.org calls it every 15 min, every day
// (D30; tick.yml is a second path); it does at most one thing per call and answers 204 when nothing is
// due. After its answer it also starts the next batch of the day's squads queue (D117, amendment
// 2026-11-19; D132: on every tick). D141: a tick with nothing that can be due answers 204 before any query.
// D182: the work's modules load only once the gate opens, so an idle tick on a cold instance loads no more.
import { z } from "zod";

import { authorize } from "@/lib/auth";
import { finishTick, startTick } from "@/lib/repo/ticks";
import { errorResponse, parseQuery, withContext } from "@/lib/route";
import { runResponse } from "@/lib/run-response";
import { tickMayBeDue } from "@/lib/tick-gate";

/** What a tick that has work runs, loaded on the first such tick of an instance. */
const work = () =>
  Promise.all([
    import("@/lib/tick"),
    import("@/lib/squads-tick"),
    import("@/lib/push-tick"),
    import("@/lib/posts-tick"),
    import("@/lib/kills-check"),
  ]);

/**
 * The tick's own work (at most RUN_DEADLINE_MS, 100 s, plus its writes) and, after the answer, a squads
 * batch (SQUADS_BATCH_MS, 60 s, at most, D132) share one function run: 300 s, the Vercel Hobby maximum
 * with Fluid compute.
 */
export const maxDuration = 300;

const noQuery = z.object({}).strict();

export function POST(request: Request): Promise<Response> {
  return withContext("/api/tick", async (ctx, db) => {
    const auth = await authorize(request.headers, db, ctx, { cron: true, pin: false });
    if (!auth.ok) return errorResponse(auth.status, auth.code);
    if (!parseQuery(request, noQuery)) return errorResponse(400, "bad_request");
    // INVARIANT tick.clock-first (D141): the database wakes only when something can be due, so an idle tick
    // writes no heartbeat; one every 3 h always does (heartbeatSlot), for the watcher.
    if (!(await tickMayBeDue(ctx, db))) return new Response(null, { status: 204 });
    const [
      { runTick },
      { scheduleSquadsBatch },
      { schedulePushTick },
      { schedulePostsTick },
      { scheduleKillsCheck },
    ] = await work();
    // INVARIANT tick.heartbeat-after-auth: a 401 is not a heartbeat (D45); the row goes in before
    // the work, so a killed function still leaves one, with no finished_at.
    const heartbeat = await startTick(db, ctx.now());
    const origin = new URL(request.url).origin;
    const tick = await runTick(ctx, db, origin);
    await finishTick(db, heartbeat, ctx.now(), tick.kind);
    // After the answer, so cron-job.org's 30 s timeout never waits for it. The claim makes it safe beside
    // POST /api/squads-read (tick.yml, or by hand): one batch at a time per alliance.
    scheduleSquadsBatch(ctx, origin);
    // D148: officers' notifications on a tick that opened the database anyway (counts only, after the answer).
    schedulePushTick(ctx, tick);
    // D159: the catalog posts due now (the week, the shield-up reminder, the welcome, the summary, the KvK recap).
    schedulePostsTick(ctx);
    // Issue 929 (D173): the one-off kills check, off until its dates are set; removed by a follow-up PR.
    scheduleKillsCheck(ctx);
    switch (tick.kind) {
      case "idle":
        return new Response(null, { status: 204 });
      case "run":
      case "sample":
        return runResponse(tick.outcome);
      case "quota-check":
        return Response.json({
          action: "quota-check",
          event_id: tick.eventId,
          remaining: tick.remaining,
          pictures_pruned: tick.picturesPruned,
        });
      case "rehearsal":
        return Response.json({
          action: "rehearsal",
          slot_at: tick.slotAt,
          ...(tick.result.ok ? { event_id: tick.result.eventId } : { skipped: tick.result.reason }),
        });
      case "daily-read":
        return Response.json({
          action: "daily-read",
          day: tick.summary.day,
          status: tick.summary.status,
          calls_used: tick.summary.callsUsed,
        });
    }
  });
}
