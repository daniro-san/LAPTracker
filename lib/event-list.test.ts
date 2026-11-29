// INVARIANT event.list-written-once (issue 951): an event's first alliance list is its only one, whatever its
// Starts do later and whatever the tracked set is. The real collector, on PGlite and on the in-memory repo.
import { eq } from "drizzle-orm";
import fc from "fast-check";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { runSample, runSnapshot, type Deps } from "./collector";
import { errorRow } from "./collector-rows";
import { EVENT_ID, fakeInternal, fakeV1, minutes, silentLogger } from "./collector.test-helpers";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { ClaimLostError } from "./repo/claim";
import { createMemoryRepo } from "./repo/memory";
import {
  depsOf,
  later,
  listOf,
  newRound,
  read,
  ROUND_IDS,
  setTracked,
  START,
  stored,
  type Round,
} from "./rerun.test-helpers";
import { events } from "./schema";
import { UpstreamError } from "./sources/types";

vi.setConfig({ testTimeout: 60_000 });

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const NEWER = [67_120_001, 67_120_099];
const down = () => new UpstreamError(503);

/** The function is killed at its first row: the run's claim stays `running`. */
async function killedStart(r: Round, options: { force?: boolean } = {}) {
  const kill = { insertAllianceRow: () => Promise.reject(new Error("killed")) };
  const run = runSnapshot(r.event.id, "before", depsOf(db, r, kill), options);
  await expect(run).rejects.toThrow("killed");
}

describe("an event's alliance list", () => {
  it("stays when a saved Start is forced after the tracked set changed", async () => {
    const r = await newRound(db);
    await runSnapshot(r.event.id, "before", depsOf(db, r));
    await setTracked(db, "2026-11-07", NEWER);
    r.clock.now = later(60);

    await runSnapshot(r.event.id, "before", depsOf(db, r), { force: true });

    expect(await listOf(db, r.event.id)).toEqual(ROUND_IDS);
    const rows = (await stored(db, r.event.id, "before"))?.rows ?? [];
    expect(rows.map((x) => x.unionId)).toEqual(ROUND_IDS);
  });

  it.each(["failed", "was killed"] as const)(
    "stays when a Start that %s runs again after a sample and an End used it",
    async (how) => {
      const r = await newRound(db);
      if (how === "failed") {
        r.script.v1 = down;
        await runSnapshot(r.event.id, "before", depsOf(db, r));
      } else await killedStart(r);
      r.script.v1 = (id, now) => read(id, now, 100);
      await runSample(r.event.id, later(15), depsOf(db, r));
      await runSnapshot(r.event.id, "after", depsOf(db, r));
      await setTracked(db, "2026-11-07", NEWER);
      r.clock.now = later(60);
      r.v1.calls.length = 0;

      await runSnapshot(r.event.id, "before", depsOf(db, r));

      expect(await listOf(db, r.event.id)).toEqual(ROUND_IDS);
      expect([...r.v1.calls].sort()).toEqual(ROUND_IDS);
    },
  );

  it("stays when a forced Start deleted the rows that had used it and was then killed", async () => {
    const r = await newRound(db);
    await runSnapshot(r.event.id, "before", depsOf(db, r));
    r.clock.now = later(10);
    await killedStart(r, { force: true });
    await setTracked(db, "2026-11-07", NEWER);
    r.clock.now = later(20);

    await runSnapshot(r.event.id, "before", depsOf(db, r));

    expect(await listOf(db, r.event.id)).toEqual(ROUND_IDS);
  });

  it("is the newer run's when a Start was taken over: the late Start is refused before it gets a list", async () => {
    const r = await newRound(db);
    let release = (_: number[]) => {};
    const slow = new Promise<number[]>((resolve) => (release = resolve));
    const seen: number[][] = [];
    const watch = (over: Partial<Deps["repo"]>) => {
      const deps = depsOf(db, r, over);
      const labels = deps.repo.allianceLabels;
      deps.repo.allianceLabels = (ids) => (seen.push(ids), labels(ids));
      return deps;
    };
    const late = runSnapshot(
      r.event.id,
      "before",
      watch({ trackedAllianceIds: () => slow, insertAllianceRow: async () => {} }),
    );
    await vi.waitFor(async () => expect(await stored(db, r.event.id, "before")).not.toBeNull());
    r.clock.now = later(3);
    await runSnapshot(r.event.id, "before", watch({}));
    release(NEWER);

    await expect(late).rejects.toThrow(ClaimLostError);
    expect(seen).toEqual([ROUND_IDS]);
    expect(await listOf(db, r.event.id)).toEqual(ROUND_IDS);
  });

  it("is read by a Start even when another writer set it while the Start was choosing its own", async () => {
    const r = await newRound(db);
    const tracked = async () => {
      await db.update(events).set({ allianceIds: ROUND_IDS }).where(eq(events.id, r.event.id));
      return NEWER;
    };

    await runSnapshot(r.event.id, "before", depsOf(db, r, { trackedAllianceIds: tracked }));

    expect(await listOf(db, r.event.id)).toEqual(ROUND_IDS);
    expect([...r.v1.calls].sort()).toEqual(ROUND_IDS);
  });

  it("is never set by a sample or an End: with no list they fail and make no read", async () => {
    const r = await newRound(db);

    const sample = await runSample(r.event.id, later(15), depsOf(db, r));
    const end = await runSnapshot(r.event.id, "after", depsOf(db, r));

    expect([sample.status, end.status]).toEqual(["failed", "failed"]);
    expect(r.v1.calls).toEqual([]);
    expect(await listOf(db, r.event.id)).toEqual([]);
  });

  it("can be set by a later window's Start only while the event has none and no alliance row (D160)", async () => {
    const r = await newRound(db);

    const second = await runSnapshot(r.event.id, "before", depsOf(db, r), { window: 2 });

    expect(second.status).toBe("complete");
    expect(await listOf(db, r.event.id)).toEqual(ROUND_IDS);
    await setTracked(db, "2026-11-07", NEWER);
    r.clock.now = later(60);
    await runSnapshot(r.event.id, "before", depsOf(db, r), { window: 3 });
    expect(await listOf(db, r.event.id)).toEqual(ROUND_IDS);

    // An older build could empty a list that was used: its rows may be of another one.
    await db.update(events).set({ allianceIds: [] }).where(eq(events.id, r.event.id));
    r.v1.calls.length = 0;
    const refused = await runSnapshot(r.event.id, "before", depsOf(db, r), { window: 4 });
    expect(refused.status).toBe("failed");
    expect(r.v1.calls).toEqual([]);
    expect(await listOf(db, r.event.id)).toEqual([]);
  });

  it("on the in-memory repo too: a later window's Start sets none once the event has a row", async () => {
    const repo = createMemoryRepo([{ id: EVENT_ID, allianceIds: [] }], ROUND_IDS);
    const id = (await repo.startSnapshot(EVENT_ID, "before", START, null)) ?? 0;
    const claim = { id, startedAt: START };
    await repo.insertAllianceRow(claim, errorRow(ROUND_IDS[0] as number, "v1 http 503"), []);
    expect(await repo.setFirstAllianceIds(EVENT_ID, NEWER, claim, 2)).toEqual([]);
    expect(await repo.setFirstAllianceIds(EVENT_ID, NEWER, claim)).toEqual(NEWER);
  });

  it("is not asked of the board again: a Start's re-run reads it once, as its cross-check, even with an empty tracked set", async () => {
    const r = await newRound(db);
    await runSnapshot(r.event.id, "before", depsOf(db, r));
    await setTracked(db, "2026-11-07", []);
    r.clock.now = later(10);
    let boards = 0;
    const ranks = r.ctx.internal.fetchRanks;
    r.ctx.internal.fetchRanks = (server) => (boards++, ranks(server));

    await runSnapshot(r.event.id, "before", depsOf(db, r), { force: true });

    expect(boards).toBe(1);
  });

  it("is not fixed while it is empty: an End without one uses none, and the next Start sets it", async () => {
    const r = await newRound(db, []);
    r.ctx.internal.fetchRanks = () => Promise.reject(new Error("board down"));
    await runSnapshot(r.event.id, "before", depsOf(db, r));
    const end = await runSnapshot(r.event.id, "after", depsOf(db, r));
    expect(end).toMatchObject({ status: "failed", callsUsed: 0 });
    expect(await listOf(db, r.event.id)).toEqual([]);
    await setTracked(db, "2026-11-07", ROUND_IDS);

    await runSnapshot(r.event.id, "before", depsOf(db, r));

    expect(await listOf(db, r.event.id)).toEqual(ROUND_IDS);
  });

  it("of a Start whose quota check failed is the one its samples and End read", async () => {
    const r = await newRound(db);
    const quota = r.v1.fetchQuota;
    r.v1.fetchQuota = () => Promise.reject(down());
    await runSnapshot(r.event.id, "before", depsOf(db, r));
    r.v1.fetchQuota = quota;
    expect(await listOf(db, r.event.id)).toEqual(ROUND_IDS);

    expect(await runSample(r.event.id, later(15), depsOf(db, r))).toMatchObject({
      status: "complete",
    });
    expect([...r.v1.calls].sort()).toEqual(ROUND_IDS);
  });
});

type Step =
  | { run: "before" | "after" | "sample"; force: boolean; end: "ok" | "down" | "quota" | "killed" }
  | { run: "tracked"; n: number };

const step: fc.Arbitrary<Step> = fc.oneof(
  fc.record({
    run: fc.constantFrom("before" as const, "before" as const, "after" as const, "sample" as const),
    force: fc.boolean(),
    end: fc.constantFrom("ok" as const, "down" as const, "quota" as const, "killed" as const),
  }),
  fc.record({ run: fc.constant("tracked" as const), n: fc.integer({ min: 0, max: 5 }) }),
);

interface World {
  eventId: number;
  repo: () => Deps["repo"];
  track: (ids: number[], nth: number) => Promise<unknown>;
  list: () => Promise<number[]>;
}

/** Runs the steps; after each, the list is unchanged once it was not empty, and every call was for it. */
async function listNeverChanges(world: World, steps: Step[]) {
  let fixed: number[] = [];
  for (const [i, s] of steps.entries()) {
    const now = later(5 * (i + 1));
    if (s.run === "tracked") {
      await world.track(
        Array.from({ length: s.n }, (_, k) => 67_120_001 + i + k),
        i,
      );
      continue;
    }
    const v1 = fakeV1((id) => (s.end === "down" ? down() : read(id, now, 100)));
    if (s.end === "quota") v1.fetchQuota = () => Promise.reject(down());
    const internal = fakeInternal();
    internal.fetchRanks = () => Promise.reject(new Error("board down"));
    const repo = world.repo();
    if (s.end === "killed") repo.insertAllianceRow = () => Promise.reject(new Error("killed"));
    const deps: Deps = {
      v1,
      internal,
      repo,
      logger: silentLogger,
      now: () => now,
      keepBoard: () => {},
      lateAfterMs: minutes(45),
    };
    // A refused run and a killed one both reject; neither may change the list.
    await (
      s.run === "sample"
        ? runSample(world.eventId, now, deps)
        : runSnapshot(world.eventId, s.run, deps, { force: s.force, stale: false })
    ).catch(() => {});
    const list = await world.list();
    if (fixed.length > 0) expect(list).toEqual(fixed);
    fixed = list;
    expect(v1.calls.filter((id) => !list.includes(id))).toEqual([]);
  }
}

describe("for any order of runs, failures, kills and tracked sets, the list never changes once set", () => {
  it("on the in-memory repo", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(step, { maxLength: 12 }), async (steps) => {
        const tracked = [...ROUND_IDS];
        const repo = createMemoryRepo([{ id: EVENT_ID, allianceIds: [] }], tracked);
        await listNeverChanges(
          {
            eventId: EVENT_ID,
            repo: () => ({ ...repo }),
            track: async (ids) => tracked.splice(0, tracked.length, ...ids),
            list: async () => repo.tables.events.get(EVENT_ID)?.allianceIds ?? [],
          },
          steps,
        );
      }),
      { numRuns: 150 },
    );
  });

  it("on PGlite", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 3, maxLength: 8 }), async (steps) => {
        await truncateAll(db);
        const r = await newRound(db);
        await listNeverChanges(
          {
            eventId: r.event.id,
            repo: () => depsOf(db, r).repo,
            track: (ids, nth) =>
              setTracked(
                db,
                new Date(START.getTime() + minutes(1440 * nth)).toISOString().slice(0, 10),
                ids,
              ),
            list: () => listOf(db, r.event.id),
          },
          steps,
        );
      }),
      { numRuns: 20 },
    );
  });
});
