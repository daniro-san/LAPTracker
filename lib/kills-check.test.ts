// The one-off kills check (D173): the independent SQL against the real reader, what it stores, and every way it
// must not say `pass`. Invented data on PGlite.
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { TEST_ENV } from "./app-context.test-helpers";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { killsCheck } from "./kills-check";
import { CHECK_LIMITS } from "./kills-check-run";
import { READINGS } from "./kills-check.test-helpers";
import { BLUE, GREEN, reading, RED, row } from "./kills.test-helpers";
import { storeEvent } from "./queries/kills.test-helpers";
import { runLogs } from "./schema";

/** When set, the reader's answers name this From key instead of their own. */
const renamed = vi.hoisted(() => ({ from: null as string | null }));
vi.mock("./queries/kills", async (importOriginal) => {
  const real = await importOriginal<typeof import("./queries/kills")>();
  return {
    ...real,
    eventKills: async (...args: Parameters<typeof real.eventKills>) => {
      const result = await real.eventKills(...args);
      return result && renamed.from !== null ? { ...result, from: renamed.from } : result;
    },
  };
});

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  renamed.from = null;
  await truncateAll(db);
});

// Tue 2026-12-08 10:00 ST, with no event near; the stored events are in January.
const NOW = new Date("2026-12-08T12:00:00Z");
const DEPS = { now: () => NOW, env: TEST_ENV, ends: 9 };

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

  it("finds a range that the reader answered under another key", async () => {
    await store();
    renamed.from = "2026-01-01T13:00Z";
    expect(await killsCheck(db, DEPS)).toBe("mismatch");
    expect(Object.keys((await onlyRow()).data.mismatches as object)).toEqual(["range_key"]);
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

  it("finds one ordinary player's timeline that differs, though the few read again agree", async () => {
    await store();
    const changed = stepped(async (text, run) => {
      if (!text.includes("group by l.uid")) return undefined;
      const read = (await run()) as { rows: { uid: string; listed: [number, number][] }[] };
      const last = read.rows.find((r) => Number(r.uid) === 30)?.listed.find((x) => x[1] === 4);
      if (!last) throw new Error("no value to change");
      last[1] = 5;
      return read;
    });
    expect(await killsCheck(changed, DEPS)).toBe("mismatch");
    expect(Object.keys((await onlyRow()).data.mismatches as object)).toEqual(["timeline"]);
  });

  it("finds a player's timeline that only the SQL has", async () => {
    await store();
    const without = stepped(async (text, run) => {
      if (!text.includes("group by l.uid")) return undefined;
      const read = (await run()) as { rows: { uid: string }[] };
      return { ...read, rows: read.rows.filter((r) => Number(r.uid) !== 30) };
    });
    expect(await killsCheck(without, DEPS)).toBe("mismatch");
    expect(Object.keys((await onlyRow()).data.mismatches as object)).toEqual(["timeline_missing"]);
  });

  it("finds a window whose readings the reader gives otherwise", async () => {
    await store();
    const failed = stepped(async (text, run) => {
      if (!text.includes("as found")) return undefined;
      const read = (await run()) as { rows: { found: { reads: { slot: number | null }[] } }[] };
      for (const r of read.rows[0]?.found.reads ?? []) if (r.slot !== null) r.slot += 1;
      return read;
    });
    expect(await killsCheck(failed, DEPS)).toBe("mismatch");
    expect(Object.keys((await onlyRow()).data.mismatches as object)).toContain("reading_slot");
  });

  it("is not proven when its time ran out on the last answer, though both sides agree", async () => {
    await store();
    const clock = vi.spyOn(performance, "now");
    let asked = 0;
    const late = stepped(async (text, run) => {
      if (!text.includes("pg_current_snapshot") || ++asked < 2) return undefined;
      const read = await run();
      clock.mockReturnValue(Number.MAX_SAFE_INTEGER);
      return read;
    });
    expect(await killsCheck(late, DEPS)).toBe("not_proven");
    clock.mockRestore();
    expect((await onlyRow()).data).toMatchObject({ reason: "timeout", mismatches: {} });
  });

  it("is not proven when the SQL leaves out a type of range", async () => {
    await store();
    const without = stepped(async (text, run) => {
      if (!text.includes("'kinds'")) return undefined;
      const read = (await run()) as { rows: { scope: { kinds: unknown[] } }[] };
      read.rows[0]?.scope.kinds.pop();
      return read;
    });
    expect(await killsCheck(without, DEPS)).toBe("not_proven");
    expect((await onlyRow()).data).toMatchObject({
      reason: "incomplete_coverage",
      range_types: { other: { state: "not_proven", reason: null } },
    });
  });

  it("is not proven when no member, or no range, was compared", async () => {
    await store(0, [reading("start", [row(RED, 0, {})]), reading("end", [row(RED, 240, {})])]);
    expect(await killsCheck(db, DEPS)).toBe("not_proven");
    expect((await onlyRow()).data).toMatchObject({ reason: "nothing_compared", members: 0 });
    // Something usable, but no two readings to compare.
    await truncateAll(db);
    await store(0, [reading("2026-01-01T14:00Z", [row(RED, 60, { 1: 1 })]), reading("end", [])]);
    expect(await killsCheck(db, DEPS)).toBe("not_proven");
    expect((await onlyRow()).data).toMatchObject({
      ...{ reason: "nothing_compared", ranges: 0, nothing_usable: false },
    });
  });

  const usedNothing = [READINGS[0] ?? reading("start", []), reading("end", [])];

  it.each([
    ["the separate SQL finds a usable row", "as usable_rows", { usable_rows: 1 }],
    ["the separate SQL gives no answer", "as usable_rows", null],
  ])("can't pass with nothing usable when %s", async (_name, at, answer) => {
    await store(0, usedNothing);
    const changed = stepped(async (text) =>
      text.includes(at) ? { rows: answer ? [answer] : [] } : undefined,
    );
    expect(await killsCheck(changed, DEPS)).toBe("not_proven");
    expect((await onlyRow()).data).toMatchObject({
      ...{ reason: "nothing_compared", nothing_usable: false },
    });
  });

  type Scope = { kinds: [string, number | null, string | null][]; after: unknown; readings: [] };
  it.each<[string, (s: Scope) => void]>([
    ["a type of range has no reason", (s) => void (s.kinds[0] = ["whole", null, null])],
    ["a type of range is left out", (s) => void s.kinds.pop()],
    ["its End isn't the one it took", (s) => void (s.after = [987_654, "end"])],
    ["its End isn't one of the readings", (s) => void (s.after = [...[s.after].flat(), "x"])],
  ])("can't pass with nothing usable when %s", async (_name, change) => {
    const { ids } = await store(0, usedNothing);
    const changed = stepped(async (text, run) => {
      if (!text.includes("'kinds'")) return undefined;
      const read = (await run()) as { rows: { scope: Scope }[] };
      const scope = read.rows[0]?.scope;
      if (!scope) throw new Error("no scope");
      change(scope);
      if (Array.isArray(scope.after) && scope.after.length === 3)
        scope.after = [ids.get("end"), "x"];
      return read;
    });
    expect(await killsCheck(changed, DEPS)).toBe("not_proven");
    expect((await onlyRow()).data.result).toBe("not_proven");
  });

  it("can't pass with nothing usable when the reader gives a result, or with a row off the list", async () => {
    // Between windows this End has its own key, and the reader answers it with no figure at all.
    const between = [usedNothing[0] ?? reading("start", []), reading("w1-end", [])];
    await store(0, between);
    expect(await killsCheck(db, DEPS)).toBe("not_proven");
    expect((await onlyRow()).data).toMatchObject({
      ...{ reason: "nothing_compared", nothing_usable: false },
    });
    await truncateAll(db);
    await store(0, [usedNothing[0] ?? reading("start", []), reading("end", [row(99, 60, {})])]);
    expect(await killsCheck(db, DEPS)).toBe("not_proven");
    expect((await onlyRow()).data).toMatchObject({ reason: "off_list", off_list: 1 });
  });

  it("is not proven with any row of an alliance off the list, stale and failed rows too", async () => {
    const stale = { ...row(99, 60, { 1: 9_999_999 }), isFresh: false };
    const failed = { ...row(98, 60, {}), error: "HTTP 503" };
    for (const extra of [stale, failed, row(97, 60, { 1: 5 })]) {
      await truncateAll(db);
      await store(0, [
        ...READINGS.slice(0, 1),
        ...READINGS.slice(1).map((r, i) => (i === 0 ? { ...r, rows: [...r.rows, extra] } : r)),
      ]);
      expect(await killsCheck(db, DEPS)).toBe("not_proven");
      // Everything else was still compared, and agreed.
      const { data } = await onlyRow();
      expect(data).toMatchObject({ reason: "off_list", off_list: 1, mismatches: {} });
      expect(data.ranges).toBe(data.ranges_planned);
    }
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
    // A type of range that wasn't reached is never called compared.
    const types = Object.values(data.range_types as Record<string, { state: string }>);
    expect(types.some((t) => t.state === "not_proven")).toBe(true);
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
