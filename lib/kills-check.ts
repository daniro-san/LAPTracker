// The one-off check of kills gained (D173, issue 929, part V2): before any page uses the new figures, the real
// reader runs in production on stored public events, and its answers are compared with an independent SQL's in
// memory. Off until KILLS_CHECK_WINDOW has dates.
// - When: in its own `after`, only on a tick that opened the database anyway, never during an event window or a
//   reading. Each tick takes at most one window's finished End, once per version and End (a crash included).
// - What: the ranges KILLS_PLAN_SQL picks (at most 8). Both sides read one database state: the real
//   `eventKills` and `killsTotals` run inside this check's read-only repeatable-read transaction.
// - What it stores: one `kills.check` row in run_logs, with counts and fixed codes. Never a figure, a name, a
//   uid, a tag, a digest or an error's text. `pass` needs every planned range compared and no difference;
//   anything else is `mismatch` or `not_proven` with its reason.
// - Cost: no upstream call, cache or secret. It stops at 30 s, 70 statements, 120,000 stored values or a 1 MB
//   result, and at the first failure.
// REMOVE (PR G): this file, lib/kills-check-sql.ts, lib/kills-compare.ts, lib/repo/kills-checks.ts,
// scripts/kills-proof.sql, their tests and the call in app/api/tick/route.ts. Keep lib/queries/kills.ts.
import { sql, type SQL } from "drizzle-orm";
import { after } from "next/server";

import type { AppContext } from "./app-context";
import type { Db } from "./db";
import { KILLS_ANSWER_SQL, KILLS_CALC_SQL, KILLS_PLAN_SQL } from "./kills-check-sql";
import { compareAnswers, type Mismatches, type SqlAnswer } from "./kills-compare";
import { eventKills, killsTotals } from "./queries/kills";
import { redact } from "./redact";
import { claimKillsCheck, finishKillsCheck, type KillsCheckEnd } from "./repo/kills-checks";
import { inEventWindow, type ScheduleConfig } from "./schedule";

/** Raise it to check every End again: after any change to a rule, a query, or how rows are saved. */
export const KILLS_CHECK_VERSION = 1;

/** When the check may run, as UTC instants (`2026-12-08T10:00:00Z`). Null: it is off. Set by the release. */
export const KILLS_CHECK_WINDOW: { from: string; to: string } | null = null;

export const CHECK_LIMITS = {
  ms: 30_000,
  statements: 70,
  /** Stored kills values in the window: the biggest event expected has about 52,000. */
  values: 120_000,
  ranges: 8,
  resultBytes: 1_000_000,
};
type Limits = typeof CHECK_LIMITS;

/** No check starts this close to an event, or this soon after one that hasn't finished. */
const QUIET_MS = 5 * 60_000;

/** Every reason a run proves nothing; a run that never saved its end keeps `started`. */
type Reason =
  | "started"
  | "timeout"
  | "too_many_statements"
  | "too_many_values"
  | "too_many_ranges"
  | "too_large"
  | "sql_failed"
  | "reader_failed"
  | "not_one_state"
  | "no_range"
  | "nothing_compared"
  | "incomplete_coverage"
  | "bad_gain";

/** A stop with its fixed code: the only thing about a failure that is ever kept. */
class Stop extends Error {
  constructor(readonly reason: Reason) {
    super(reason);
  }
}

interface Counts {
  ranges_planned: number;
  ranges: number;
  alliances: number;
  members: number;
  totals: number;
  statements: number;
  values: number;
  result_bytes: number;
  statuses: Record<string, number>;
  mismatches: Mismatches;
}

/** Postgres' code for a statement its own timeout stopped, wherever the driver or Drizzle put it. */
function timedOut(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause)
    if ("code" in e && e.code === "57014") return true;
  return error instanceof Error && /timeout/i.test(error.message);
}

/** `run`, with any failure turned into a Stop: its own, a timeout, or `otherwise`. */
async function stopping<T>(otherwise: Reason, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Stop) throw error;
    throw new Stop(timedOut(error) ? "timeout" : otherwise);
  }
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * The transaction as the reader gets it: each statement is counted and may take only the time left. The
 * reader's own transaction becomes a savepoint in this one, so it reads the same state.
 */
function limited(tx: Tx, counts: Counts, limits: Limits, deadline: number): Db {
  const wrap = (inner: Tx): Tx =>
    new Proxy(inner, {
      get(target, key) {
        if (key === "execute")
          return async (query: SQL) => {
            if (counts.statements >= limits.statements) throw new Stop("too_many_statements");
            const left = Math.floor(deadline - performance.now());
            if (left <= 0) throw new Stop("timeout");
            await target.execute(sql.raw(`set local statement_timeout = ${left}`));
            counts.statements++;
            return target.execute(query);
          };
        if (key === "transaction")
          return (run: (t: Tx) => Promise<unknown>) => target.transaction((t) => run(wrap(t)));
        return Reflect.get(target, key);
      },
    });
  return wrap(tx) as unknown as Db;
}

/** Which state of the database this transaction reads, or why it isn't one state. */
async function stateOf(db: Db): Promise<string> {
  const { rows } = await db.execute<{ isolation: string; read_only: string; state: string }>(sql`
    select current_setting('transaction_isolation') as isolation,
      current_setting('transaction_read_only') as read_only, pg_current_snapshot()::text as state`);
  const [row] = rows;
  if (row?.isolation !== "repeatable read" || row.read_only !== "on")
    throw new Stop("not_one_state");
  return row.state;
}

type Range = {
  kind: string;
  n: number;
  from_id: number;
  to_id: number;
  from_key: string;
  to_key: string;
};

const picked = ({ eventId, window }: KillsCheckEnd) =>
  `with picked(event_id, window_n) as (values (${eventId}, ${window})), ${KILLS_PLAN_SQL}`;

/** The window's size, before anything reads its members: rows by their stored member lists. */
async function checkSize(db: Db, end: KillsCheckEnd, counts: Counts, limits: Limits) {
  const { rows } = await db.execute<{ n: number }>(sql`
    select (
      coalesce(sum(cardinality(a.member_uids)), 0) + coalesce(sum((
        select count(*) from member_snapshots m where m.alliance_snapshot_id = a.id
      )), 0)
    )::int as n
    from snapshots s join alliance_snapshots a on a.snapshot_id = s.id
    where s.event_id = ${end.eventId} and s.window_n = ${end.window}`);
  counts.values = Number(rows[0]?.n ?? 0);
  if (counts.values > limits.values) throw new Stop("too_many_values");
}

/** One range on both sides; every difference is counted under its code. */
async function compareRange(
  db: Db,
  end: KillsCheckEnd,
  range: Range,
  { counts, limits }: { counts: Counts; limits: Limits },
) {
  const answers = await stopping("sql_failed", () =>
    db.execute<{ answer: SqlAnswer }>(
      sql.raw(`${picked(end)},
        targets as (select event_id, window_n, from_id, to_id from plan where n = ${Number(range.n)}),
        ${KILLS_CALC_SQL} ${KILLS_ANSWER_SQL}`),
    ),
  );
  const answer = answers.rows[0]?.answer;
  const keys = { from: range.from_key, to: range.to_key };
  const [result, totals] = await stopping("reader_failed", async () => [
    await eventKills(db, end.eventId, keys.from, keys.to),
    (await killsTotals(db, end.eventId, [keys]))?.[0],
  ]);
  if (!answer) throw new Stop("sql_failed");
  if (!result || !totals) throw new Stop("reader_failed");
  counts.result_bytes = Math.max(counts.result_bytes, Buffer.byteLength(JSON.stringify(result)));
  if (counts.result_bytes > limits.resultBytes) throw new Stop("too_large");
  for (const [code, n] of Object.entries(compareAnswers(answer, result, totals)))
    counts.mismatches[code] = (counts.mismatches[code] ?? 0) + n;
  counts.ranges++;
  // Only rows that both sides have were compared.
  const ours = new Set(result.members.map((m) => m.uid));
  counts.alliances += Math.min(answer.alliances.length, result.alliances.length);
  counts.totals += Math.min(answer.alliances.length, totals.alliances.length);
  for (const row of answer.members.filter(([uid]) => ours.has(Number(uid)))) {
    const status = String(row[3]);
    counts.statuses[status] = (counts.statuses[status] ?? 0) + 1;
    counts.members++;
  }
}

/** The whole check of one End, in one state of the database; throws a Stop when it can't prove anything. */
async function compareEnd(
  db: Db,
  end: KillsCheckEnd,
  counts: Counts,
  limits: Limits,
  deadline: number,
) {
  await db.transaction(
    async (tx) => {
      const own = limited(tx, counts, limits, deadline);
      // A planner setting, not data: KILLS_CALC_SQL says why.
      await stopping("sql_failed", () => own.execute(sql`set local enable_nestloop = off`));
      const state = await stopping("sql_failed", () => stateOf(own));
      await stopping("sql_failed", () => checkSize(own, end, counts, limits));
      const plan = await stopping("sql_failed", () =>
        own.execute<Range>(
          sql.raw(
            `${picked(end)} select n, kind, from_id, to_id, from_key, to_key from plan order by n`,
          ),
        ),
      );
      // The minimum coverage, set before anything is compared.
      counts.ranges_planned = plan.rows.length;
      if (!plan.rows.some((r) => r.kind === "whole")) throw new Stop("no_range");
      if (plan.rows.length > limits.ranges) throw new Stop("too_many_ranges");
      for (const range of plan.rows) {
        const before = counts.members;
        await compareRange(own, end, range, { counts, limits });
        if (counts.members === before) throw new Stop("nothing_compared");
      }
      if ((await stopping("sql_failed", () => stateOf(own))) !== state)
        throw new Stop("not_one_state");
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

const noCounts = (): Counts => ({
  ranges_planned: 0,
  ranges: 0,
  alliances: 0,
  members: 0,
  totals: 0,
  statements: 0,
  values: 0,
  result_bytes: 0,
  statuses: {},
  mismatches: {},
});

/** The verdict on a run that reached its end, or stopped with a reason. */
function verdict(counts: Counts, reason: Reason | null) {
  const { bad_gain = 0, ...differences } = counts.mismatches;
  if (Object.keys(differences).length > 0) return { result: "mismatch", reason };
  if (reason) return { result: "not_proven", reason };
  if (bad_gain > 0) return { result: "not_proven", reason: "bad_gain" };
  if (counts.ranges < counts.ranges_planned || counts.ranges === 0)
    return { result: "not_proven", reason: "incomplete_coverage" };
  return { result: "pass", reason: null };
}

export interface KillsCheckDeps {
  now: () => Date;
  env: Pick<ScheduleConfig, "SNAPSHOT_WINDOW_MIN">;
}

/** Checks the next End, if any: "none" when there is nothing to do, else what its row now says. */
export async function killsCheck(
  db: Db,
  deps: KillsCheckDeps,
  limits: Limits = CHECK_LIMITS,
): Promise<string> {
  const started = performance.now();
  const base = (end: KillsCheckEnd) => ({
    version: KILLS_CHECK_VERSION,
    end_finished_at: end.finishedAt,
  });
  const rules = {
    version: KILLS_CHECK_VERSION,
    quietMs: QUIET_MS,
    busyMs: QUIET_MS,
    windowMs: deps.env.SNAPSHOT_WINDOW_MIN * 60_000,
  };
  const claim = await claimKillsCheck(db, deps.now(), rules, (end) => ({
    ...base(end),
    result: "not_proven",
    reason: "started",
  }));
  if (!claim) return "none";
  const counts = noCounts();
  const reason = await stopping("sql_failed", () =>
    compareEnd(db, claim.end, counts, limits, started + limits.ms),
  ).then(
    () => null,
    (stop: Stop) => stop.reason,
  );
  const outcome = verdict(counts, reason);
  const data = { ...base(claim.end), ...outcome, ...counts };
  const saved = await finishKillsCheck(
    db,
    claim.id,
    redact({ ...data, duration_ms: Math.round(performance.now() - started) }),
  );
  return saved ? outcome.result : "row_gone";
}

/** Whether the check may run now: inside its dates and outside every event window. */
export function killsCheckDue(
  now: Date,
  env: ScheduleConfig,
  window: typeof KILLS_CHECK_WINDOW = KILLS_CHECK_WINDOW,
): boolean {
  if (!window || now < new Date(window.from) || now >= new Date(window.to)) return false;
  return !inEventWindow(now, env);
}

/**
 * After a tick that opened the database: the check, on one connection of its own. It is never awaited, and a
 * failure is one fixed code on the console, so it can't delay or stop any other work. True when scheduled.
 */
export function scheduleKillsCheck(
  ctx: AppContext,
  window: typeof KILLS_CHECK_WINDOW = KILLS_CHECK_WINDOW,
): boolean {
  if (!killsCheckDue(ctx.now(), ctx.env, window)) return false;
  after(async () => {
    try {
      const { db, close } = ctx.openDb({
        max: 1,
        connectionTimeoutMillis: 5_000,
        query_timeout: CHECK_LIMITS.ms + 1_000,
      });
      try {
        console.info("kills.check", { result: await killsCheck(db, ctx) });
      } finally {
        await close();
      }
    } catch {
      // A code only: an error's text can quote a query's values. The claimed row still says `started`.
      console.error("kills.check_failed");
    }
  });
  return true;
}
