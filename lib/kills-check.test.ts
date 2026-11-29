// The one-off kills check (D173): the independent SQL against the real reader, what it stores, and every way it
// must not say `pass`. Invented data on PGlite; after() is captured.
import { type SQL, sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { TEST_ENV, testContext } from "./app-context.test-helpers";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { CHECK_LIMITS, killsCheck, killsCheckDue, scheduleKillsCheck } from "./kills-check";
import { KILLS_PLAN_SQL } from "./kills-check-sql";
import { READINGS, SECRET_KILLS } from "./kills-check.test-helpers";
import { BLUE, BOTH, GREEN, reading, RED, row } from "./kills.test-helpers";
import { storeEvent } from "./queries/kills.test-helpers";
import { runLogs, snapshots } from "./schema";

const afterTasks = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (task: () => Promise<void>) => afterTasks.push(task),
}));

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  afterTasks.length = 0;
  await truncateAll(db);
});

// Tue 2026-12-08 10:00 ST, with no event near; the stored events are in January.
const NOW = new Date("2026-12-08T12:00:00Z");
const DEPS = { now: () => NOW, env: TEST_ENV };
const OPEN = { from: "2026-12-07T00:00:00Z", to: "2026-12-09T00:00:00Z" };

const store = (day = 0, readings = READINGS) =>
  storeEvent(db, { day, expected: [RED, BLUE, GREEN], readings });

const rowsOf = async () =>
  (await db.select().from(runLogs)).map((r) => ({
    snapshotId: r.snapshotId,
    code: r.code,
    level: r.level,
    data: r.data as Record<string, unknown>,
  }));
const onlyRow = async () => {
  const [first, ...rest] = await rowsOf();
  expect(rest).toEqual([]);
  if (!first) throw new Error("no row");
  return first;
};

/** `db` whose transactions' selects go through `step` first; it may throw, or answer in their place. */
function stepped(
  step: (text: string, run: () => Promise<unknown>) => Promise<unknown>,
  config?: Parameters<Db["transaction"]>[1],
): Db {
  const dialect = new PgDialect();
  type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
  const wrap = (tx: Tx): Tx =>
    new Proxy(tx, {
      get(t, k) {
        if (k === "execute")
          return async (q: SQL) => {
            const instead = await step(dialect.sqlToQuery(q).sql, () => t.execute(q));
            return instead ?? t.execute(q);
          };
        if (k === "transaction")
          return (run: (x: Tx) => Promise<unknown>) => t.transaction((x) => run(wrap(x)));
        return Reflect.get(t, k);
      },
    });
  const transaction: Db["transaction"] = (run, given) =>
    db.transaction((tx) => run(wrap(tx)), given && (config ?? given));
  return new Proxy(db, { get: (t, k) => (k === "transaction" ? transaction : Reflect.get(t, k)) });
}

const IS_ANSWER = "json_build_object(\n  'state'";

describe("a run that proves the reader", () => {
  it("compares every planned range and stores counts and codes only", async () => {
    const { eventId, ids } = await store();
    expect(await killsCheck(db, DEPS)).toBe("pass");
    const { snapshotId, code, level, data } = await onlyRow();
    expect([snapshotId, code, level]).toEqual([ids.get("end"), "kills.check", "info"]);
    expect(data).toMatchObject({ version: 1, result: "pass", reason: null, mismatches: {} });
    expect(data.ranges).toBe(data.ranges_planned);
    expect(data.alliances).toBe(3 * Number(data.ranges));
    expect(data.totals).toBe(data.alliances);
    expect(Object.keys(data.statuses as object).sort()).toEqual([
      "counted",
      "fell",
      "never",
      "not_read",
      "only_earlier",
      "only_later",
      "switched",
      "two_lists",
      "unknown",
    ]);
    // Nothing but these fields, and every value a number, a fixed code or a map of counts.
    expect(Object.keys(data).sort()).toEqual([
      "alliances",
      "duration_ms",
      "end_finished_at",
      "members",
      "mismatches",
      "ranges",
      "ranges_planned",
      "reason",
      "result",
      "result_bytes",
      "statements",
      "statuses",
      "totals",
      "values",
      "version",
    ]);
    const text = JSON.stringify(data);
    for (const secret of ["Member", "Alliance", String(SECRET_KILLS), '"T1"', "start"])
      expect(text).not.toContain(secret);
    expect(eventId).toBeGreaterThan(0);
  });

  it("plans Start → End, the noon ranges, two different missing readings and one step", async () => {
    const { eventId } = await store();
    const plan = await db.execute<{ kind: string; from_key: string; to_key: string }>(
      sql.raw(
        `with picked(event_id, window_n) as (values (${eventId}, 1)), ${KILLS_PLAN_SQL} select * from plan order by n`,
      ),
    );
    expect(plan.rows.map((r) => [r.kind, r.from_key, r.to_key])).toEqual([
      ["whole", "start", "end"],
      ["before_noon", "start", "2026-01-01T14:00Z"],
      ["noon_to_two", "2026-01-01T14:00Z", "2026-01-01T16:00Z"],
      ["after_noon", "2026-01-01T14:00Z", "end"],
      ["incomplete", "2026-01-01T15:00Z", "end"],
      ["one_step", "2026-01-01T14:00Z", "2026-01-01T15:00Z"],
      ["other", "2026-01-01T16:00Z", "end"],
    ]);
  });

  it("takes one End per tick, each once, and an End whose finished time changed again", async () => {
    const first = await store(0);
    const second = await store(1);
    expect([await killsCheck(db, DEPS), await killsCheck(db, DEPS)]).toEqual(["pass", "pass"]);
    expect(await killsCheck(db, DEPS)).toBe("none");
    expect((await rowsOf()).map((r) => r.snapshotId)).toEqual([
      first.ids.get("end"),
      second.ids.get("end"),
    ]);
    await db.update(snapshots).set({ finishedAt: new Date("2026-02-01T00:00:00Z") });
    expect(await killsCheck(db, DEPS)).toBe("pass");
  });

  it("checks each window of an event on its own End", async () => {
    const two = [
      reading("w2-start", [row(RED, 700, { 1: SECRET_KILLS + 900 })], 2),
      reading("end", [row(RED, 715, { 1: SECRET_KILLS + 950 })], 2),
    ];
    const one = READINGS.map((r) => (r.key === "end" ? { ...r, key: "w1-end" } : r));
    const { ids } = await store(0, [...one, ...two]);
    expect([await killsCheck(db, DEPS), await killsCheck(db, DEPS)]).toEqual(["pass", "pass"]);
    expect((await rowsOf()).map((r) => r.snapshotId)).toEqual([ids.get("w1-end"), ids.get("end")]);
  });
});

describe("a run that must not pass", () => {
  it("finds one value that only the reader sees, and stores no player data", async () => {
    await store();
    const oneMore = stepped(async (text, run) => {
      if (!text.includes("as members")) return undefined;
      const read = (await run()) as { rows: { members: [number, string, number | null][] }[] };
      const first = read.rows.flatMap((r) => r.members).find((m) => m[2] !== null);
      if (first) first[2] = (first[2] ?? 0) + 1;
      return read;
    });
    expect(await killsCheck(oneMore, DEPS)).toBe("mismatch");
    const { data } = await onlyRow();
    expect(data).toMatchObject({ result: "mismatch", reason: null });
    expect(Number((data.mismatches as Record<string, number>).member_gain)).toBeGreaterThan(0);
    expect(JSON.stringify(data)).not.toMatch(/Member|7319/);
  });

  it("finds a row that only one side reads", async () => {
    await store();
    const without = stepped(async (text, run) => {
      if (!text.includes("as found")) return undefined;
      const read = (await run()) as { rows: { found: { reads: { rows: unknown[] }[] } }[] };
      for (const r of read.rows[0]?.found.reads ?? []) r.rows.splice(0, 1);
      return read;
    });
    expect(await killsCheck(without, DEPS)).toBe("mismatch");
    const { data } = await onlyRow();
    expect(Object.keys(data.mismatches as object)).toContain("absent");
  });

  it("is not proven when Start → End can't be compared, or holds nobody", async () => {
    await store(0, READINGS.slice(1));
    expect(await killsCheck(db, DEPS)).toBe("not_proven");
    expect((await onlyRow()).data).toMatchObject({ reason: "no_range", ranges: 0 });
    await truncateAll(db);
    await store(0, [reading("start", [row(RED, 0, {})]), reading("end", [row(RED, 240, {})])]);
    expect(await killsCheck(db, DEPS)).toBe("not_proven");
    expect((await onlyRow()).data).toMatchObject({ reason: "nothing_compared", members: 0 });
  });

  it.each([
    ["too_many_statements", { statements: 5 }],
    ["too_many_values", { values: 10 }],
    ["too_many_ranges", { ranges: 2 }],
    ["too_large", { resultBytes: 100 }],
    ["timeout", { ms: 0 }],
  ] as const)("is not proven past its limit: %s", async (reason, limit) => {
    await store();
    expect(await killsCheck(db, DEPS, { ...CHECK_LIMITS, ...limit })).toBe("not_proven");
    const { data } = await onlyRow();
    expect(data).toMatchObject({ result: "not_proven", reason });
    expect(Number(data.ranges)).toBeLessThan(Math.max(1, Number(data.ranges_planned)));
    // Never tried again for this version.
    expect(await killsCheck(db, DEPS)).toBe("none");
  });

  it("keeps only a fixed code when either side's query fails or times out", async () => {
    const secret = new Error("Failed query: select 'Member 1' params: 73190000");
    const late = Object.assign(new Error("canceling"), { code: "57014" });
    const cases = [
      ["sql_failed", IS_ANSWER, secret],
      ["reader_failed", "as members", secret],
      ["timeout", "as members", new Error("wrapped", { cause: late })],
    ] as const;
    for (const [reason, at, error] of cases) {
      await truncateAll(db);
      await store();
      const failing = stepped(async (text) => {
        if (text.includes(at)) throw error;
      });
      expect(await killsCheck(failing, DEPS)).toBe("not_proven");
      const { data } = await onlyRow();
      expect(data).toMatchObject({ result: "not_proven", reason });
      expect(JSON.stringify(data)).not.toMatch(/Member|73190000|canceling/);
    }
  });

  it("is not proven when the two sides could read different states", async () => {
    await store();
    const readCommitted = stepped(async () => undefined, { isolationLevel: "read committed" });
    expect(await killsCheck(readCommitted, DEPS)).toBe("not_proven");
    expect((await onlyRow()).data.reason).toBe("not_one_state");
    // The state is also read again at the end: a different one there proves nothing either.
    await truncateAll(db);
    await store();
    let asked = 0;
    const moved = stepped(async (text) =>
      text.includes("pg_current_snapshot")
        ? { rows: [{ isolation: "repeatable read", read_only: "on", state: `${asked++}` }] }
        : undefined,
    );
    expect(await killsCheck(moved, DEPS)).toBe("not_proven");
    expect((await onlyRow()).data.reason).toBe("not_one_state");
  });

  it("leaves `started` after a crash, never tries that End again, and waits before the next one", async () => {
    const first = await store(0);
    const second = await store(1);
    const crashing = new Proxy(db, {
      get(t, k) {
        if (k === "update")
          return () => {
            throw new Error("killed");
          };
        return Reflect.get(t, k);
      },
    });
    await expect(killsCheck(crashing, DEPS)).rejects.toThrow("killed");
    expect((await onlyRow()).data).toMatchObject({ result: "not_proven", reason: "started" });
    // It may still be running, as far as another tick can tell.
    const minutes = (n: number) => ({ ...DEPS, now: () => new Date(NOW.getTime() + n * 60_000) });
    expect(await killsCheck(db, minutes(4))).toBe("none");
    expect([await killsCheck(db, minutes(6)), await killsCheck(db, minutes(6))]).toEqual([
      "pass",
      "none",
    ]);
    expect((await rowsOf()).map((r) => [r.snapshotId, r.data.reason])).toEqual([
      [first.ids.get("end"), "started"],
      [second.ids.get("end"), null],
    ]);
  });

  it("stores nothing when its claimed row is gone", async () => {
    await store();
    const gone = stepped(async (text) => {
      if (text.includes("as members")) throw new Error("stop here");
    });
    const removing = new Proxy(gone, {
      get: (t, k) =>
        k === "update"
          ? (table: typeof runLogs) => ({
              set: (data: object) => ({
                where: (w: SQL) => ({
                  returning: async (columns: { id: typeof runLogs.id }) => {
                    await db.delete(runLogs);
                    return db.update(table).set(data).where(w).returning(columns);
                  },
                }),
              }),
            })
          : Reflect.get(t, k),
    });
    expect(await killsCheck(removing, DEPS)).toBe("row_gone");
    expect(await rowsOf()).toEqual([]);
  });

  it("lets one of two ticks at once check an End", async () => {
    await store();
    const outcomes = await Promise.all([killsCheck(db, DEPS), killsCheck(db, DEPS)]);
    expect(outcomes.sort()).toEqual(["none", "pass"]);
    await onlyRow();
  });

  it("uses the newest sample when the End has no usable row, as the reader does", async () => {
    const failed = { ...row(RED, 240, { 1: 1 }), error: "HTTP 503" };
    await store(0, [...READINGS.slice(0, 4), reading("end", [failed])]);
    expect(await killsCheck(db, DEPS)).toBe("pass");
  });
});

describe("when it runs", () => {
  it("is off without dates, and never runs outside them or during an event window", () => {
    expect(killsCheckDue(NOW, TEST_ENV)).toBe(false);
    expect(killsCheckDue(NOW, TEST_ENV, OPEN)).toBe(true);
    expect(killsCheckDue(new Date(OPEN.to), TEST_ENV, OPEN)).toBe(false);
    expect(killsCheckDue(new Date("2026-12-06T23:59:59Z"), TEST_ENV, OPEN)).toBe(false);
    // Sat 2026-12-12 12:00 ST, inside the KvK.
    const all = { from: "2026-12-01T00:00:00Z", to: "2027-01-01T00:00:00Z" };
    expect(killsCheckDue(new Date("2026-12-12T14:00:00Z"), TEST_ENV, all)).toBe(false);
  });

  it("waits while a reading runs, a stored event is on, or one is about to start", async () => {
    await store();
    const soon = new Date(NOW.getTime() + 4 * 60_000);
    const later = new Date(NOW.getTime() + 3_600_000);
    const values = { beforeAt: soon, afterAt: later, isTest: true };
    await storeEvent(db, { day: 5, expected: BOTH, readings: [], values });
    expect(await killsCheck(db, DEPS)).toBe("none");
    // Six minutes before it, the check may start; the next one waits for the reading that is running.
    const at = (now: Date) => ({ ...DEPS, now: () => now });
    expect(await killsCheck(db, at(new Date(soon.getTime() - 6 * 60_000)))).toBe("pass");
    await truncateAll(db);
    const { eventId } = await store();
    await db.insert(snapshots).values({
      eventId,
      phase: "sample",
      slotAt: NOW,
      startedAt: new Date(NOW.getTime() - 20_000),
      status: "running",
    });
    expect(await killsCheck(db, DEPS)).toBe("none");
    expect(await rowsOf()).toEqual([]);
  });

  it("runs in its own after(), on one connection, and a failure is one fixed code", async () => {
    const { ctx, clock } = testContext(db);
    clock.now = NOW;
    expect(scheduleKillsCheck(ctx)).toBe(false);
    expect(afterTasks).toEqual([]);
    await store();
    const closed = vi.fn(async () => undefined);
    const openDb = vi.fn<typeof ctx.openDb>(() => ({ db, close: closed }));
    expect(scheduleKillsCheck({ ...ctx, openDb }, OPEN)).toBe(true);
    expect(await rowsOf()).toEqual([]);
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    await afterTasks[0]?.();
    expect(openDb.mock.calls[0]?.[0]).toMatchObject({ max: 1, query_timeout: 31_000 });
    expect(closed).toHaveBeenCalledOnce();
    expect(info.mock.calls).toEqual([["kills.check", { result: "pass" }]]);

    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const down = () => {
      throw new Error("postgres://user:secret@host");
    };
    expect(scheduleKillsCheck({ ...ctx, openDb: down }, OPEN)).toBe(true);
    await afterTasks[1]?.();
    expect(error.mock.calls).toEqual([["kills.check_failed"]]);
    vi.restoreAllMocks();
  });
});
