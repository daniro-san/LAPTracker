// D170 through the routes: a ranks board write that never answers holds up no run, cache clear, message,
// tracked set, response or other work after it; and a roster write that fails because the database is down
// keeps the public pages' shared reads (D143).
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { request, TEST_CRON_SECRET, TEST_PIN, testContext } from "@/lib/app-context.test-helpers";
import { ago, fakeV1, IDS, minutes, roster } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { dailyRosters, snapshots } from "@/lib/schema";
import { ranksBoardReads, trackedSets } from "@/lib/schema-alliances";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
// Work after the answer (`after`) needs a Next request; here it is kept to be run by the test.
const later = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (task: () => Promise<void>) => void later.push(task),
}));

const { POST: tick } = await import("./route");
const { POST: retry } = await import("../daily-read/retry/route");
const { POST: snapshot } = await import("../snapshot/route");

const NIGHT = "2026-11-10T01:37";
const never = new Promise<never>(() => {});

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  later.length = 0;
});

/** `db`, with every insert into daily_rosters failing with `fails()` when it gives an error. */
const failing = (fails: () => unknown): Db =>
  new Proxy(db, {
    get(target, key) {
      if (key !== "insert") return Reflect.get(target, key, target) as unknown;
      return (table: unknown) => {
        const error = table === dailyRosters ? fails() : null;
        if (!error) return target.insert(table as typeof dailyRosters);
        // As Drizzle wraps a driver's error: its message quotes the row.
        const wrapped = new Error("Failed query: insert\nparams: 98765", { cause: error });
        const onConflict = () => Promise.reject(wrapped);
        return {
          values: () => ({ onConflictDoUpdate: onConflict, onConflictDoNothing: onConflict }),
        };
      };
    },
  });

/** The routes' context. With `stalled`, a board's own connection never answers, nor does its close. */
function setup(options: { stalled?: boolean; fails?: () => unknown } = {}) {
  const t = testContext(db);
  holder.ctx = t.ctx;
  let badRead = false;
  t.ctx.v1 = fakeV1((id) =>
    badRead && id === IDS[0] ? new Error("down") : roster(id, ago(t.clock.now, minutes(1))),
  );
  const main = failing(options.fails ?? (() => null));
  const opened = { board: 0 };
  t.ctx.openDb = (size) => {
    if (size?.query_timeout === undefined) return { db: main, close: async () => {} };
    opened.board++;
    if (!options.stalled) return { db, close: async () => {} };
    return {
      db: { insert: () => ({ values: () => never }) } as unknown as Db,
      close: () => never,
    };
  };
  const invalidate = vi.spyOn(t.ctx.publicCache, "invalidate");
  const at = (iso: string) => (t.clock.now = new Date(`${iso}:00Z`));
  const cron = { authorization: `Bearer ${TEST_CRON_SECRET}` };
  const pin = { "x-edit-pin": TEST_PIN };
  return {
    ...t,
    opened,
    invalidate,
    messages: () => t.posts.length + t.edits.length,
    failRead: (on: boolean) => (badRead = on),
    tick: (iso: string) => (at(iso), tick(request("/api/tick", { headers: cron }))),
    retry: (iso: string) => (at(iso), retry(request("/api/daily-read/retry", { headers: pin }))),
    snapshot: (iso: string, phase: string) => (
      at(iso),
      snapshot(request(`/api/snapshot?phase=${phase}`, { headers: pin }))
    ),
  };
}

describe("a ranks board write that never answers (D170)", () => {
  // Saturday 2026-11-07: Start 12:00 UTC, End 16:00 UTC; the manual End below is an early one.
  it.each([
    ["the tick", "2026-11-07T16:05"],
    ["a manual run and an early End", "2026-11-07T13:00"],
  ])("holds up neither Start nor End from %s", async (name, endAt) => {
    const t = setup({ stalled: true });
    const run = (iso: string, phase: string) =>
      name === "the tick" ? t.tick(iso) : t.snapshot(iso, phase);
    for (const [iso, phase] of [
      ["2026-11-07T12:05", "before"],
      [endAt, "after"],
    ] as const) {
      later.length = 0;
      t.invalidate.mockClear();
      const sent = t.messages();
      expect((await run(iso, phase)).status).toBe(200);
      expect(t.invalidate).toHaveBeenCalled();
      expect(t.messages()).toBeGreaterThan(sent);
      // The write is only scheduled: its connection is not open yet.
      expect(later.length).toBeGreaterThan(0);
      expect(t.opened.board).toBe(0);
    }
    const rows = await db.select({ phase: snapshots.phase, s: snapshots.status }).from(snapshots);
    expect(rows).toEqual([
      { phase: "before", s: "complete" },
      { phase: "after", s: "complete" },
    ]);
  });

  it("holds up neither the daily read nor the other work after the response", async () => {
    const t = setup({ stalled: true });
    const res = await t.tick(NIGHT);
    expect(await res.json()).toMatchObject({ action: "daily-read", status: "complete" });
    expect(t.invalidate).toHaveBeenCalledTimes(2);
    expect(await db.select({ source: trackedSets.source }).from(trackedSets)).toEqual([
      { source: "board" },
    ]);
    expect(t.opened.board).toBe(0);

    // Next starts the tasks side by side: the board's first, and the others end while it waits.
    let boardEnded = false;
    const [board, ...others] = later;
    const stalled = board?.().then(() => (boardEnded = true));
    expect(t.opened.board).toBe(1);
    expect(others.length).toBeGreaterThan(0);
    await Promise.all(others.map((task) => task()));
    expect(boardEnded).toBe(false);
    // It ends at BOARD_WRITE_MS, so caches cleared by the others are not held.
    await stalled;
  });

  it("holds up no manual retry that reads the board itself", async () => {
    const t = setup({ stalled: true });
    t.failRead(true);
    await t.tick(NIGHT);
    // No set for the day: the retry reads the board again.
    await db.delete(trackedSets);
    t.failRead(false);
    later.length = 0;
    t.invalidate.mockClear();
    const res = await t.retry("2026-11-10T01:40");
    expect(await res.json()).toMatchObject({ status: "complete" });
    expect(t.invalidate).toHaveBeenCalledOnce();
    expect(await db.select().from(trackedSets)).toHaveLength(1);
    expect(later).toHaveLength(1);
    expect(t.opened.board).toBe(0);
  });
});

describe("a daily read that throws after it received the board (D170)", () => {
  it("still stores the board after its 500, from the tick and from a manual retry", async () => {
    let error: unknown = null;
    const t = setup({ fails: () => error });
    error = new Error("disk full");
    expect((await t.tick(NIGHT)).status).toBe(500);
    await later[0]?.();
    expect(await db.select().from(ranksBoardReads)).toHaveLength(1);

    // The same for a retry that reads the board itself: a read left short, and no set.
    await truncateAll(db);
    error = null;
    t.failRead(true);
    await t.tick(NIGHT);
    await db.delete(trackedSets);
    later.length = 0;
    error = new Error("disk full");
    expect((await t.retry("2026-11-10T01:40")).status).toBe(500);
    await later[0]?.();
    expect(await db.select().from(ranksBoardReads)).toHaveLength(1);
  });
});

describe("a roster write that fails (D143, D170)", () => {
  const outages: [string, () => unknown][] = [
    ["a terminated connection", () => new Error("Connection terminated unexpectedly")],
    ["57P01", () => Object.assign(new Error("x"), { code: "57P01" })],
    ["ECONNRESET", () => Object.assign(new Error("x"), { code: "ECONNRESET" })],
    ["a WebSocket error event", () => new Event("error")],
  ];
  const other = (): [string, () => unknown] => [
    "another error",
    () => Object.assign(new Error("x"), { code: "22P05" }),
  ];

  it.each([
    ...outages.map(([name, error]) => ({ name, error, dropped: 0 })),
    { name: other()[0], error: other()[1], dropped: 1 },
  ])("with $name drops the shared reads $dropped times", async ({ error, dropped }) => {
    let fails: unknown = null;
    const t = setup({ fails: () => fails });
    fails = error();
    // The day's new tracked set drops them once, before the read.
    expect((await t.tick(NIGHT)).status).toBe(500);
    expect(t.invalidate).toHaveBeenCalledTimes(1 + dropped);

    await truncateAll(db);
    fails = null;
    t.failRead(true);
    await t.tick(NIGHT);
    fails = error();
    t.invalidate.mockClear();
    expect((await t.retry("2026-11-10T01:40")).status).toBe(500);
    expect(t.invalidate).toHaveBeenCalledTimes(dropped);
  });
});
