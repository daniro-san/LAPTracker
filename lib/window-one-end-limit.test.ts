// The owner's limit of 2026-11-28 on window 1's End of a scheduled event with several windows (D62 and D63
// amendments, issue 951), through the real tick, presses and collector on PGlite. The stricter 45-minute limits
// (lib/late-run-limit.test.ts) are out of the way here (NO_LATE_LIMIT), except where a test says so. The owner
// approved when runs may start. Ending a run's reads at that moment is the orchestrator's rule (D62).
import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { chaos, NO_LATE_LIMIT, W2_START } from "./chaos.test-helpers";
import { runSnapshot } from "./collector";
import { EVENT_ID, fakeV1, IDS, makeDeps, minutes, roster, T0 } from "./collector.test-helpers";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { depsOf, newRound, ROUND_IDS, setTracked } from "./rerun.test-helpers";
import { allianceSnapshots, snapshots } from "./schema";
import { UpstreamError } from "./sources/types";

vi.mock("./event-image", () => ({ eventImage: async () => new Uint8Array([1]) }));
vi.setConfig({ testTimeout: 60_000 });

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  await setTracked(db, "2026-12-04", IDS);
});

describe("retries and forced runs of window 1's End (the owner's limit, 2026-11-28)", () => {
  const ALL = [{}, { force: true }, { stale: true }];
  const down = () => Promise.reject(new UpstreamError(503));

  /** An Origin of the Curse whose window 1 has its Start, and an End in the given state. */
  async function ended(
    state: "complete" | "partial" | "failed" | "abandoned",
    lateMin = NO_LATE_LIMIT,
  ) {
    const c = await chaos(db, "02:00", lateMin);
    await c.tickAt("02:00");
    const good = c.ctx.v1.fetchAlliance;
    if (state === "failed") c.ctx.v1.fetchAlliance = down;
    if (state === "partial")
      c.ctx.v1.fetchAlliance = (id, ...rest) => (id === IDS[0] ? down() : good(id, ...rest));
    await c.tickAt("02:45");
    c.ctx.v1.fetchAlliance = good;
    const end = and(eq(snapshots.eventId, c.event.id), eq(snapshots.phase, "after"));
    if (state === "abandoned") await db.update(snapshots).set({ status: "running" }).where(end);
    return { c, end };
  }
  const saved = async (end: ReturnType<typeof and>) => {
    const [run] = await db.select().from(snapshots).where(end);
    const rows = await db
      .select()
      .from(allianceSnapshots)
      .where(eq(allianceSnapshots.snapshotId, run?.id ?? 0));
    return { run, rows };
  };

  it.each(["complete", "partial", "failed", "abandoned"] as const)(
    "are refused from when window 2's Before is due, with its End %s: nothing changes and nothing is sent",
    async (state) => {
      // With both limits: this one answers from then on.
      const { c, end } = await ended(state, 45);
      const before = await saved(end);
      const spent = [c.v1.calls.length, c.posts.length, c.edits.length];
      for (const at of [W2_START, new Date(W2_START.getTime() + minutes(600))]) {
        c.clock.now = at;
        for (const options of ALL)
          expect(await c.press("after", options)).toMatchObject({
            ok: false,
            status: 409,
            code: "window_closed",
          });
      }
      expect(await saved(end)).toEqual(before);
      expect([c.v1.calls.length, c.posts.length, c.edits.length]).toEqual(spent);
    },
  );

  it.each(["partial", "failed", "abandoned"] as const)(
    "still run until then with its End %s",
    async (state) => {
      const { c } = await ended(state);
      c.clock.now = new Date(W2_START.getTime() - minutes(5));
      expect(await c.press("after")).toMatchObject({ ok: true, summary: { status: "complete" } });
    },
  );

  it("say that a run is in progress while one is, not that the window is closed", async () => {
    const { c, end } = await ended("complete");
    c.clock.now = W2_START;
    await db
      .update(snapshots)
      .set({ status: "running", startedAt: new Date(W2_START.getTime() - minutes(1)) })
      .where(end);
    expect(await c.press("after")).toMatchObject({ code: "snapshot_running" });
  });

  it("do not change window 1's Start, which only the 45-minute limits cover", async () => {
    const c = await chaos(db, "02:00", NO_LATE_LIMIT);
    const good = c.ctx.v1.fetchAlliance;
    c.ctx.v1.fetchAlliance = down;
    await c.tickAt("02:00");
    c.ctx.v1.fetchAlliance = good;
    c.clock.now = new Date(W2_START.getTime() + minutes(5));
    expect(await c.press("before")).toMatchObject({ ok: true, summary: { status: "complete" } });
    expect(await c.press("before", { force: true })).toMatchObject({ ok: true });
  });

  it("do not change a one-window round: its End is forced days later (D28)", async () => {
    const r = await newRound(db, ROUND_IDS);
    await runSnapshot(r.event.id, "before", depsOf(db, r));
    await runSnapshot(r.event.id, "after", depsOf(db, r));
    r.clock.now = new Date(r.clock.now.getTime() + minutes(60 * 24 * 3));
    expect(await runSnapshot(r.event.id, "after", depsOf(db, r), { force: true })).toMatchObject({
      status: "complete",
    });
  });

  it("decide nothing for a third window: window 2's End still runs after window 3's Before is due", async () => {
    const r = await newRound(db, ROUND_IDS);
    // A forced run checks its limits again on the database's clock (D43 amendment 2026-11-29b), so this test's
    // times are the real ones.
    r.clock.now = new Date();
    const at = (min: number) => new Date(r.clock.now.getTime() + minutes(min));
    const eventWindows = async () => [
      { n: 1, beforeAt: at(-44), afterAt: at(-42) },
      { n: 2, beforeAt: at(-40), afterAt: at(-30) },
      { n: 3, beforeAt: at(-10), afterAt: at(30) },
    ];
    const deps = depsOf(db, r, { eventWindows });
    await runSnapshot(r.event.id, "before", deps);
    expect(await runSnapshot(r.event.id, "after", deps, { window: 2 })).toMatchObject({
      status: "complete",
    });
    const forced = await runSnapshot(r.event.id, "after", deps, { window: 2, force: true });
    expect(forced.status).toBe("complete");
  });
});

describe("a run of window 1's End that is still reading when window 2's Before is due", () => {
  const LAST_MS = new Date(W2_START.getTime() - 1);

  /** A first End pressed a minute before; `answer` is called for each read, with how many came before it. */
  async function crossing(
    answer: (c: Awaited<ReturnType<typeof chaos>>, nth: number) => "v1" | "fallback" | "error",
  ) {
    const c = await chaos(db, "02:00", NO_LATE_LIMIT);
    await c.tickAt("02:00");
    c.clock.now = new Date(W2_START.getTime() - minutes(1));
    const good = c.ctx.v1.fetchAlliance;
    let nth = 0;
    c.v1.calls.length = 0;
    const fresh = (id: number) => roster(id, new Date(c.clock.now.getTime() - minutes(1)));
    c.ctx.v1.fetchAlliance = async (id, hook, ...rest) => {
      const n = nth++;
      const read = await good(id, hook, ...rest);
      const how = answer(c, n);
      if (how !== "v1") throw new UpstreamError(503);
      return { ...read, sourceUpdatedAt: fresh(id).sourceUpdatedAt };
    };
    let fallbacks = 0;
    c.ctx.internal.fetchAlliance = async (id) => {
      fallbacks++;
      c.clock.now = W2_START;
      return fresh(id);
    };
    const outcome = await c.press("after");
    const [end] = await db
      .select({ id: snapshots.id, error: snapshots.error })
      .from(snapshots)
      .where(and(eq(snapshots.eventId, c.event.id), eq(snapshots.phase, "after")));
    const rows = await db
      .select({ unionId: allianceSnapshots.unionId, error: allianceSnapshots.error })
      .from(allianceSnapshots)
      .where(eq(allianceSnapshots.snapshotId, end?.id ?? 0));
    return { c, outcome, end, rows, reads: () => nth, fallbacks };
  }

  it("keeps what arrived before that moment, stores nothing that arrived at it, and starts no more reads", async () => {
    const { outcome, rows, reads, end } = await crossing((c, n) => {
      c.clock.now = n < 8 ? LAST_MS : W2_START;
      return "v1";
    });
    expect(outcome).toMatchObject({
      ok: true,
      summary: { status: "partial", error: "window 2 was due" },
    });
    expect(end?.error).toBe("window 2 was due");
    expect(rows).toHaveLength(8);
    expect(rows.every((r) => r.error === null)).toBe(true);
    // The four workers' reads under way at that moment are the last.
    expect(reads()).toBeLessThanOrEqual(8 + 4);
    expect(outcome).toMatchObject({
      summary: {
        failed: expect.arrayContaining([
          expect.objectContaining({ error: "not fetched: window 2 was due" }),
        ]),
      },
    });
  });

  it("does not store an answer that arrives at that moment when no other read is under way", async () => {
    const [only] = ROUND_IDS as [number, ...number[]];
    for (const [ms, stored] of [
      [-1, 1],
      [0, 0],
    ] as const) {
      await truncateAll(db);
      const r = await newRound(db, [only]);
      await runSnapshot(r.event.id, "before", depsOf(db, r));
      const now = r.clock.now.getTime();
      const limit = new Date(now + minutes(1));
      const deps = depsOf(db, r, {
        eventWindows: async () => [
          { n: 1, beforeAt: new Date(now - minutes(60)), afterAt: new Date(now) },
          { n: 2, beforeAt: limit, afterAt: new Date(now + minutes(60)) },
        ],
      });
      const good = r.v1.fetchAlliance;
      r.v1.fetchAlliance = async (...args) => {
        const answer = await good(...args);
        r.clock.now = new Date(limit.getTime() + ms);
        return answer;
      };
      const { snapshotId } = await runSnapshot(r.event.id, "after", deps);
      expect(await deps.repo.listAllianceRows(snapshotId)).toHaveLength(stored);
    }
  });

  it("stores no fallback answer and no error that arrived at that moment, and then sends no fallback", async () => {
    const { rows } = await crossing((c) => {
      c.clock.now = LAST_MS;
      return "fallback";
    });
    expect(rows).toEqual([]);
    await truncateAll(db);
    await setTracked(db, "2026-12-04", IDS);
    const late = await crossing((c) => {
      c.clock.now = W2_START;
      return "error";
    });
    expect(late.rows).toEqual([]);
    expect(late.fallbacks).toBe(0);
  });

  it("sends no call at all, its quota check included, when that moment comes after its claim", async () => {
    const r = await newRound(db, ROUND_IDS);
    await runSnapshot(r.event.id, "before", depsOf(db, r));
    const at = (min: number) => new Date(r.clock.now.getTime() + minutes(min));
    const [limit, start] = [at(1), at(-30)];
    const deps = depsOf(db, r, {
      eventWindows: async () => [
        { n: 1, beforeAt: start, afterAt: start },
        { n: 2, beforeAt: limit, afterAt: at(60) },
      ],
    });
    const labels = deps.repo.allianceLabels;
    deps.repo.allianceLabels = async (ids) => {
      r.clock.now = limit;
      return labels(ids);
    };
    let quota = 0;
    const real = r.v1.fetchQuota;
    r.v1.fetchQuota = async (hook, ...rest) => {
      const answer = await real(hook, ...rest);
      quota++;
      return answer;
    };
    r.v1.calls.length = 0;

    expect(await runSnapshot(r.event.id, "after", deps)).toMatchObject({
      status: "partial",
      callsUsed: 0,
      error: "window 2 was due",
    });
    expect([quota, r.v1.calls]).toEqual([0, []]);
  });

  it("is cut at that moment when a read hangs, not at the run's own 100 s", async () => {
    vi.useFakeTimers({ now: new Date(W2_START.getTime() - 5_000) });
    try {
      const at = (min: number) => new Date(W2_START.getTime() + minutes(min));
      const { deps, repo } = makeDeps(
        fakeV1(() => new Error("not called")),
        undefined,
        IDS,
      );
      deps.now = () => vi.getMockedSystemTime() ?? T0;
      deps.lateAfterMs = minutes(NO_LATE_LIMIT);
      deps.v1.fetchAlliance = () => new Promise(() => {});
      repo.eventWindows = async () => [
        { n: 1, beforeAt: at(-735), afterAt: at(-690) },
        { n: 2, beforeAt: W2_START, afterAt: at(60) },
      ];
      const run = runSnapshot(EVENT_ID, "after", deps);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(await run).toMatchObject({ status: "partial", error: "window 2 was due" });
      expect(vi.getMockedSystemTime()).toEqual(W2_START);
    } finally {
      vi.useRealTimers();
    }
  });
});
