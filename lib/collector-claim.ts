// The collector's claim on a snapshot row (plan Phase 3): who may run it, and which rows a re-run
// drops before it reads (D62, D63). Split from lib/collector.ts, which re-exports RunRefusedError.
import { RUN_STALE_AFTER_MS } from "./compute";
import type { Phase, Repo, SnapshotRow } from "./repo";
import type { EventWindow } from "./repo/events";

/** The run did not start: the snapshot is complete (pass force), another run holds it, or it has
 * stale rows and the caller has not said whether to read them again (D63), or a sample's slot already
 * has its row ("taken", D69), or it is window 1's first After and window 2 has begun ("window-over"). */
export class RunRefusedError extends Error {
  override name = "RunRefusedError";
  constructor(
    readonly reason: "complete" | "running" | "no-event" | "stale" | "taken" | "window-over",
    /** For "stale": how many rows are stale. */
    readonly staleCount?: number,
  ) {
    super(`snapshot run refused: ${reason}`);
  }
}

interface ClaimDeps {
  repo: Repo;
  now: () => Date;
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

/** INVARIANT event.first-after-in-own-window (D160 amendment, 2026-11-28c): from when window 2's Before is due,
 * window 1's first After is refused, because it would count window 2's kills too. Only the first:
 * a retry or a forced run keeps D28's, D62's and D63's rules. */
function refuseLateFirstAfter(
  existing: SnapshotRow | null,
  phase: Phase,
  { window, windows }: { window: number; windows: readonly EventWindow[] },
  now: Date,
): void {
  const next = window === 1 ? windows.find((w) => w.n === 2) : undefined;
  if (!existing && phase === "after" && next && next.beforeAt <= now)
    throw new RunRefusedError("window-over");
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
  refuseLateFirstAfter(existing, phase, options, now);
  if (existing?.status === "complete" && !force) throw new RunRefusedError("complete");
  // INVARIANT run.stale-after-150s: a run left at running this long may be taken over.
  const live = now.getTime() - (existing?.startedAt.getTime() ?? 0) < RUN_STALE_AFTER_MS;
  if (existing?.status === "running" && live) throw new RunRefusedError("running");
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
