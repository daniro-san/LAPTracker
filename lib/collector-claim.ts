// The collector's claim on a snapshot row (plan Phase 3): who may run it, and which rows a re-run
// drops before it reads (D62, D63). Split from lib/collector.ts, which re-exports RunRefusedError.
import { RUN_STALE_AFTER_MS } from "./compute";
import type { Phase, Repo, SnapshotPhase, SnapshotRow } from "./repo";
import type { EventWindow } from "./repo/events";

/** The run did not start: the snapshot is complete (pass force), another run holds it, it has stale rows and
 * the caller has not said whether to read them again (D63), or a sample's slot already has its row ("taken",
 * D69). Or it is window 1's After and window 2's Before is due: "window-over" for its first run,
 * "window-closed" for a retry or a forced run (D62 amendment, 2026-11-28). Or, in an event with several
 * windows, it is too late: "late-retry" for a retry or a forced run (D62 amendment, 2026-11-29),
 * "late-first" for a first run (D160 amendment, 2026-11-29). */
export class RunRefusedError extends Error {
  override name = "RunRefusedError";
  constructor(
    readonly reason:
      | "complete"
      | "running"
      | "no-event"
      | "stale"
      | "taken"
      | "window-over"
      | "window-closed"
      | "late-retry"
      | "late-first",
    /** For "stale": how many rows are stale. */
    readonly staleCount?: number,
  ) {
    super(`snapshot run refused: ${reason}`);
  }
}

interface ClaimDeps {
  repo: Repo;
  now: () => Date;
  lateAfterMs: number;
}

/** D63: a re-run that has not said what to do with stale rows is refused while any exist, so the
 * caller asks first; reading them again costs a request each. A forced run reads everything anyway. */
async function refuseWhileStale(
  deps: ClaimDeps,
  existing: SnapshotRow | null,
  options: { force: boolean; stale: boolean | undefined },
): Promise<void> {
  if (!existing || options.force || options.stale !== undefined) return;
  const rows = await deps.repo.listAllianceRows(existing.id);
  const count = rows.filter((r) => !r.isFresh && r.error === null).length;
  if (count > 0) throw new RunRefusedError("stale", count);
}

/**
 * When window 1's After must be read by: when window 2's Before is due, from the stored windows. Null for any
 * other phase or window, and with one window. A third or fourth window has no such rule yet.
 */
export function windowEndLimit(
  phase: SnapshotPhase,
  window: number,
  windows: readonly EventWindow[],
): Date | null {
  if (phase !== "after" || window !== 1) return null;
  return windows.find((w) => w.n === 2)?.beforeAt ?? null;
}

/** INVARIANT event.after-in-own-window: from `windowEndLimit` on, window 1's After is refused, because it
 * would count window 2's kills too: its first run (D160 amendment, 2026-11-28c), and its retries and forced
 * runs, `stale` included (the owner's limit, D62 and D63 amendments, 2026-11-28). */
function refuseLateAfter(existing: SnapshotRow | null, limit: Date | null, now: Date): void {
  if (limit && now >= limit) throw new RunRefusedError(existing ? "window-closed" : "window-over");
}

/** INVARIANT event.no-late-run: in an event with several windows, a run (first, retry or forced; `stale`
 * included; a tick's or an admin's) is refused when it begins more than `lateAfterMs` after its phase's stored
 * due time, because it would count time outside its window (the owner's limits: D28, D62, D63 and D160
 * amendments, 2026-11-29). A run begins at its claim, on this server's clock, so a tick that is delayed before
 * its claim can be refused too. When an answer arrives does not matter here. This check comes before
 * "complete" and "stale", because /admin answers those by offering a run that would be refused too. */
function refuseLateRun(
  deps: ClaimDeps,
  existing: SnapshotRow | null,
  phase: Phase,
  { window, windows }: { window: number; windows: readonly EventWindow[] },
  now: Date,
): void {
  const own = windows.length > 1 ? windows.find((w) => w.n === window) : undefined;
  if (!own) return;
  const due = phase === "before" ? own.beforeAt : own.afterAt;
  if (now.getTime() - due.getTime() > deps.lateAfterMs)
    throw new RunRefusedError(existing ? "late-retry" : "late-first");
}

/** `stale`: true reads the stale rows again, false keeps them, undefined refuses while any exist.
 * `window`: the event window whose phase this is, and `windows` all of its event's (D160). */
export async function claim(
  deps: ClaimDeps,
  eventId: number,
  phase: Phase,
  options: {
    force: boolean;
    stale: boolean | undefined;
    window: number;
    windows: readonly EventWindow[];
  },
): Promise<number> {
  const { force, stale, window } = options;
  const existing: SnapshotRow | null = await deps.repo.findSnapshot(eventId, phase, window);
  const now = deps.now();
  // INVARIANT run.stale-after-150s: a run left at running this long may be taken over.
  const live = now.getTime() - (existing?.startedAt.getTime() ?? 0) < RUN_STALE_AFTER_MS;
  if (existing?.status === "running" && live) throw new RunRefusedError("running");
  refuseLateAfter(existing, windowEndLimit(phase, window, options.windows), now);
  refuseLateRun(deps, existing, phase, options, now);
  if (existing?.status === "complete" && !force) throw new RunRefusedError("complete");
  await refuseWhileStale(deps, existing, options);
  const id = await deps.repo.startSnapshot(eventId, phase, now, existing, window);
  if (id === null) throw new RunRefusedError("running");
  // A forced run reads the whole snapshot again. Any other re-run (partial, failed, or left running)
  // drops the failed rows (D62), and the stale ones when asked (D63), and reads those alliances again.
  if (existing)
    await (force
      ? deps.repo.clearAllianceRows(id)
      : deps.repo.clearFailedAllianceRows(id, stale === true));
  return id;
}
