// INVARIANT run.claimed-writes-only (issue 951) with two connections, which PGlite cannot have. Skipped unless
// CLAIM_TEST_DATABASE_URL names a local Postgres (never a hosted one). It adds its own events and deletes them.
// With `pnpm db:local:start`, `db:local:migrate` and `db:local:bridge` (CONTRIBUTING.md), set DATABASE_URL and
// CLAIM_TEST_DATABASE_URL to the local database, then run:
//   NODE_OPTIONS="--import ./scripts/db-local-preload.mjs" pnpm vitest run lib/claimed-writes-postgres.test.ts
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { openDb, type Db } from "./db";
import type { RunClaim } from "./repo";
import { insertAllianceRow, listAllianceRows } from "./repo/alliance-snapshots";
import { claimedWrite, ClaimLostError, FROZEN_WRITE_MS } from "./repo/claim";
import { setFirstAllianceIds } from "./repo/events";
import { finishSnapshot, startSnapshot } from "./repo/snapshots";
import { later, read, START } from "./rerun.test-helpers";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "./schema";

const url = process.env.CLAIM_TEST_DATABASE_URL ?? "";
const local =
  URL.canParse(url) &&
  ["localhost", "127.0.0.1"].includes(new URL(url).hostname) &&
  new URL(url).search === "";

const row = (kills: number) => ({
  ...read(7, START, kills),
  powerBoard: null,
  killsBoard: null,
  source: "v1" as const,
  isFresh: true,
  error: null,
});
const members = read(7, START, 1).members;
const closed = {
  status: "complete" as const,
  finishedAt: later(1),
  callsUsed: 1,
  quotaRemainingBefore: 1,
  quotaRemainingAfter: 1,
  quotaUnseenCalls: 0,
  boardPulledAt: null,
  error: null,
  durationMs: 1,
};

/** `db` whose transactions wait for `gate` after their last statement, just before the commit. */
const pausedBeforeCommit = (db: Db, reached: () => void, gate: Promise<void>) =>
  new Proxy(db, {
    get: (target, key) =>
      key === "transaction"
        ? (work: Parameters<Db["transaction"]>[0]) =>
            target.transaction(async (tx) => {
              const result = await work(tx);
              reached();
              await gate;
              return result;
            })
        : Reflect.get(target, key),
  });

const signal = () => {
  let fire = () => {};
  const fired = new Promise<void>((resolve) => (fire = resolve));
  return { fire, fired };
};

describe.skipIf(!local)("claimed writes on Postgres, with two connections", () => {
  vi.setConfig({ testTimeout: 4 * FROZEN_WRITE_MS });
  let a: ReturnType<typeof openDb>;
  let b: ReturnType<typeof openDb>;
  let watch: ReturnType<typeof openDb>;
  const made: number[] = [];
  const uncaught: unknown[] = [];
  const onUncaught = (e: unknown) => void uncaught.push(e);

  beforeAll(async () => {
    process.on("uncaughtException", onUncaught);
    [a, b, watch] = [openDb(url, { max: 2 }), openDb(url, { max: 1 }), openDb(url, { max: 1 })];
    const pids = await Promise.all(
      [a, b].map(async ({ db }) => (await db.execute(sql`select pg_backend_pid() pid`)).rows[0]),
    );
    expect(pids[0]).not.toEqual(pids[1]);
  });
  afterAll(async () => {
    process.off("uncaughtException", onUncaught);
    const own = watch.db
      .select({ id: snapshots.id })
      .from(snapshots)
      .where(inArray(snapshots.eventId, made));
    const rows = watch.db
      .select({ id: allianceSnapshots.id })
      .from(allianceSnapshots)
      .where(inArray(allianceSnapshots.snapshotId, own));
    await watch.db.delete(memberSnapshots).where(inArray(memberSnapshots.allianceSnapshotId, rows));
    await watch.db.delete(allianceSnapshots).where(inArray(allianceSnapshots.snapshotId, own));
    await watch.db.delete(snapshots).where(inArray(snapshots.eventId, made));
    await watch.db.delete(events).where(inArray(events.id, made));
    await Promise.all([a, b, watch].map((x) => x.close()));
  });

  /** A running End of a new event, claimed at START. `event_at_utc` is unique, so each has its own year. */
  async function claimed(): Promise<RunClaim & { eventId: number }> {
    const [last] = (
      await watch.db.execute(sql`select coalesce(max(event_at_utc), now()) at from events`)
    ).rows as { at: string }[];
    const at = new Date(new Date(last?.at ?? 0).getTime() + 86_400_000);
    const [event] = await watch.db
      .insert(events)
      .values({ name: "Claim test", eventAtUtc: at, beforeAt: at, afterAt: at, allianceIds: [] })
      .returning({ id: events.id });
    const eventId = event?.id ?? 0;
    made.push(eventId);
    return {
      eventId,
      id: (await startSnapshot(watch.db, eventId, "after", START, null)) ?? 0,
      startedAt: START,
    };
  }
  const takeOver = (c: RunClaim & { eventId: number }) =>
    startSnapshot(b.db, c.eventId, "after", later(3), {
      id: c.id,
      status: "running",
      startedAt: START,
    });
  const waitingOnLock = () =>
    expect.poll(
      async () =>
        (
          await watch.db.execute(
            sql`select 1 from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database() and query like 'update "snapshots"%'`,
          )
        ).rows.length,
      { timeout: 10_000 },
    );

  it("a takeover during a write does not wait, and the write rolls back whole", async () => {
    const c = await claimed();
    const [inside, go] = [signal(), signal()];
    const late = claimedWrite(a.db, c, async (tx) => {
      await tx.insert(allianceSnapshots).values({ ...row(1), snapshotId: c.id });
      inside.fire();
      await go.fired;
    }).catch((e: unknown) => e);
    await inside.fired;

    expect(await takeOver(c)).toBe(c.id);
    go.fire();

    expect(await late).toBeInstanceOf(ClaimLostError);
    expect(await listAllianceRows(watch.db, c.id)).toEqual([]);
  });

  it("a takeover after the last check waits for the commit, and then sees the row", async () => {
    const c = await claimed();
    const [checked, go] = [signal(), signal()];
    const write = insertAllianceRow(
      pausedBeforeCommit(a.db, checked.fire, go.fired),
      c,
      row(1),
      members,
    );
    await checked.fired;
    let taken = false;
    const takeover = takeOver(c).finally(() => (taken = true));
    await waitingOnLock().toBe(1);
    expect(taken).toBe(false);
    go.fire();

    await write;
    expect(await takeover).toBe(c.id);
    expect(await listAllianceRows(b.db, c.id)).toHaveLength(1);
  });

  it("a slow write does not keep the run from closing its own snapshot", async () => {
    const c = await claimed();
    const [inside, go] = [signal(), signal()];
    const slow = claimedWrite(a.db, c, async (tx) => {
      await tx.insert(allianceSnapshots).values({ ...row(1), snapshotId: c.id });
      inside.fire();
      await go.fired;
    });
    await inside.fired;
    let done = false;
    const close = finishSnapshot(b.db, c, closed).then(() => (done = true));
    await expect.poll(() => done, { timeout: 3_000 }).toBe(true);
    go.fire();
    await Promise.all([slow, close]);
  });

  it("a client that freezes before its commit is cut off: the takeover goes on, nothing is stored and the process lives", async () => {
    const c = await claimed();
    const [checked, go] = [signal(), signal()];
    const frozen = insertAllianceRow(
      pausedBeforeCommit(a.db, checked.fire, go.fired),
      c,
      row(1),
      members,
    ).catch((e: unknown) => e);
    await checked.fired;
    const from = performance.now();

    expect(await takeOver(c)).toBe(c.id);

    const waited = performance.now() - from;
    expect(waited).toBeGreaterThan(FROZEN_WRITE_MS - 2_000);
    expect(waited).toBeLessThan(FROZEN_WRITE_MS + 10_000);
    go.fire();
    expect(await frozen).toBeInstanceOf(Error);
    expect(await listAllianceRows(watch.db, c.id)).toEqual([]);
    expect(uncaught).toEqual([]);
    expect((await a.db.execute(sql`select 1 ok`)).rows).toEqual([{ ok: 1 }]);
  });

  it("in 100 races, the new run sees a late row exactly when its write was stored", async () => {
    const outcomes = new Set<boolean>();
    for (let i = 0; i < 100; i++) {
      const c = await claimed();
      const write = insertAllianceRow(a.db, c, row(1), members).then(
        () => true,
        (e: unknown) => {
          expect(e).toBeInstanceOf(ClaimLostError);
          return false;
        },
      );
      // A different head start each time, so the takeover lands at every point of the write.
      for (let n = 0; n < i % 10; n++) await watch.db.execute(sql`select 1`);
      const seen = await takeOver(c).then(() => listAllianceRows(b.db, c.id));
      const stored = await write;
      outcomes.add(stored);
      expect(seen).toHaveLength(stored ? 1 : 0);
      expect(await listAllianceRows(watch.db, c.id)).toEqual(seen);
    }
    // Both orders happened, or the races proved nothing.
    expect(outcomes.size).toBe(2);
  });

  it("in 50 races, either the run closes its snapshot or the takeover gets it, never both", async () => {
    for (let i = 0; i < 50; i++) {
      const c = await claimed();
      const [finished, taken] = await Promise.all([
        finishSnapshot(a.db, c, closed).then(
          () => true,
          (e: unknown) => {
            expect(e).toBeInstanceOf(ClaimLostError);
            return false;
          },
        ),
        takeOver(c).then((id) => id !== null),
      ]);
      expect([finished, taken].filter(Boolean)).toHaveLength(1);
      const [s] = await watch.db.select().from(snapshots).where(eq(snapshots.id, c.id));
      expect(s).toMatchObject(
        taken
          ? { status: "running", startedAt: later(3), finishedAt: null }
          : { status: "complete", startedAt: START },
      );
    }
  });

  it("a run that lost its claim does not set the event's list", async () => {
    const c = await claimed();
    await takeOver(c);
    await expect(setFirstAllianceIds(a.db, c.eventId, [1], c)).rejects.toThrow(ClaimLostError);
    const [event] = await watch.db.select().from(events).where(eq(events.id, c.eventId));
    expect(event?.allianceIds).toEqual([]);
  });
});
