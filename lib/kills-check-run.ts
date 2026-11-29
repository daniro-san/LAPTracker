// What the one-off kills check (lib/kills-check.ts, D173) compares, for one window's End: the real readers and
// the independent SQL, in memory, inside one read-only repeatable-read transaction. Everything it returns is a
// count, a fixed code, or the id, state and finish time of a reading it used. Removed with the check.
import { sql, type SQL } from "drizzle-orm";

import type { Db } from "./db";
import type { KillsResult } from "./kills";
import { KILLS_ANSWER_SQL, KILLS_CALC_SQL } from "./kills-calc-sql";
import {
  KILLS_PAIRS_SQL,
  KILLS_PLAN_SQL,
  KILLS_SCOPE_SQL,
  killsUsableSql,
} from "./kills-check-sql";
import {
  compareAnswers,
  compareReadings,
  compareTimeline,
  type Mismatches,
  type SqlAnswer,
  type SqlScope,
} from "./kills-compare";
import { KILLS_STEPS_SQL } from "./kills-steps-sql";
import {
  eventKills,
  killsReadings,
  killsTotals,
  type KillsTotals,
  playerEventKills,
  windowTimelines,
  type KillsReadings,
} from "./queries/kills";
import type { KillsCheckEnd } from "./repo/kills-checks";

export const CHECK_LIMITS = {
  ms: 120_000,
  /** 12 for each of at most 8 ranges, and 13 around them. */
  statements: 120,
  /** Stored kills values in the window: the biggest event expected has about 52,000. */
  values: 120_000,
  ranges: 8,
  resultBytes: 1_000_000,
};
export type Limits = typeof CHECK_LIMITS;

/** Timelines of each range also read through `playerEventKills`, the reader itself. */
const TIMELINES_READ = 2;

/** Every reason a run proves nothing; a run that never saved its end keeps `started`. */
export type Reason =
  | "started"
  | "timeout"
  | "too_many_statements"
  | "too_many_values"
  | "too_many_ranges"
  | "too_large"
  | "sql_failed"
  | "reader_failed"
  | "not_one_state"
  | "nothing_compared"
  | "incomplete_coverage"
  | "off_list"
  | "bad_gain";

/** A stop with its fixed code: the only thing about a failure that is ever kept. */
export class Stop extends Error {
  constructor(readonly reason: Reason) {
    super(reason);
  }
}

type RangeType = { state: "compared" | "does_not_exist" | "not_proven"; reason: string | null };

export interface Counts {
  ranges_planned: number;
  ranges: number;
  /** For each type of range, whether it was compared, or the SQL's reason why it doesn't exist. */
  range_types: Record<string, RangeType>;
  /** The window's readings that both sides have. */
  readings: number;
  /** Proved, not assumed: no range could be compared, because no sample and no End has a usable row. */
  nothing_usable: boolean;
  alliances: number;
  members: number;
  totals: number;
  /** Players' timelines compared, the steps in them, and how many also went through the reader. */
  timelines: number;
  steps: number;
  timelines_read: number;
  statements: number;
  values: number;
  /** Stored rows of alliances that aren't on the event's list, stale and failed ones too. */
  off_list: number;
  result_bytes: number;
  statuses: Record<string, number>;
  /** How many planned ranges have each reason; `overlap_only`: no other reason. */
  reasons: Record<string, number>;
  /** Figures across alliances that `times_apart` or `overlap` hides, whatever the gains are. */
  hidden: Record<string, number>;
  mismatches: Mismatches;
  /** The readings compared: id, state and finish time. No figure depends on a finish time. */
  snapshots: SqlScope["snapshots"];
}

export const noCounts = (): Counts => ({
  ranges_planned: 0,
  ranges: 0,
  range_types: Object.fromEntries(
    [
      ...["whole", "before_noon", "noon_to_two", "after_noon", "incomplete", "one_step", "other"],
    ].map((kind) => [kind, { state: "not_proven", reason: null }]),
  ),
  readings: 0,
  nothing_usable: false,
  alliances: 0,
  members: 0,
  totals: 0,
  timelines: 0,
  steps: 0,
  timelines_read: 0,
  statements: 0,
  values: 0,
  off_list: 0,
  result_bytes: 0,
  statuses: {},
  reasons: { no_alliances: 0, not_read: 0, times_apart: 0, overlap: 0, overlap_only: 0 },
  hidden: {
    ...{ server: 0, server_overlap_only: 0, pulse: 0, pulse_overlap_only: 0, pulse_all: 0 },
    ...{ matchup: 0, matchup_overlap_only: 0 },
  },
  mismatches: {},
  snapshots: [],
});

/** Postgres' code for a statement its own timeout stopped, wherever the driver or Drizzle put it. */
function timedOut(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause)
    if ("code" in e && e.code === "57014") return true;
  return error instanceof Error && /timeout/i.test(error.message);
}

/** `run`, with any failure turned into a Stop: its own, a timeout, or `otherwise`. */
export async function stopping<T>(otherwise: Reason, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Stop) throw error;
    throw new Stop(timedOut(error) ? "timeout" : otherwise);
  }
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type PlanRange = { from: string; to: string };

/** One run's state: the End, its counts, and when it must stop. */
interface Run {
  db: Db;
  end: KillsCheckEnd;
  counts: Counts;
  limits: Limits;
  deadline: number;
}

/**
 * The transaction as the reader gets it: each statement is counted and may take only the time left. The
 * reader's own transaction becomes a savepoint in this one, so it reads the same state.
 */
function limited(tx: Tx, { counts, limits, deadline }: Omit<Run, "db">): Db {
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

function addAll(into: Record<string, number>, found: Record<string, number>) {
  for (const [code, n] of Object.entries(found)) into[code] = (into[code] ?? 0) + n;
}

/** One of the independent SQL's answers, with the window it is for. */
async function ask<T>({ db, end }: Run, rest: string, column: string): Promise<T> {
  const { rows } = await stopping("sql_failed", () =>
    db.execute<Record<string, T>>(
      sql.raw(
        `with recursive picked(event_id, window_n) as (values (${end.eventId}, ${end.window})), ${KILLS_PLAN_SQL}${rest}`,
      ),
    ),
  );
  const answer = rows[0]?.[column];
  if (answer === undefined || answer === null) throw new Stop("sql_failed");
  return answer;
}

/** The window's size, before anything reads its members: rows by their stored member lists. */
async function checkSize({ db, end, counts, limits }: Run) {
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

const isHidden = (why: readonly string[]) => why.includes("times_apart") || why.includes("overlap");
const isOverlapOnly = (why: readonly string[]) => why.length === 1 && why[0] === "overlap";

function countReasons({ counts }: Run, why: readonly string[]) {
  addAll(counts.reasons, Object.fromEntries(why.map((w) => [w, 1])));
  addAll(counts.reasons, { overlap_only: Number(isOverlapOnly(why)) });
}

/** A figure across alliances over these times: hidden, and whether only by the 80% rule. */
function countHidden({ counts }: Run, name: string, why: readonly string[]) {
  addAll(counts.hidden, {
    [name]: Number(isHidden(why)),
    [`${name}_overlap_only`]: Number(isOverlapOnly(why)),
  });
}

/** The readers' result of one range against the SQL's; the result, for its reasons. */
async function compareFigures(
  run: Run,
  { n, from, to }: PlanRange & { n: number },
  totals: KillsTotals | null | undefined,
) {
  const { db, end, counts, limits } = run;
  const answer = await ask<SqlAnswer>(
    run,
    `, targets as (select event_id, window_n, from_id, to_id from plan where n = ${n}),
      ${KILLS_CALC_SQL} ${KILLS_ANSWER_SQL}`,
    "answer",
  );
  const result = await stopping("reader_failed", () => eventKills(db, end.eventId, from, to));
  if (!result || !totals) throw new Stop("reader_failed");
  counts.result_bytes = Math.max(counts.result_bytes, Buffer.byteLength(JSON.stringify(result)));
  if (counts.result_bytes > limits.resultBytes) throw new Stop("too_large");
  addAll(counts.mismatches, compareAnswers(answer, result, totals));
  // The range it answered, by its keys: the cache keeps a result only under the keys asked for.
  if (result.from !== from || result.to !== to) addAll(counts.mismatches, { range_key: 1 });
  countCompared(counts, answer, result, totals.alliances.length);
  return result;
}

/** Only rows that both sides have were compared. */
function countCompared(counts: Counts, answer: SqlAnswer, result: KillsResult, totals: number) {
  const ours = new Set(result.members.map((m) => m.uid));
  counts.alliances += Math.min(answer.alliances.length, result.alliances.length);
  counts.totals += Math.min(answer.alliances.length, totals);
  for (const row of answer.members.filter(([uid]) => ours.has(Number(uid)))) {
    addAll(counts.statuses, { [String(row[3])]: 1 });
    counts.members++;
  }
}

type Timelines = NonNullable<Awaited<ReturnType<typeof windowTimelines>>>;

/** Other work in this function gets its turn between this many players. */
const PLAYERS_AT_ONCE = 25;

/** Every player's steps in every planned range against the SQL's, and a few through the reader itself. */
async function compareTimelines(run: Run, plan: PlanRange[], timelines: Timelines) {
  const { counts, deadline } = run;
  const rows = await ask<[from: string, to: string, uid: number, hash: string][]>(
    run,
    `, targets as (select event_id, window_n, from_id, to_id from plan), ${KILLS_STEPS_SQL}`,
    "steps",
  );
  const key = (range: PlanRange, uid: number) => `${range.from} ${range.to} ${uid}`;
  const left = new Map(rows.map(([from, to, uid, hash]) => [key({ from, to }, uid), hash]));
  // The players with the most switches and steps: the timelines with the most to get wrong.
  const heaviest: { uid: number; weight: number }[] = [];
  for (const [i, uid] of timelines.uids.entries()) {
    if (i % PLAYERS_AT_ONCE === 0) {
      await new Promise((resolve) => setImmediate(resolve));
      if (performance.now() > deadline) throw new Stop("timeout");
    }
    const stepsIn = timelines.timelineOf(uid);
    let weight = 0;
    for (const range of plan) {
      const steps = stepsIn(range);
      addAll(counts.mismatches, compareTimeline(left.get(key(range, uid)), steps));
      left.delete(key(range, uid));
      counts.timelines++;
      counts.steps += steps.length;
      weight += steps.length + 100 * steps.filter((s) => s.switched).length;
    }
    heaviest.push({ uid, weight });
  }
  // A player only the SQL has.
  if (left.size > 0) addAll(counts.mismatches, { timeline_missing: left.size });
  const hashes = new Map(rows.map(([from, to, uid, hash]) => [key({ from, to }, uid), hash]));
  heaviest.sort((a, b) => b.weight - a.weight || a.uid - b.uid);
  for (const range of plan)
    for (const { uid } of heaviest.slice(0, TIMELINES_READ)) {
      const read = await stopping("reader_failed", () =>
        playerEventKills(run.db, run.end.eventId, uid, range),
      );
      if (!read) throw new Stop("reader_failed");
      addAll(counts.mismatches, compareTimeline(hashes.get(key(range, uid)), read.steps));
      counts.timelines_read++;
    }
}

/** Sets each type of range to `state` when its plan is `n`. */
function markTypes({ counts }: Run, scope: SqlScope, n: number) {
  for (const [kind, plan] of scope.kinds)
    if (plan === n) counts.range_types[kind] = { state: "compared", reason: null };
}

/**
 * With no planned range: whether that is because nothing is usable. The separate SQL finds no usable row in
 * any sample or After, the reader gives no result for Start → End, and the End taken is one of the readings
 * both sides have. Anything else leaves it unproven.
 */
async function proveNothing({ db, end, counts }: Run, scope: SqlScope, info: KillsReadings) {
  const { rows } = await stopping("sql_failed", () =>
    db.execute<{ usable_rows: number }>(sql.raw(killsUsableSql(end.eventId, end.window))),
  );
  const [afterId, afterKey] = scope.after ?? [];
  const ours = info.readings.find((r) => r.key === afterKey);
  const taken = afterId === end.snapshotId && ours?.kind === "after" && ours.window === end.window;
  if (!taken || rows[0]?.usable_rows !== 0) return;
  const start = end.window === 1 ? "start" : `w${end.window}-start`;
  const result = await stopping("reader_failed", () =>
    eventKills(db, end.eventId, start, ours.key),
  );
  counts.nothing_usable = result === null;
}

async function comparePlan(run: Run, scope: SqlScope) {
  const { db, end, counts } = run;
  const info = await stopping("reader_failed", () => killsReadings(db, end.eventId));
  const timelines = await stopping("reader_failed", () =>
    windowTimelines(db, end.eventId, end.window),
  );
  if (!info || !timelines) throw new Stop("reader_failed");
  addAll(counts.mismatches, compareReadings(scope, info, end.window));
  const keys = new Set(info.readings.filter((r) => r.window === end.window).map((r) => r.key));
  counts.readings = scope.readings.filter((r) => keys.has(String(r[0]))).length;
  if (scope.plan.length === 0) await proveNothing(run, scope, info);
  const plan = scope.plan.map(([, from, to]) => ({ from, to }));
  const totals = await stopping("reader_failed", () => killsTotals(db, end.eventId, plan));
  for (const [i, [n, from, to]] of scope.plan.entries()) {
    const { why } = await compareFigures(run, { n, from, to }, totals?.[i]);
    counts.ranges++;
    markTypes(run, scope, n);
    countReasons(run, why);
    countHidden(run, "server", why);
    // `plan` is in order, so 1 is Start → End.
    if (n === 1 && scope.matchup) countHidden(run, "matchup", why);
  }
  await compareTimelines(run, plan, timelines);
}

/** Which intervals between two readings in a row can't have a figure across alliances. */
async function countPulse(run: Run) {
  const pairs = await ask<string[][]>(
    run,
    `, targets as (${KILLS_PAIRS_SQL}), ${KILLS_CALC_SQL}
      select coalesce(json_agg(s.why), '[]') as pairs
      from targets t join state s on s.from_id = t.from_id and s.to_id = t.to_id`,
    "pairs",
  );
  run.counts.hidden.pulse_all = pairs.length;
  for (const why of pairs) countHidden(run, "pulse", why);
}

/** The whole check of one End, in one state of the database; throws a Stop when it can't go on. */
export async function compareEnd(
  db: Db,
  end: KillsCheckEnd,
  { counts, limits, deadline }: Pick<Run, "counts" | "limits" | "deadline">,
) {
  await db.transaction(
    async (tx) => {
      const run = { end, counts, limits, deadline };
      const own: Run = { ...run, db: limited(tx, run) };
      // A planner setting, not data: KILLS_CALC_SQL says why.
      await stopping("sql_failed", () => own.db.execute(sql`set local enable_nestloop = off`));
      const state = await stopping("sql_failed", () => stateOf(own.db));
      await stopping("sql_failed", () => checkSize(own));
      // What must be compared, set by the SQL before anything is.
      const scope = await ask<SqlScope>(own, ` ${KILLS_SCOPE_SQL}`, "scope");
      counts.ranges_planned = scope.plan.length;
      counts.off_list = scope.off_list;
      counts.snapshots = scope.snapshots;
      for (const [kind, plan, reason] of scope.kinds)
        if (plan === null) counts.range_types[kind] = { state: "does_not_exist", reason };
      if (scope.plan.length > limits.ranges) throw new Stop("too_many_ranges");
      await comparePlan(own, scope);
      await countPulse(own);
      if ((await stopping("sql_failed", () => stateOf(own.db))) !== state)
        throw new Stop("not_one_state");
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  // The last answer can arrive late: a timeout is never a pass.
  if (performance.now() > deadline) throw new Stop("timeout");
}
