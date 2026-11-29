// INVARIANT run.claimed-writes-only (issue 951) with two connections, which PGlite cannot have. Skipped unless
// CLAIM_TEST_DATABASE_URL names a local Postgres (never a hosted one). It adds its own events and deletes them.
// With `pnpm db:local:start`, `db:local:migrate` and `db:local:bridge` (CONTRIBUTING.md), set DATABASE_URL and
// CLAIM_TEST_DATABASE_URL to the local database, then run:
//   NODE_OPTIONS="--import ./scripts/db-local-preload.mjs" pnpm vitest run lib/claimed-writes-postgres.test.ts
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  closed,
  members,
  pausedBeforeCommit,
  row,
  signal,
} from "./claimed-writes-postgres.test-helpers";
import { openDb, type Db } from "./db";
import type { RunClaim } from "./repo";
import { insertAllianceRow, listAllianceRows } from "./repo/alliance-snapshots";
import { claimedWrite, ClaimLostError, FROZEN_WRITE_MS } from "./repo/claim";
import { setFirstAllianceIds } from "./repo/events";
import { finishSnapshot, startSnapshot } from "./repo/snapshots";
import { later, START } from "./rerun.test-helpers";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "./schema";

const url = process.env.CLAIM_TEST_DATABASE_URL ?? "";
const local =
  URL.canParse(url) &&
  ["localhost", "127.0.0.1"].includes(new URL(url).hostname) &&
  new URL(url).search === "";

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

  /** A running End of a new event, claimed at `startedAt` (START is weeks ago, so its idle limit is 20 s). `event_at_utc` is unique, so each has its own year. */
  async function claimed(startedAt = START): Promise<RunClaim & { eventId: number }> {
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
      id: (await startSnapshot(watch.db, eventId, "after", startedAt, null)) ?? 0,
      startedAt,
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

  it("a write that waits for a takeover's lock is refused once that takeover commits", async () => {
    const c = await claimed();
    const [took, go] = [signal(), signal()];
    const takeover = b.db.transaction(async (tx) => {
      const id = await startSnapshot(tx as unknown as Db, c.eventId, "after", later(3), {
        id: c.id,
        status: "running",
        startedAt: START,
      });
      took.fire();
      await go.fired;
      return id;
    });
    await took.fired;
    const late = insertAllianceRow(a.db, c, row(1), members).catch((e: unknown) => e);
    await expect
      .poll(
        async () =>
          (
            await watch.db.execute(
              sql`select 1 from pg_locks where locktype = 'advisory' and classid = 951 and objid = ${c.id}::int and not granted`,
            )
          ).rows.length,
        { timeout: 10_000 },
      )
      .toBe(1);
    go.fire();

    expect(await takeover).toBe(c.id);
    expect(await late).toBeInstanceOf(ClaimLostError);
    expect(await listAllianceRows(watch.db, c.id)).toEqual([]);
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

  /** A claim made `seconds` ago, on the database's clock, which the idle limit uses. */
  async function claimedAgo(seconds: number) {
    const [now] = (await watch.db.execute(sql`select clock_timestamp() at`)).rows as {
      at: string;
    }[];
    return claimed(new Date(new Date(now?.at ?? 0).getTime() - seconds * 1000));
  }

  it("a healthy run's write survives a commit that is 22 s late (review of #959)", async () => {
    const c = await claimedAgo(1);
    const [checked, go] = [signal(), signal()];
    const write = insertAllianceRow(
      pausedBeforeCommit(a.db, checked.fire, go.fired),
      c,
      row(1),
      members,
    );
    await checked.fired;
    setTimeout(go.fire, FROZEN_WRITE_MS + 2_000);
    await write;
    expect(await listAllianceRows(watch.db, c.id)).toHaveLength(1);
  });

  it("a stalled commit does not keep the run from closing its own snapshot (review of #959)", async () => {
    const c = await claimedAgo(1);
    const [checked, go] = [signal(), signal()];
    const stalled = insertAllianceRow(
      pausedBeforeCommit(a.db, checked.fire, go.fired),
      c,
      row(1),
      members,
    );
    await checked.fired;
    let done = false;
    const close = finishSnapshot(b.db, c, closed).then(() => (done = true));
    await expect.poll(() => done, { timeout: 3_000 }).toBe(true);
    // As before #959: the row is stored after its run's normal close. A re-run waits for it and sees it.
    let taken = false;
    const again = startSnapshot(b.db, c.eventId, "after", later(3), {
      id: c.id,
      status: "complete",
      startedAt: c.startedAt,
    }).finally(() => (taken = true));
    await waitingOnLock().toBe(1);
    expect(taken).toBe(false);
    go.fire();
    await Promise.all([stalled, close]);
    expect(await again).toBe(c.id);
    expect(await listAllianceRows(b.db, c.id)).toHaveLength(1);
  });

  /** The idle limit, in ms, as a claimed write of a claim made `seconds` ago has it inside and at its commit. */
  async function limitsOf(seconds: number, pauseMs = 0) {
    const c = await claimedAgo(seconds);
    const limit = async (db: Pick<Db, "execute">) =>
      Number(
        (
          (
            await db.execute(
              sql`select setting::int ms from pg_settings where name = 'idle_in_transaction_session_timeout'`,
            )
          ).rows[0] as { ms: number }
        ).ms,
      );
    let atCommit = 0;
    const spy = new Proxy(a.db, {
      get: (target, key) =>
        key === "transaction"
          ? (work: Parameters<Db["transaction"]>[0], config?: object) =>
              target.transaction(async (tx) => {
                const result = await work(tx);
                atCommit = await limit(tx);
                return result;
              }, config)
          : Reflect.get(target, key),
    });
    const inside = await claimedWrite(spy, c, async (tx) => {
      const ms = await limit(tx);
      await tx.execute(sql`select pg_sleep(${pauseMs / 1000})`);
      return ms;
    });
    return { inside, atCommit };
  }

  it("the idle limit is the time left until 150 s after the claim, at least 20 s and at most 150 s", async () => {
    const near = (ms: number) => [ms - 3_000, ms] as const;
    for (const [seconds, [low, high]] of [
      [0, near(150_000)],
      [100, near(50_000)],
      [140, [20_000, 20_000]],
      [600, [20_000, 20_000]],
      // The claiming server's clock is ahead of the database's.
      [-600, [150_000, 150_000]],
    ] as const) {
      const { inside } = await limitsOf(seconds);
      expect(inside, `${seconds} s ago`).toBeGreaterThanOrEqual(low);
      expect(inside, `${seconds} s ago`).toBeLessThanOrEqual(high);
    }
  });

  it("the idle limit is set again before the commit, so a write that took long ends no later", async () => {
    const { inside, atCommit } = await limitsOf(60, 5_000);
    expect(inside - atCommit).toBeGreaterThanOrEqual(4_900);
  });

  it("the idle limit goes back to its starting value after a commit and a rollback, on the same backend", async () => {
    const one = openDb(url, { max: 1 });
    try {
      const read = async (db: Pick<Db, "execute">) =>
        (
          await db.execute(
            sql`select pg_backend_pid() pid, current_setting('idle_in_transaction_session_timeout') idle`,
          )
        ).rows[0] as { pid: number; idle: string };
      // Production's starting value, not local Postgres's 0.
      await one.db.execute(sql`set idle_in_transaction_session_timeout = '5min'`);
      const start = await read(one.db);
      expect(start.idle).toBe("5min");
      const c = await claimedAgo(1);

      expect((await claimedWrite(one.db, c, read)).idle).not.toBe("5min");
      expect(await read(one.db)).toEqual(start);
      await expect(
        claimedWrite(one.db, c, () => Promise.reject(new Error("rolled back"))),
      ).rejects.toThrow("rolled back");
      expect(await read(one.db)).toEqual(start);
      expect(await one.db.transaction((tx) => read(tx))).toEqual(start);
    } finally {
      await one.close();
    }
  });

  it("a claimed write checks its claim as READ COMMITTED even when the session's default is not", async () => {
    const one = openDb(url, { max: 1 });
    try {
      await one.db.execute(sql`set default_transaction_isolation = 'repeatable read'`);
      const c = await claimed();
      const late = claimedWrite(one.db, c, async (tx) => {
        await tx.insert(allianceSnapshots).values({ ...row(1), snapshotId: c.id });
        expect(await takeOver(c)).toBe(c.id);
      });
      await expect(late).rejects.toThrow(ClaimLostError);
      expect(await listAllianceRows(watch.db, c.id)).toEqual([]);
    } finally {
      await one.close();
    }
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
