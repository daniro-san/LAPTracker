// A run's claim on its snapshots row, and the one way its writes are made (issue 951).
import { and, eq, sql } from "drizzle-orm";

import type { Db } from "../db";
import { snapshots } from "../schema";

/** A run's hold on its snapshots row: every claim sets a new `started_at`, so it names one run. */
export interface RunClaim {
  id: number;
  startedAt: Date;
}

/** Another run took the row over: nothing more of this one is stored or sent. */
export class ClaimLostError extends Error {
  override name = "ClaimLostError";
  constructor() {
    super("another run took this snapshot over");
  }
}

/**
 * A claimed write whose client stops between two statements is ended by the server after this long, so it
 * cannot hold its locks against the run that takes over. It is what /api/snapshot has left after the reads'
 * deadline: maxDuration 120 s less RUN_DEADLINE_MS.
 */
export const FROZEN_WRITE_MS = 20_000;

/** The row while `claim` holds it. */
export const claimedRow = (claim: RunClaim) =>
  and(eq(snapshots.id, claim.id), eq(snapshots.startedAt, claim.startedAt));

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * INVARIANT run.claimed-writes-only (issue 951): `work` is stored only while `claim` holds its row, however
 * late it is. The row is locked and checked last, just before the commit: a takeover (an update of that row)
 * either came first, and everything rolls back, or it waits for this commit and then sees it. Last, not
 * first, so a slow write never holds that lock: the run can still close its own row at its deadline. The
 * first check only spares a lost run's work.
 */
export function claimedWrite<T>(db: Db, claim: RunClaim, work: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    const limit = sql`set_config('idle_in_transaction_session_timeout', ${String(FROZEN_WRITE_MS)}, true)`;
    const first = await tx.select({ limit }).from(snapshots).where(claimedRow(claim));
    if (first.length === 0) throw new ClaimLostError();
    const result = await work(tx);
    const held = await tx
      .select({ id: snapshots.id })
      .from(snapshots)
      .where(claimedRow(claim))
      .for("share");
    if (held.length === 0) throw new ClaimLostError();
    return result;
  });
}
