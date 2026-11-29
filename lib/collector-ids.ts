// The run's alliances and the ranks board (plan Phase 3, D133), split from lib/collector.ts for size: a
// Before copies the newest tracked set onto an event that has none; every other run reads that copy. The board is a
// cross-check of a Before and an After (§3.5).
import { SERVER, TRACKED_COUNT } from "../config/alliances";
import type { Deps } from "./collector";
import { RunRefusedError } from "./collector-claim";
import { topByPower } from "./compute";
import { withoutQuota } from "./raw-json";
import type { RunClaim, SnapshotPhase } from "./repo";
import type { RanksBoard } from "./sources/types";
import { describe } from "./upstream-errors";

export async function allianceIds(
  deps: Deps,
  eventId: number,
  phase: SnapshotPhase,
  claim: RunClaim,
  window = 1,
): Promise<number[]> {
  const event = await deps.repo.getEvent(eventId);
  if (!event) throw new RunRefusedError("no-event");
  // INVARIANT event.after-uses-event-copy: BEFORE copies the newest tracked set (D133); AFTER, a sample and
  // a later window's Before (D160: every window reads the same alliances) never read it.
  // INVARIANT event.list-written-once (issue 951): an event that has its list keeps it, whatever its Starts did.
  if (phase !== "before" || window > 1 || event.allianceIds.length > 0) return event.allianceIds;
  // With no set and no earlier event yet (a new database), the board's top TRACKED_COUNT now.
  let ids = await deps.repo.trackedAllianceIds();
  if (ids.length === 0) {
    const board = await fetchBoard(deps);
    ids = board ? topByPower(board.power, TRACKED_COUNT) : [];
  }
  return deps.repo.setFirstAllianceIds(eventId, ids, claim);
}

/** The board, or null. `keepBoard` gets the full answer (D170), stored after the response. */
export async function fetchBoard(deps: Deps): Promise<RanksBoard | null> {
  try {
    const board = await deps.internal.fetchRanks(SERVER);
    deps.keepBoard({ server: SERVER, readAt: deps.now(), rawJson: withoutQuota(board.raw) });
    return board;
  } catch (e) {
    // The board is a cross-check only (§3.5): its failure never changes the status.
    await deps.logger.warn("board.failed", { error: describe(e) });
    return null;
  }
}
