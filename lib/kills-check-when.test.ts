// When the one-off kills check (D173) runs, which End it takes, and what stops it. Invented data on PGlite;
// after() is captured.
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { TEST_ENV, testContext } from "./app-context.test-helpers";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { KILLS_CHECK_VERSION, killsCheck, killsCheckDue, scheduleKillsCheck } from "./kills-check";
import { READINGS } from "./kills-check.test-helpers";
import { BLUE, BOTH, GREEN, RED } from "./kills.test-helpers";
import { storeEvent } from "./queries/kills.test-helpers";
import { dailyReads, runLogs, snapshots } from "./schema";
import { squadReads } from "./schema-squads";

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
const DEPS = { now: () => NOW, env: TEST_ENV, ends: 9 };
const OPEN = { from: "2026-12-07T00:00:00Z", to: "2026-12-09T00:00:00Z", ends: 9 };

/** A Start and an End only: one range, so each check is short. */
const store = (day = 0) =>
  storeEvent(db, {
    day,
    expected: [RED, BLUE, GREEN],
    readings: READINGS.filter((r) => r.key === "start" || r.key === "end"),
  });

const rowsOf = async () =>
  (await db.select().from(runLogs)).map((r) => ({
    snapshotId: r.snapshotId,
    code: r.code,
    level: r.level,
    data: r.data as Record<string, unknown>,
  }));
/** Changes fields of every stored row. */
const setData = (change: object) =>
  db.update(runLogs).set({ data: sql`${runLogs.data} || ${JSON.stringify(change)}::jsonb` });
const onlyRow = async () => {
  const [first, ...rest] = await rowsOf();
  expect(rest).toEqual([]);
  if (!first) throw new Error("no row");
  return first;
};

describe("which End it takes, and what stops it", () => {
  it("leaves `started` after a crash, and checks no End until the version changes", async () => {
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
    const minutes = (n: number) => ({ ...DEPS, now: () => new Date(NOW.getTime() + n * 60_000) });
    expect(await killsCheck(db, minutes(600))).toBe("none");
    // Another version's run may still be going, for twice as long as a function can live.
    await setData({ version: KILLS_CHECK_VERSION - 1 });
    expect(await killsCheck(db, minutes(9))).toBe("none");
    // Then every End is checked again, the first one too.
    expect([await killsCheck(db, minutes(11)), await killsCheck(db, minutes(11))]).toEqual([
      "pass",
      "pass",
    ]);
    expect((await rowsOf()).map((r) => [r.snapshotId, r.data.version, r.data.reason])).toEqual([
      [first.ids.get("end"), KILLS_CHECK_VERSION - 1, "started"],
      [first.ids.get("end"), KILLS_CHECK_VERSION, null],
      [second.ids.get("end"), KILLS_CHECK_VERSION, null],
    ]);
  });

  it("checks an End that passed again after a version change", async () => {
    await store();
    expect([await killsCheck(db, DEPS), await killsCheck(db, DEPS)]).toEqual(["pass", "none"]);
    await setData({ version: KILLS_CHECK_VERSION - 1 });
    expect(await killsCheck(db, DEPS)).toBe("pass");
    expect(await rowsOf()).toHaveLength(2);
  });

  it.each([
    ["took over 90 s", { duration_ms: 90_001 }, "none"],
    ["took 90 s", { duration_ms: 90_000 }, "pass"],
    ["timed out", { result: "not_proven", reason: "timeout" }, "none"],
  ])("after a check that %s, gives the next End: %s", async (_name, change, next) => {
    await store(0);
    await store(1);
    expect(await killsCheck(db, DEPS)).toBe("pass");
    await setData(change);
    expect(await killsCheck(db, DEPS)).toBe(next);
  });

  it("checks no more Ends than the release allows", async () => {
    await store(0);
    await store(1);
    const first = { ...DEPS, ends: 1 };
    expect([await killsCheck(db, first), await killsCheck(db, first)]).toEqual(["pass", "none"]);
    expect(await killsCheck(db, { ...DEPS, ends: 2 })).toBe("pass");
  });

  it("never takes the End of an admin-only event, so it uses none of the Ends allowed", async () => {
    await storeEvent(db, {
      day: 0,
      expected: [RED, BLUE, GREEN],
      readings: READINGS.filter((r) => r.key === "start" || r.key === "end"),
      values: { visibility: "admin" },
    });
    const shown = await store(1);
    const one = { ...DEPS, ends: 1 };
    expect([await killsCheck(db, one), await killsCheck(db, one)]).toEqual(["pass", "none"]);
    expect((await rowsOf()).map((r) => r.snapshotId)).toEqual([shown.ids.get("end")]);
  });
});

describe("when it runs", () => {
  it("is off without dates, and never runs outside them or during an event window", () => {
    expect(killsCheckDue(NOW, TEST_ENV)).toBe(false);
    expect(killsCheckDue(NOW, TEST_ENV, OPEN)).toBe(true);
    expect(killsCheckDue(new Date(OPEN.to), TEST_ENV, OPEN)).toBe(false);
    expect(killsCheckDue(new Date("2026-12-06T23:59:59Z"), TEST_ENV, OPEN)).toBe(false);
    // Sat 2026-12-12 12:00 ST, inside the KvK.
    const all = { from: "2026-12-01T00:00:00Z", to: "2027-01-01T00:00:00Z", ends: 9 };
    expect(killsCheckDue(new Date("2026-12-12T14:00:00Z"), TEST_ENV, all)).toBe(false);
    // Monday to Friday only, in server time (UTC−2): Monday's first hours in UTC are still Sunday.
    const due = (at: string) => killsCheckDue(new Date(at), TEST_ENV, all);
    expect([due("2026-12-13T12:00:00Z"), due("2026-12-14T01:00:00Z")]).toEqual([false, false]);
    expect([due("2026-12-14T03:00:00Z"), due("2026-12-11T12:00:00Z")]).toEqual([true, true]);
    // Not while the daily read is due.
    const [hh = 0, mm = 0] = TEST_ENV.DAILY_ROSTER_AT.split(":").map(Number);
    const daily = new Date(Date.UTC(2026, 11, 8, hh + 2, mm + 1));
    expect(killsCheckDue(daily, TEST_ENV, all)).toBe(false);
    // Nor when a check of up to 130 s could still be running as it starts, a minute before `daily`.
    const before = (ms: number) => new Date(daily.getTime() - 60_000 - ms);
    expect(killsCheckDue(before(130_000), TEST_ENV, all)).toBe(false);
    expect(killsCheckDue(before(130_001), TEST_ENV, all)).toBe(true);
  });

  it("waits while the daily read or a squads queue isn't finished", async () => {
    await store();
    const day = "2026-12-07";
    const startedAt = new Date(NOW.getTime() - 3_600_000);
    await db.insert(dailyReads).values({ day, startedAt, status: "running" });
    expect(await killsCheck(db, DEPS)).toBe("none");
    await db.update(dailyReads).set({ status: "complete" });
    const queue = { day, unionId: RED, startedAt, batchAt: startedAt, members: 1 };
    await db.insert(squadReads).values({ ...queue, status: "running" });
    expect(await killsCheck(db, DEPS)).toBe("none");
    await db.update(squadReads).set({ status: "done" });
    expect(await killsCheck(db, DEPS)).toBe("pass");
  });

  it("stops waiting for a check that hangs, and never longer than 130 s", async () => {
    const { ctx, clock } = testContext(db);
    clock.now = NOW;
    const hung = { transaction: () => new Promise(() => undefined) } as unknown as Db;
    const openDb = () => ({ db: hung, close: async () => undefined });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.useFakeTimers();
    try {
      expect(scheduleKillsCheck({ ...ctx, openDb }, OPEN)).toBe(true);
      let over = false;
      void afterTasks[0]?.().then(() => (over = true));
      await vi.advanceTimersByTimeAsync(129_999);
      expect(over).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(over).toBe(true);
      expect(error.mock.calls).toEqual([["kills.check_abandoned"]]);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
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
    expect(openDb.mock.calls[0]?.[0]).toMatchObject({ max: 1, query_timeout: 121_000 });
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
