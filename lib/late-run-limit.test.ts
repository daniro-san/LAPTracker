// The owner's 45-minute limits of 2026-11-28 on an event with several windows (D62 and D160 amendments 2026-11-29,
// issue 951), through the real tick, presses and collector on PGlite. They do not change one-window events.
import { and, asc, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { testContext, TEST_ENV } from "./app-context.test-helpers";
import { chaos, NO_LATE_LIMIT, utc, W2_START } from "./chaos.test-helpers";
import { IDS, minutes } from "./collector.test-helpers";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import type { Phase } from "./repo";
import { duePhases, findOrCreateEvent, getEventInfo } from "./repo/events";
import { startSnapshot } from "./repo/snapshots";
import { newRound, ORIGIN, setTracked } from "./rerun.test-helpers";
import { executeSnapshot } from "./run";
import { eventsAround, isKvkDay } from "./schedule";
import {
  allianceSnapshots,
  events,
  eventWindows,
  memberSnapshots,
  runLogs,
  snapshots,
} from "./schema";
import { UpstreamError } from "./sources/types";
import { runTick } from "./tick";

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

type Chaos = Awaited<ReturnType<typeof chaos>>;
const down = () => Promise.reject(new UpstreamError(503));
const LIMIT = minutes(45); // SNAPSHOT_WINDOW_MIN
const READINGS = [
  { name: "window 1's Start", phase: "before", window: 1, due: "02:00" },
  { name: "window 1's End", phase: "after", window: 1, due: "02:45" },
  { name: "window 2's Start", phase: "before", window: 2, due: "14:15" },
  { name: "window 2's End", phase: "after", window: 2, due: "15:15" },
] as const;
type Reading = (typeof READINGS)[number];
const afterDue = (r: Reading, ms: number) => new Date(utc(r.due).getTime() + ms);
const tooLate = (code: string) => ({ ok: false, status: 409, code });

/** An event whose earlier readings ran on time. */
async function upTo(r: Reading) {
  const c = await chaos(db, "02:00");
  for (const earlier of READINGS.slice(0, READINGS.indexOf(r))) await c.tickAt(earlier.due);
  return c;
}

/** Moves the clock to `at` once the tick has chosen its run, as when it is delayed before its claim. */
function claimAt(c: Chaos, at: Date) {
  let clockReads = 0;
  c.ctx.now = () => {
    if (++clockReads === 2) c.clock.now = at;
    return c.clock.now;
  };
}

/** While a forced takeover's statement runs, PGlite's clock (Date.now) moves on 1 ms at each read, so that statement
 * measures a lock wait above 0 and under 1 s. Returns how many such statements ran, and the undo. */
function slowTakeovers() {
  const client = (db as unknown as { $client: { query: (...a: unknown[]) => Promise<unknown> } })
    .$client;
  const query = client.query;
  const seen = { statements: 0 };
  client.query = async (...args) => {
    if (typeof args[0] !== "string" || !args[0].includes("statement_timestamp"))
      return query.apply(client, args);
    seen.statements++;
    let at = Date.now();
    const clock = vi.spyOn(Date, "now").mockImplementation(() => ++at);
    try {
      return await query.apply(client, args);
    } finally {
      clock.mockRestore();
    }
  };
  return { seen, undo: () => void (client.query = query) };
}

/** Everything a refused run could change or spend: the rows, each kind of upstream call, the messages and the
 * caches. */
async function watch(c: Chaos) {
  const spent = { quota: 0, alliance: 0, tag: 0, board: 0, fallback: 0, cleared: 0 };
  const { v1, internal } = c.ctx;
  const [quota, alliance, tag] = [v1.fetchQuota, v1.fetchAlliance, v1.fetchAllianceByTag];
  const [board, fallback] = [internal.fetchRanks, internal.fetchAlliance];
  v1.fetchQuota = (...a) => (spent.quota++, quota(...a));
  v1.fetchAlliance = (...a) => (spent.alliance++, alliance(...a));
  v1.fetchAllianceByTag = (...a) => (spent.tag++, tag(...a));
  internal.fetchRanks = (...a) => (spent.board++, board(...a));
  c.ctx.eventCache.invalidate = () => void spent.cleared++;
  c.ctx.publicCache.invalidate = () => void spent.cleared++;
  internal.fetchAlliance = (...a) => (spent.fallback++, fallback(...a));
  const state = async () => ({
    events: await db.select().from(events).orderBy(asc(events.id)),
    snapshots: await db.select().from(snapshots).orderBy(asc(snapshots.id)),
    rows: await db.select().from(allianceSnapshots).orderBy(asc(allianceSnapshots.id)),
    members: await db.select().from(memberSnapshots).orderBy(asc(memberSnapshots.id)),
    logs: await db.select().from(runLogs).orderBy(asc(runLogs.id)),
    spent: { ...spent },
    messages: [c.posts.length, c.edits.length],
  });
  return { before: await state(), state };
}

describe("a retry or a forced run in an event with several windows", () => {
  describe.each(READINGS)("of $name", (r) => {
    it.each(["complete", "partial", "failed", "abandoned"] as const)(
      "is refused more than 45 minutes after it is due, when it is %s, and changes and spends nothing",
      async (status) => {
        const c = await upTo(r);
        const good = c.ctx.v1.fetchAlliance;
        if (status === "failed") c.ctx.v1.fetchAlliance = down;
        if (status === "partial")
          c.ctx.v1.fetchAlliance = (id, ...rest) => (id === IDS[0] ? down() : good(id, ...rest));
        await c.tickAt(r.due);
        c.ctx.v1.fetchAlliance = good;
        if (status === "abandoned") await db.update(snapshots).set({ status: "running" });
        const { before, state } = await watch(c);
        for (const ms of [LIMIT + 1, LIMIT + minutes(20)]) {
          c.clock.now = afterDue(r, ms);
          for (const options of [{}, { force: true }, { stale: true }]) {
            // D63 already refuses a Start's stale rows once the event has started.
            const code =
              r.phase === "before" && "stale" in options ? "event_started" : "retry_too_late";
            expect(await c.press(r.phase, { window: r.window, ...options })).toMatchObject(
              tooLate(code),
            );
          }
        }
        expect(await state()).toEqual(before);
      },
    );

    it("is refused after 45 minutes, and allowed at exactly 45, when its first run was killed before it read anything", async () => {
      const c = await upTo(r);
      const killed = await startSnapshot(db, c.event.id, r.phase, utc(r.due), null, r.window);
      expect(killed).toEqual(expect.any(Number));
      const { before, state } = await watch(c);
      c.clock.now = afterDue(r, LIMIT + 1);
      for (const options of [{}, { force: true }])
        expect(await c.press(r.phase, { window: r.window, ...options })).toMatchObject(
          tooLate("retry_too_late"),
        );
      expect(await state()).toEqual(before);
      c.clock.now = afterDue(r, LIMIT);
      expect(await c.press(r.phase, { window: r.window })).toMatchObject({
        ok: true,
        summary: { snapshotId: killed, status: "complete" },
      });
    });

    it.each([{}, { force: true }])("runs at exactly 45 minutes (%o)", async (options) => {
      const c = await upTo(r);
      const good = c.ctx.v1.fetchAlliance;
      c.ctx.v1.fetchAlliance = down;
      await c.tickAt(r.due);
      c.ctx.v1.fetchAlliance = good;
      c.clock.now = afterDue(r, LIMIT);
      expect(await c.press(r.phase, { window: r.window, ...options })).toMatchObject({
        ok: true,
        summary: { status: "complete" },
      });
    });
  });

  it("without `stale` is refused before it would be asked about stale rows", async () => {
    const r = READINGS[1];
    const c = await upTo(r);
    await c.tickAt(r.due);
    await db.update(allianceSnapshots).set({ isFresh: false });
    await db.update(snapshots).set({ status: "partial" });
    const event = await getEventInfo(db, c.event.id);
    if (!event) throw new Error("event gone");
    const press = (ms: number) => {
      c.clock.now = afterDue(r, ms);
      return executeSnapshot(c.ctx, db, { event, phase: "after", force: false, origin: ORIGIN });
    };
    expect(await press(LIMIT)).toMatchObject(tooLate("snapshot_stale"));
    expect(await press(LIMIT + 1)).toMatchObject(tooLate("retry_too_late"));
  });

  it("that begins in time stores an answer that arrives after the 45 minutes", async () => {
    const r = READINGS[1];
    const c = await upTo(r);
    const good = c.ctx.v1.fetchAlliance;
    c.ctx.v1.fetchAlliance = down;
    await c.tickAt(r.due);
    c.ctx.v1.fetchAlliance = async (id, ...rest) => {
      c.clock.now = afterDue(r, LIMIT + 30_000);
      return good(id, ...rest);
    };
    c.clock.now = afterDue(r, LIMIT);
    expect(await c.press(r.phase)).toMatchObject({ ok: true, summary: { status: "complete" } });
  });

  it.each([
    { what: "the stored time", moved: 20, setting: 45 },
    { what: "SNAPSHOT_WINDOW_MIN", moved: 0, setting: 10 },
  ])("counts from $what", async ({ moved, setting }) => {
    const r = READINGS[0];
    const c = await upTo(r);
    await c.tickAt(r.due);
    c.ctx.env = { ...c.ctx.env, SNAPSHOT_WINDOW_MIN: setting };
    await db
      .update(eventWindows)
      .set({ beforeAt: afterDue(r, minutes(moved)) })
      .where(and(eq(eventWindows.eventId, c.event.id), eq(eventWindows.n, r.window)));
    const last = minutes(moved + setting);
    c.clock.now = afterDue(r, last);
    expect(await c.press("before", { force: true })).toMatchObject({ ok: true });
    c.clock.now = afterDue(r, last + 1);
    expect(await c.press("before", { force: true })).toMatchObject(tooLate("retry_too_late"));
  });

  // The takeover's statement judges lateness on this server's clock, never the database's: PGlite's follows the
  // system time, which is past the limit at 03:00 and long before the event in January.
  it.each([utc("03:00"), new Date("2026-01-01T00:00:00Z")])(
    "runs a forced re-run at exactly 45 minutes whatever the real time (%s)",
    async (real) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(real);
      try {
        const r = READINGS[0];
        const c = await upTo(r);
        await c.tickAt(r.due);
        c.clock.now = afterDue(r, LIMIT);
        expect(await c.press(r.phase, { force: true })).toMatchObject({
          ok: true,
          summary: { status: "complete" },
        });
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("runs a forced re-run at exactly 45 minutes after a lock wait under 1 s", async () => {
    const r = READINGS[0];
    const c = await upTo(r);
    await c.tickAt(r.due);
    c.clock.now = afterDue(r, LIMIT);
    const slow = slowTakeovers();
    try {
      expect(await c.press(r.phase, { force: true })).toMatchObject({
        ok: true,
        summary: { status: "complete" },
      });
    } finally {
      slow.undo();
    }
    expect(slow.seen.statements).toBe(1);
  });

  // Without the 45-minute limit, only window 1's End's 12:15 limit applies. A forced re-run at 12:14 ST is allowed
  // although PGlite's clock, the system time, is already past 12:15.
  it("judges window 1's End's 12:15 limit on this server's clock", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(utc("15:00"));
    try {
      const c = await chaos(db, "02:00", NO_LATE_LIMIT);
      for (const r of READINGS.slice(0, 2)) await c.tickAt(r.due);
      c.clock.now = new Date(W2_START.getTime() - minutes(1));
      expect(await c.press("after", { force: true })).toMatchObject({
        ok: true,
        summary: { status: "complete" },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves a tick idle when another caller saved the reading first", async () => {
    const r = READINGS[1];
    const c = await upTo(r);
    c.clock.now = afterDue(r, LIMIT - 1);
    let clockReads = 0;
    let taken: Promise<number | null> | undefined;
    c.ctx.now = () => {
      // runTick's own time, then executeSnapshot's, once the tick has found no row: another caller claims it.
      if (++clockReads === 2) {
        taken = startSnapshot(db, c.event.id, r.phase, utc(r.due), null);
        void taken.catch(() => {});
        c.clock.now = afterDue(r, LIMIT + 1);
      }
      return c.clock.now;
    };
    expect(await runTick(c.ctx, db, ORIGIN)).toEqual({ kind: "idle" });
    expect(await taken).toEqual(expect.any(Number));
  });
});

describe("a first run in an event with several windows", () => {
  describe.each(READINGS)("of $name", (r) => {
    // From 12:15 on, window 1's first End would get its own answer; its limit (01:30) is long before that.
    it("is refused more than 45 minutes after it is due, and changes and spends nothing", async () => {
      const c = await upTo(r);
      const { before, state } = await watch(c);
      for (const ms of [LIMIT + 1, LIMIT + minutes(20)]) {
        c.clock.now = afterDue(r, ms);
        for (const options of [{}, { force: true }])
          expect(await c.press(r.phase, { window: r.window, ...options })).toMatchObject(
            tooLate("run_too_late"),
          );
      }
      expect(await state()).toEqual(before);
    });

    it("is chosen by ticks only before 45 minutes, not at exactly 45 (unchanged)", async () => {
      const c = await upTo(r);
      for (const [ms, chosen] of [
        [LIMIT - 1, true],
        [LIMIT, false],
      ] as const) {
        const due = await duePhases(db, afterDue(r, ms), LIMIT);
        const own = due.filter(
          (d) => d.event.id === c.event.id && d.phase === r.phase && d.window === r.window,
        );
        expect(own).toHaveLength(chosen ? 1 : 0);
      }
    });

    it("runs at exactly 45 minutes when pressed", async () => {
      const c = await upTo(r);
      c.clock.now = afterDue(r, LIMIT);
      expect(await c.press(r.phase, { window: r.window })).toMatchObject({
        ok: true,
        summary: { status: "complete" },
      });
    });

    it("runs from a tick that is on time, or arrives just before 45 minutes and claims at exactly 45", async () => {
      for (const ms of [0, LIMIT - 1]) {
        await truncateAll(db);
        await setTracked(db, "2026-12-04", IDS);
        const c = await upTo(r);
        c.clock.now = afterDue(r, ms);
        if (ms > 0) claimAt(c, afterDue(r, LIMIT));
        expect(await runTick(c.ctx, db, ORIGIN)).toMatchObject({
          kind: "run",
          outcome: { ok: true, summary: { phase: r.phase, status: "complete" } },
        });
      }
    });

    it("is refused, and not idle, from a tick that arrives in time but claims later, and changes and spends nothing", async () => {
      const c = await upTo(r);
      c.clock.now = afterDue(r, LIMIT - 1);
      const { before, state } = await watch(c);
      claimAt(c, afterDue(r, LIMIT + 1));
      expect(await runTick(c.ctx, db, ORIGIN)).toEqual({
        kind: "run",
        outcome: { ...tooLate("run_too_late"), snapshotId: null },
      });
      expect(await state()).toEqual(before);
    });
  });

  it("is never saved as another window's: a press means window 1, whatever the time", async () => {
    const c = await chaos(db, "02:00");
    const { before, state } = await watch(c);
    for (const [phase, time, code] of [
      ["before", "14:20", "run_too_late"],
      ["after", "15:20", "window_over"],
    ] as const) {
      c.clock.now = utc(time);
      expect(await c.press(phase)).toMatchObject(tooLate(code));
    }
    expect(await state()).toEqual(before);
  });
});

/** The four presses days late, on a one-window event: a first run, retries and a forced run. */
async function daysLate(
  t: Pick<ReturnType<typeof testContext>, "ctx" | "clock">,
  id: number,
  phase: Phase,
) {
  const event = await getEventInfo(db, id);
  if (!event) throw new Error("event gone");
  t.clock.now = new Date(event.afterAt.getTime() + minutes(60 * 24 * 3));
  const good = t.ctx.v1.fetchAlliance;
  const run = (options: { force?: boolean; stale?: boolean }) =>
    executeSnapshot(t.ctx, db, { event, phase, force: false, origin: ORIGIN, ...options });
  t.ctx.v1.fetchAlliance = down;
  expect(await run({})).toMatchObject({ ok: true, summary: { status: "failed" } });
  t.ctx.v1.fetchAlliance = good;
  expect(await run({})).toMatchObject({ ok: true });
  expect(await run({ force: true })).toMatchObject({ ok: true });
}

describe("a one-window event keeps every late run", () => {
  it.each(["before", "after"] as const)("a KvK's %s", async (phase) => {
    const t = testContext(db, TEST_ENV);
    t.clock.now = new Date("2026-12-12T13:00:00Z");
    const [kvk] = eventsAround(t.clock.now, TEST_ENV).filter((e) => e.name.endsWith("2026-12-12"));
    if (!kvk) throw new Error("no KvK in the schedule");
    expect([isKvkDay("2026-12-12"), kvk.windows.length]).toEqual([true, 1]);
    const event = await findOrCreateEvent(db, kvk);
    if (phase === "after") {
      const info = await getEventInfo(db, event.id);
      if (!info) throw new Error("event gone");
      await executeSnapshot(t.ctx, db, {
        event: info,
        phase: "before",
        force: false,
        origin: ORIGIN,
      });
    }
    await daysLate(t, event.id, phase);
  });

  it("a manual round's Start", async () => {
    const r = await newRound(db);
    await daysLate(r, r.event.id, "before");
  });
});
