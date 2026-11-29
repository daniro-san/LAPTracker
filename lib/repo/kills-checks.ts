// The one-off kills check's `kills.check` rows in run_logs (D173, issue 929), each attached to the End it
// checked: counts and fixed codes only. Removed with the check.
import { eq, sql, type SQL } from "drizzle-orm";

import type { Db } from "../db";
import { runLogs } from "../schema";

export const KILLS_CHECK_CODE = "kills.check";
/** Any fixed number: only this check takes this transaction-level lock. */
const KILLS_CHECK_LOCK = 929_173;

/** A daily read or a squads queue that stopped longer ago than this never finishes. */
const DAY_MS = 86_400_000;

/** A public event window whose After has finished. */
export interface KillsCheckEnd {
  eventId: number;
  window: number;
  snapshotId: number;
  finishedAt: number;
}

interface ClaimRules {
  version: number;
  /** How many rows this version may have in all. */
  ends: number;
  quietMs: number;
  windowMs: number;
  busyMs: number;
  slowMs: number;
}

interface EndRow extends Record<string, unknown> {
  event_id: number;
  window_n: number;
  id: number;
  finished: string;
}

/** The next End `claimKillsCheck` may take. */
function nextEnd(now: Date, { version, ends, quietMs, windowMs, busyMs, slowMs }: ClaimRules): SQL {
  const at = (ms: number) => sql`${new Date(now.getTime() + ms).toISOString()}::timestamptz`;
  return sql`
      with ends as (
        select s.id, s.event_id, s.window_n,
          floor(extract(epoch from coalesce(s.finished_at, s.started_at)) * 1000)::bigint as finished
        from snapshots s join events e on e.id = s.event_id
        where s.phase = 'after' and s.status <> 'running'
          and not e.is_test and e.visibility <> 'admin'
      ),
      mine as (
        select l.data from run_logs l
        where l.snapshot_id in (select id from ends) and l.code = ${KILLS_CHECK_CODE}
          and (l.data ->> 'version')::int = ${version}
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
      and (select count(*) from mine) < ${ends}
      and not exists (
        select from mine
        where data ->> 'reason' in ('started', 'timeout') or (data ->> 'duration_ms')::int > ${slowMs}
      )
      and not exists (
        select from snapshots where status = 'running' and started_at > ${at(-windowMs)}
      )
      and not exists (
        select from daily_reads where status = 'running' and started_at > ${at(-DAY_MS)}
      )
      and not exists (
        select from squad_reads
        where status = 'running' and coalesce(batch_at, started_at) > ${at(-DAY_MS)}
      )
      and not exists (
        select from events
        where before_at <= ${at(quietMs)} and after_at > ${at(-windowMs)}
      )
      order by ends.id limit 1`;
}

/**
 * Takes the next finished End that has no row for this version and this finished time, and stores its row
 * (`first`). Null when there is none, this version has its `ends` rows, or one of them has not finished, timed
 * out or took over `slowMs`. Also while another tick holds the lock, any version's row is unfinished and
 * newer than `busyMs`, a reading, the daily read or a squads queue is running, or an event is on or starts
 * within `quietMs`. The row stays whatever happens next, so a run that crashes is never tried again. Every
 * statement here, with any lock it waits for, takes at most 10 s.
 */
export async function claimKillsCheck(
  db: Db,
  now: Date,
  rules: ClaimRules,
  first: (end: KillsCheckEnd) => Record<string, unknown>,
): Promise<{ id: number; end: KillsCheckEnd } | null> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local statement_timeout = '10s'`);
    const lock = await tx.execute<{ taken: boolean }>(
      sql`select pg_try_advisory_xact_lock(${KILLS_CHECK_LOCK}) as taken`,
    );
    if (!lock.rows[0]?.taken) return null;
    const { rows } = await tx.execute<EndRow>(nextEnd(now, rules));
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
