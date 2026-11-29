// The collector's claim on a snapshot row (plan Phase 3): who may run it, and which rows a re-run
// drops before it reads (D62, D63). Split from lib/collector.ts, which re-exports RunRefusedError.
import { RUN_STALE_AFTER_MS } from "./compute";
import type { Phase, Repo, RunClaim, SnapshotPhase, SnapshotRow } from "./repo";
import type { TakeoverLimits } from "./repo/claim";
import type { EventWindow } from "./repo/events";

/** The run did not start: the snapshot is complete (pass force), another run holds it, it has stale rows and
 * the caller has not said whether to read them again (D63), or a sample's slot already has its row ("taken",
 * D69), or a forced or `stale=1` re-run waited too long for the lock and changed nothing ("waited", D43). Or it
 * is window 1's After and window 2's Before is due: "window-over" for its first run, "window-closed" for a
 * retry or a forced run (D62 amendment, 2026-11-28). Or, in an event with several windows, it is too late:
 * "late-retry" for a retry or a forced run (D62 amendment, 2026-11-29), "late-first" for a first run (D160
 * amendment, 2026-11-29). "lost": it did start, but another run took the snapshot over (issue 951). */
export class RunRefusedError extends Error {
  override name = "RunRefusedError";
  constructor(
    readonly reason:
      | "complete"
      | "running"
      | "no-event"
      | "stale"
      | "taken"
      | "lost"
      | "waited"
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

/** A run's limits in an event with several windows; both null with one window. `closesAt`: from
 * `windowEndLimit` on (window 1's End). `lateAfter`: `lateAfterMs` after its phase's stored due time. */
function lateLimits(
  deps: ClaimDeps,
  phase: Phase,
  { window, windows }: { window: number; windows: readonly EventWindow[] },
): TakeoverLimits {
  const own = windows.length > 1 ? windows.find((w) => w.n === window) : undefined;
  const due = own && (phase === "before" ? own.beforeAt : own.afterAt);
  return {
    lateAfter: due ? new Date(due.getTime() + deps.lateAfterMs) : null,
    closesAt: windowEndLimit(phase, window, windows),
  };
}

/** INVARIANT event.after-in-own-window: from `closesAt` on, window 1's After is refused, because it would count
 * window 2's kills too: its first run (D160 amendment, 2026-11-28c), and its retries and forced runs, `stale`
 * included (the owner's limit, D62 and D63 amendments, 2026-11-28).
 * INVARIANT event.no-late-run: in an event with several windows, a run (first, retry or forced; `stale`
 * included; a tick's or an admin's) is refused when it begins after `lateAfter`, because it would count time
 * outside its window (the owner's limits: D28, D62, D63 and D160 amendments, 2026-11-29). A run begins at its
 * claim, on this server's clock, so a tick that is delayed before its claim can be refused too. When an answer
 * arrives does not matter here. The claim checks this before "complete" and "stale", because /admin answers
 * those by offering a run that would be refused too. A forced or `stale=1` re-run is checked again after its
 * wait for the lock, in the takeover's statement (`guardedTakeoverLock`, owner 2026-11-29). */
function lateRefusal(
  existing: SnapshotRow | null,
  { lateAfter, closesAt }: TakeoverLimits,
  now: Date,
): RunRefusedError | null {
  if (closesAt && now >= closesAt)
    return new RunRefusedError(existing ? "window-closed" : "window-over");
  if (lateAfter && now > lateAfter)
    return new RunRefusedError(existing ? "late-retry" : "late-first");
  return null;
}

function refuseLate(existing: SnapshotRow | null, limits: TakeoverLimits, now: Date): void {
  const late = lateRefusal(existing, limits, now);
  if (late) throw late;
}

/** A claim's `started_at` names it, so it is always later than the one it replaces, even when this server's
 * clock is behind the last one's. A first claim's is `now`. */
const claimTime = (now: Date, existing: SnapshotRow | null) =>
  existing ? new Date(Math.max(now.getTime(), existing.startedAt.getTime() + 1)) : now;

/** A re-run that deletes saved rows before it reads, forced or `stale=1`: refused after a long wait, or past its
 * limits after that wait (D43, owner 2026-11-29). First runs and other re-runs are not. */
const guardOf = (
  existing: SnapshotRow | null,
  options: { force: boolean; stale: boolean | undefined },
  limits: TakeoverLimits,
) => (existing !== null && (options.force || options.stale === true) ? limits : undefined);

/** Why the claim's statement claimed nothing. A guarded re-run whose row is still the one it read was refused
 * by the statement's own checks: every claim sets a new `started_at`, so a row that matches was never claimed
 * since. Then it is late ("window-closed" or "late-retry") when this server's clock, read after the statement,
 * is past one of `guard`'s limits, and otherwise it waited too long ("waited"). Otherwise another run got there
 * first ("running"). */
async function refusedClaim(
  deps: ClaimDeps,
  existing: SnapshotRow | null,
  guard: TakeoverLimits | undefined,
  ...at: Parameters<Repo["findSnapshot"]>
): Promise<RunRefusedError> {
  if (!guard || existing === null) return new RunRefusedError("running");
  const row = await deps.repo.findSnapshot(...at);
  const same =
    row?.id === existing.id &&
    row.status === existing.status &&
    row.startedAt.getTime() === existing.startedAt.getTime();
  if (!same) return new RunRefusedError("running");
  return lateRefusal(existing, guard, deps.now()) ?? new RunRefusedError("waited");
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
): Promise<RunClaim> {
  const { force, stale, window } = options;
  const existing: SnapshotRow | null = await deps.repo.findSnapshot(eventId, phase, window);
  const now = deps.now();
  // INVARIANT run.stale-after-150s: a run left at running this long may be taken over.
  const live = now.getTime() - (existing?.startedAt.getTime() ?? 0) < RUN_STALE_AFTER_MS;
  if (existing?.status === "running" && live) throw new RunRefusedError("running");
  const limits = lateLimits(deps, phase, options);
  refuseLate(existing, limits, now);
  if (existing?.status === "complete" && !force) throw new RunRefusedError("complete");
  await refuseWhileStale(deps, existing, options);
  const startedAt = claimTime(now, existing);
  const guard = guardOf(existing, options, limits);
  const id = await deps.repo.startSnapshot(eventId, phase, startedAt, existing, window, guard);
  if (id === null) throw await refusedClaim(deps, existing, guard, eventId, phase, window);
  const claimed = { id, startedAt };
  // A forced run reads the whole snapshot again. Any other re-run (partial, failed, or left running)
  // drops the failed rows (D62), and the stale ones when asked (D63), and reads those alliances again.
  if (existing)
    await (force
      ? deps.repo.clearAllianceRows(claimed)
      : deps.repo.clearFailedAllianceRows(claimed, stale === true));
  return claimed;
}
