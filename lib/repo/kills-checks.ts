// The one-off kills check's `kills.check` rows in run_logs (D173, issue 929), each attached to the End it
// checked: counts and fixed codes only. Removed with the check.
import { eq, sql } from "drizzle-orm";

import type { Db } from "../db";
import { runLogs } from "../schema";

export const KILLS_CHECK_CODE = "kills.check";
/** Any fixed number: only this check takes this transaction-level lock. */
const KILLS_CHECK_LOCK = 929_173;

/** A public event window whose After has finished. */
export interface KillsCheckEnd {
  eventId: number;
  window: number;
  snapshotId: number;
  finishedAt: number;
}

/**
 * Takes the next finished End that has no row for this version and this finished time, and stores its row
 * (`first`). Null when there is none, another tick holds the lock or took an End less than `busyMs` ago and
 * has not finished, a reading is running, or an event is on or starts within `quietMs`. The row stays
 * whatever happens next, so a run that crashes is never tried again.
 */
export async function claimKillsCheck(
  db: Db,
  now: Date,
  {
    version,
    quietMs,
    windowMs,
    busyMs,
  }: { version: number; quietMs: number; windowMs: number; busyMs: number },
  first: (end: KillsCheckEnd) => Record<string, unknown>,
): Promise<{ id: number; end: KillsCheckEnd } | null> {
  const at = (ms: number) => sql`${new Date(now.getTime() + ms).toISOString()}::timestamptz`;
  return db.transaction(async (tx) => {
    const lock = await tx.execute<{ taken: boolean }>(
      sql`select pg_try_advisory_xact_lock(${KILLS_CHECK_LOCK}) as taken`,
    );
    if (!lock.rows[0]?.taken) return null;
    const { rows } = await tx.execute<{
      event_id: number;
      window_n: number;
      id: number;
      finished: string;
    }>(sql`
      with ends as (
        select s.id, s.event_id, s.window_n,
          floor(extract(epoch from coalesce(s.finished_at, s.started_at)) * 1000)::bigint as finished
        from snapshots s join events e on e.id = s.event_id
        where s.phase = 'after' and s.status <> 'running'
          and not e.is_test and e.visibility <> 'admin'
      )
      select ends.* from ends
      where not exists (
        select from run_logs l
        where l.snapshot_id = ends.id and l.code = ${KILLS_CHECK_CODE}
          and (l.data ->> 'version')::int = ${version}
          and (l.data ->> 'end_finished_at')::bigint = ends.finished
      )
      and not exists (
        select from run_logs l
        where l.snapshot_id in (select id from ends) and l.code = ${KILLS_CHECK_CODE}
          and l.data ->> 'reason' = 'started'
          and l.at > ${at(-busyMs)}
      )
      and not exists (
        select from snapshots where status = 'running' and started_at > ${at(-windowMs)}
      )
      and not exists (
        select from events
        where before_at <= ${at(quietMs)} and after_at > ${at(-windowMs)}
      )
      order by ends.id limit 1`);
    const row = rows[0];
    if (!row) return null;
    const end: KillsCheckEnd = {
      eventId: Number(row.event_id),
      window: Number(row.window_n),
      snapshotId: Number(row.id),
      finishedAt: Number(row.finished),
    };
    const [stored] = await tx
      .insert(runLogs)
      .values({
        snapshotId: end.snapshotId,
        at: now,
        level: "info",
        code: KILLS_CHECK_CODE,
        data: first(end),
      })
      .returning({ id: runLogs.id });
    return stored ? { id: stored.id, end } : null;
  });
}

/** The claimed row's final data; false when the row is gone, and then nothing is stored. */
export async function finishKillsCheck(db: Db, id: number, data: unknown): Promise<boolean> {
  const rows = await db
    .update(runLogs)
    .set({ data })
    .where(eq(runLogs.id, id))
    .returning({ id: runLogs.id });
  return rows.length > 0;
}
