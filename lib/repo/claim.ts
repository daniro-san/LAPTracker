// A run's claim on its snapshots row, and the one way its writes are made (issue 951).
import { and, eq, sql } from "drizzle-orm";

import { RUN_STALE_AFTER_MS } from "../compute";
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

/** A frozen claimed write is ended by the server at 150 s after its claim (RUN_STALE_AFTER_MS, when another
 * run may take over), or this long after it froze when that is later. */
export const FROZEN_WRITE_MS = 20_000;

/**
 * Sets how long the server lets this transaction sit idle, only until it ends: the time left until 150 s after
 * the claim, so no shorter pause ends a healthy run's write, and at least FROZEN_WRITE_MS. Never more than
 * 150 s, whatever the two clocks say. On the database's clock, because a frozen process's clock may stop. Each
 * pause has its own limit, so each check sets it again: D43 says how long a takeover can wait.
 */
const idleLimit = (claim: RunClaim) =>
  sql`set_config('idle_in_transaction_session_timeout', least(${RUN_STALE_AFTER_MS}::bigint, greatest(${FROZEN_WRITE_MS}::bigint, ${RUN_STALE_AFTER_MS}::bigint - (extract(epoch from clock_timestamp() - ${claim.startedAt.toISOString()}::timestamptz) * 1000)::bigint))::text, true)`;

/** The class of the claims' advisory locks; the second key is the snapshot's id. The app's other advisory
 * locks have one bigint key, which Postgres keeps apart from two int keys, so they cannot clash. */
const CLAIM_LOCK = 951;

/**
 * A takeover's condition: the snapshot's exclusive lock, held until its one statement commits. It waits for
 * every claimed write that is past its last check, then sees their rows. A scalar subquery, never EXISTS:
 * Postgres does not run an EXISTS's select list, so the lock would not be taken.
 * Never read another table in the takeover's statement: its view of the database can be from before its wait. It
 * is safe only because Postgres checks its own snapshot row again (EvalPlanQual). Later statements read the rest.
 */
export const takeoverLock = (snapshotId: number) =>
  sql`(select pg_advisory_xact_lock(${CLAIM_LOCK}::int, ${snapshotId}::int)) is not null`;

/** The longest a forced or `stale=1` re-run may wait for the lock (D43, owner 2026-11-29). */
export const FORCED_WAIT_MS = 40_000;

/** The approved limits of a forced or `stale=1` re-run in an event with several windows (owner 2026-11-29,
 * D43 and D160 amendments): refused after `lateAfter` (45:00 after its phase is due) and from `closesAt` (window
 * 1's End: when window 2's Start is due). Null where a limit does not apply. */
export interface TakeoverLimits {
  lateAfter: Date | null;
  closesAt: Date | null;
}

/**
 * A forced or `stale=1` takeover's condition (D43, owner 2026-11-29): `takeoverLock`, then false when it waited
 * more than FORCED_WAIT_MS for it, or when the claim's time (`claimedAt`, this server's clock) plus that wait in
 * whole seconds is past one of `limits`, so the statement changes nothing and its re-run deletes no saved row. The
 * wait is measured on the database's clock and the limits are on this server's, the same clock the claim's earlier
 * checks and `refusedClaim` read: the database's own time is never compared with them. The limits are whole
 * minutes, and a claim at exactly 45:00 is allowed; floored, a lock wait under 1 s never refuses that claim, so a
 * late limit is judged to within 1 s after the wait. The 40 s check uses the exact wait. A CASE, because Postgres
 * promises no order between AND's terms: the times are read only after the lock. The limits are bound values
 * computed before the statement: it reads no other table. With no limit, the condition is the 40 s check alone.
 */
export const guardedTakeoverLock = (
  snapshotId: number,
  claimedAt: Date,
  limits?: TakeoverLimits,
) => {
  const waited = sql`(clock_timestamp() - statement_timestamp())`;
  const after = sql`${claimedAt.toISOString()}::timestamptz + date_trunc('second', ${waited})`;
  const checks = [sql`${waited} <= ${FORCED_WAIT_MS}::int * interval '1 millisecond'`];
  if (limits?.lateAfter)
    checks.push(sql`${after} <= ${limits.lateAfter.toISOString()}::timestamptz`);
  if (limits?.closesAt) checks.push(sql`${after} < ${limits.closesAt.toISOString()}::timestamptz`);
  return sql`case when (select pg_advisory_xact_lock(${CLAIM_LOCK}::int, ${snapshotId}::int)) is not null then ${sql.join(checks, sql` and `)} else false end`;
};

/** The row while `claim` holds it. */
export const claimedRow = (claim: RunClaim) =>
  and(eq(snapshots.id, claim.id), eq(snapshots.startedAt, claim.startedAt));

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * INVARIANT run.claimed-writes-only (issue 951): `work` is stored only while `claim` holds its row, however
 * late it is. Last, just before the commit, it takes the snapshot's shared lock and then, in a statement of
 * its own, checks the claim again. A takeover takes the same lock exclusively (`takeoverLock`): it either came
 * first, and everything rolls back, or it waits for this commit. The check needs its own statement, because a
 * READ COMMITTED statement sees only what was committed when it began, which is before it waits for the lock.
 * The run's own close takes no lock, so a stalled commit never delays it. The first check only spares a lost
 * run's work.
 */
export function claimedWrite<T>(db: Db, claim: RunClaim, work: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(
    async (tx) => {
      const first = await tx
        .select({ limit: idleLimit(claim) })
        .from(snapshots)
        .where(claimedRow(claim));
      if (first.length === 0) throw new ClaimLostError();
      const result = await work(tx);
      // The limit again, after any wait for the lock: a write that began long ago still ends on time.
      await tx.execute(
        sql`select pg_advisory_xact_lock_shared(${CLAIM_LOCK}::int, ${claim.id}::int), ${idleLimit(claim)}`,
      );
      // It returns the limit it sets, so a row here proves that it was set: Postgres promises no order within a
      // SELECT. A pause before this check therefore uses up some of the time a pause before the commit can have.
      const held = await tx
        .select({ limit: idleLimit(claim) })
        .from(snapshots)
        .where(claimedRow(claim));
      if (held.length === 0) throw new ClaimLostError();
      return result;
    },
    { isolationLevel: "read committed" },
  );
}
