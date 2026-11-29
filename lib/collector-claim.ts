// The collector's claim on a snapshot row (plan Phase 3): who may run it, and which rows a re-run
// drops before it reads (D62, D63). Split from lib/collector.ts, which re-exports RunRefusedError.
import { RUN_STALE_AFTER_MS } from "./compute";
import type { Phase, Repo, RunClaim, SnapshotRow } from "./repo";

/** The run did not start: the snapshot is complete (pass force), another run holds it, or it has
 * stale rows and the caller has not said whether to read them again (D63), or a sample's slot already
 * has its row ("taken", D69), or a forced or `stale=1` re-run waited too long for the lock and changed
 * nothing ("waited", D43). "lost": it did start, but another run took the snapshot over (issue 951). */
export class RunRefusedError extends Error {
  override name = "RunRefusedError";
  constructor(
    readonly reason: "complete" | "running" | "no-event" | "stale" | "taken" | "lost" | "waited",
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

/** A claim's `started_at` names it, so it is always later than the one it replaces, even when this server's
 * clock is behind the last one's. A first claim's is `now`. */
const claimTime = (now: Date, existing: SnapshotRow | null) =>
  existing ? new Date(Math.max(now.getTime(), existing.startedAt.getTime() + 1)) : now;

/** A re-run that deletes saved rows before it reads, forced or `stale=1`: refused after a long wait (D43, owner
 * 2026-11-29). First runs and other re-runs are not. */
const guardedRun = (
  existing: SnapshotRow | null,
  options: { force: boolean; stale: boolean | undefined },
) => existing !== null && (options.force || options.stale === true);

/** Why the claim's statement claimed nothing. A guarded re-run whose row is still the one it read was refused
 * only by its wait ("waited"): every claim sets a new `started_at`, so a row that matches was never claimed
 * since. Otherwise another run got there first ("running"). */
async function refusedClaim(
  deps: ClaimDeps,
  existing: SnapshotRow | null,
  guarded: boolean,
  ...at: Parameters<Repo["findSnapshot"]>
): Promise<RunRefusedError> {
  if (!guarded || existing === null) return new RunRefusedError("running");
  const row = await deps.repo.findSnapshot(...at);
  const same =
    row?.id === existing.id &&
    row.status === existing.status &&
    row.startedAt.getTime() === existing.startedAt.getTime();
  return new RunRefusedError(same ? "waited" : "running");
}

/** `stale`: true reads the stale rows again, false keeps them, undefined refuses while any exist.
 * `window`: the event window whose phase this is (D160). */
export async function claim(
  deps: ClaimDeps,
  eventId: number,
  phase: Phase,
  options: { force: boolean; stale: boolean | undefined; window: number },
): Promise<RunClaim> {
  const { force, stale, window } = options;
  const existing: SnapshotRow | null = await deps.repo.findSnapshot(eventId, phase, window);
  const now = deps.now();
  if (existing?.status === "complete" && !force) throw new RunRefusedError("complete");
  // INVARIANT run.stale-after-150s: a run left at running this long may be taken over.
  const live = now.getTime() - (existing?.startedAt.getTime() ?? 0) < RUN_STALE_AFTER_MS;
  if (existing?.status === "running" && live) throw new RunRefusedError("running");
  await refuseWhileStale(deps, existing, options);
  const startedAt = claimTime(now, existing);
  const guarded = guardedRun(existing, options);
  const id = await deps.repo.startSnapshot(eventId, phase, startedAt, existing, window, guarded);
  if (id === null) throw await refusedClaim(deps, existing, guarded, eventId, phase, window);
  const claimed = { id, startedAt };
  // A forced run reads the whole snapshot again. Any other re-run (partial, failed, or left running)
  // drops the failed rows (D62), and the stale ones when asked (D63), and reads those alliances again.
  if (existing)
    await (force
      ? deps.repo.clearAllianceRows(claimed)
      : deps.repo.clearFailedAllianceRows(claimed, stale === true));
  return claimed;
}
