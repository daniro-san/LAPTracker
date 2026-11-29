// INVARIANT run.claimed-writes-only (issue 951): once another run has taken a snapshot over, the first run
// stores and sends nothing more, however late it is. The real collector on PGlite and on the in-memory repo.
// PGlite has one connection; lib/claimed-writes-postgres.test.ts has the same rule with two.
import { eq } from "drizzle-orm";
import fc from "fast-check";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { runSnapshot, type Deps } from "./collector";
import { enemy, SERVER, seedOpponentRead } from "./collector-opponent.test-helpers";
import { EVENT_ID, fakeV1, makeDeps, minutes, silentLogger, T0 } from "./collector.test-helpers";
import { RUN_DEADLINE_MS } from "./compute";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { createRepo, type Repo, type RunClaim } from "./repo";
import { ClaimLostError } from "./repo/claim";
import { findOrCreateEvent } from "./repo/events";
import { saveOpponent } from "./repo/kvk";
import {
  depsOf,
  later,
  listOf,
  newRound,
  ORIGIN,
  read,
  ROUND_IDS,
  rowOf,
  START,
  stored,
  type Round,
} from "./rerun.test-helpers";
import { executeSnapshot } from "./run";
import { runLogs, snapshots } from "./schema";
import { kvkReads } from "./schema-kvk";

// What runs while a crash's log line is written: after the crash, before the run closes its row.
const atCrash = vi.hoisted(() => ({ run: async () => {} }));
vi.mock("./repo/run-logs", async (original) => {
  const real = await original<typeof import("./repo/run-logs")>();
  return {
    ...real,
    insertRunLog: async (...args: Parameters<typeof real.insertRunLog>) => {
      if (args[1].code === "run.crashed") await atCrash.run();
      return real.insertRunLog(...args);
    },
  };
});
vi.mock("./event-image", () => ({ eventImage: async () => new Uint8Array([1]) }));
vi.setConfig({ testTimeout: 60_000 });

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const RESULT = {
  status: "failed" as const,
  finishedAt: later(9),
  callsUsed: 7,
  quotaRemainingBefore: 1,
  quotaRemainingAfter: 1,
  quotaUnseenCalls: 1,
  boardPulledAt: null,
  error: "late",
  durationMs: 1,
};

/** A claim that another run has replaced by the time its writes run. */
async function lostClaim(repo: Repo, eventId: number): Promise<RunClaim> {
  const id = (await repo.startSnapshot(eventId, "before", START, null)) ?? 0;
  const taken = await repo.startSnapshot(eventId, "before", later(3), {
    id,
    status: "running",
    startedAt: START,
  });
  expect(taken).toBe(id);
  return { id, startedAt: START };
}

/** Every write a Start or End makes under its claim. */
const WRITES: Record<string, (repo: Repo, held: RunClaim, eventId: number) => Promise<unknown>> = {
  "the list": (repo, held, eventId) => repo.setFirstAllianceIds(eventId, [1], held),
  "a forced run's delete": (repo, held) => repo.clearAllianceRows(held),
  "a re-run's delete": (repo, held) => repo.clearFailedAllianceRows(held, true),
  "an alliance row": (repo, held) => repo.insertAllianceRow(held, rowOf(9, 1), []),
  "the run's close": (repo, held) => repo.finishSnapshot(held, RESULT),
};

describe("a run that lost its claim", () => {
  it.each(Object.entries(WRITES))("cannot store %s, on either repo", async (_, write) => {
    const r = await newRound(db);
    const pg = createRepo(db);
    const held = await lostClaim(pg, r.event.id);
    const now = { id: held.id, startedAt: later(3) };
    await pg.insertAllianceRow(now, { ...rowOf(ROUND_IDS[0] as number, 5), isFresh: false }, []);
    const before = [await stored(db, r.event.id, "before"), await listOf(db, r.event.id)];
    await expect(write(pg, held, r.event.id)).rejects.toThrow(ClaimLostError);
    expect([await stored(db, r.event.id, "before"), await listOf(db, r.event.id)]).toEqual(before);

    const { repo: memory } = makeDeps(
      fakeV1(() => new Error("no read")),
      undefined,
      [],
    );
    const lost = await lostClaim(memory, EVENT_ID);
    await memory.insertAllianceRow({ ...lost, startedAt: later(3) }, rowOf(5, 5), []);
    const tables = structuredClone(memory.tables);
    await expect(write(memory, lost, EVENT_ID)).rejects.toThrow(ClaimLostError);
    expect(memory.tables).toEqual(tables);
  });

  it("claims no opponent tag, so it sends no call; the answer of one it already sent is kept", async () => {
    const at = (min: number) => new Date(T0.getTime() + minutes(min));
    const event = await findOrCreateEvent(db, {
      name: "KvK",
      eventAtUtc: at(120),
      beforeAt: T0,
      afterAt: at(240),
    });
    await saveOpponent(db, { eventAt: at(120), server: SERVER, tags: ["AAA", "BBB"] }, T0);
    const repo = createRepo(db);
    const held = await lostClaim(repo, event.id);
    const o = await repo.opponentFor(event.id);
    const sent = (tag: string) => ({
      ...enemy(tag),
      opponentId: o?.id ?? 0,
      snapshotId: held.id,
      phase: "before" as const,
      sid: SERVER,
      memberUids: [1],
      memberPower: [1],
      memberKills: [1],
      cached: false,
      isFresh: true,
      error: "sent",
      readAt: T0,
    });
    await seedOpponentRead(db, sent("AAA"));

    await expect(repo.insertOpponentRead(sent("BBB"), held)).rejects.toThrow(ClaimLostError);
    await repo.updateOpponentRead({ ...sent("AAA"), error: null });

    const rows = await db.select({ tag: kvkReads.tag, error: kvkReads.error }).from(kvkReads);
    expect(rows).toEqual([{ tag: "AAA", error: null }]);
  });
});

/** Holds `name`'s first call until `open`, then lets it through: a database write that hangs. */
function hang<K extends keyof Repo>(repo: Repo, name: K) {
  let open = () => {};
  let reached = () => {};
  const gate = new Promise<void>((resolve) => (open = resolve));
  const waiting = new Promise<void>((resolve) => (reached = resolve));
  const real = repo[name] as (...args: unknown[]) => Promise<unknown>;
  let first = true;
  const held = async (...args: unknown[]) => {
    if (first) {
      first = false;
      reached();
      await gate;
    }
    return real(...args);
  };
  return { over: { [name]: held } as Partial<Repo>, waiting, open };
}

describe("a run whose database write hangs past its takeover", () => {
  it.each(["setFirstAllianceIds", "insertAllianceRow", "finishSnapshot"] as const)(
    "at %s leaves the newer run's rows, times and status as they are",
    async (name) => {
      const r = await newRound(db);
      const stuck = hang(createRepo(db), name);
      const late = runSnapshot(r.event.id, "before", depsOf(db, r, stuck.over)).catch(
        (e: unknown) => e,
      );
      await stuck.waiting;
      r.clock.now = later(3);
      r.script.v1 = (id, now) => read(id, now, 900);
      expect(await runSnapshot(r.event.id, "before", depsOf(db, r), { force: true })).toMatchObject(
        { status: "complete" },
      );
      const saved = [await stored(db, r.event.id, "before"), await listOf(db, r.event.id)];
      r.clock.now = later(4);

      stuck.open();

      expect(await late).toBeInstanceOf(ClaimLostError);
      expect([await stored(db, r.event.id, "before"), await listOf(db, r.event.id)]).toEqual(saved);
      expect((saved[0] as { rows: { kills: number }[] }).rows.map((x) => x.kills)).toEqual(
        ROUND_IDS.map(() => 2700),
      );
    },
  );

  it.each([
    ["clearAllianceRows", { force: true }],
    ["clearFailedAllianceRows", { stale: true }],
  ] as const)("at %s deletes none of the newer run's rows", async (name, options) => {
    const r = await newRound(db);
    r.script.v1 = (id, now) => read(id, now, 100, 45);
    await runSnapshot(r.event.id, "before", depsOf(db, r));
    r.clock.now = later(10);
    const stuck = hang(createRepo(db), name);
    const late = runSnapshot(r.event.id, "before", depsOf(db, r, stuck.over), options).catch(
      (e: unknown) => e,
    );
    await stuck.waiting;
    r.clock.now = later(13);
    await runSnapshot(r.event.id, "before", depsOf(db, r), options);
    const saved = await stored(db, r.event.id, "before");
    expect(saved?.rows).toHaveLength(ROUND_IDS.length);

    stuck.open();

    expect(await late).toBeInstanceOf(ClaimLostError);
    expect(await stored(db, r.event.id, "before")).toEqual(saved);
  });

  it.each([
    ["choosing its list", "setFirstAllianceIds"],
    ["deleting the failed rows, before it starts its clock", "clearFailedAllianceRows"],
  ] as const)(
    "makes no upstream call when it wakes past its deadline while %s",
    async (_, name) => {
      const r = await newRound(db);
      if (name === "clearFailedAllianceRows") {
        r.script.v1 = () => new Error("down");
        await runSnapshot(r.event.id, "before", depsOf(db, r));
        r.clock.now = later(10);
      }
      r.v1.calls.length = 0;
      let quota = 0;
      const real = r.v1.fetchQuota;
      r.v1.fetchQuota = (...args) => (quota++, real(...args));
      const stuck = hang(createRepo(db), name);
      const late = runSnapshot(r.event.id, "before", depsOf(db, r, stuck.over));
      await stuck.waiting;
      r.clock.now = new Date(r.clock.now.getTime() + RUN_DEADLINE_MS);

      stuck.open();

      expect(await late).toMatchObject({ status: "partial", error: "deadline", callsUsed: 0 });
      expect([quota, r.v1.calls]).toEqual([0, []]);
    },
  );
});

describe("executeSnapshot for a run that was taken over", () => {
  /** A run through executeSnapshot whose claim another run takes while its first read is out. */
  async function takenOver(r: Round) {
    let answer = () => {};
    let asked = () => {};
    const out = new Promise<void>((resolve) => (asked = resolve));
    const gate = new Promise<void>((resolve) => (answer = resolve));
    const fetchAlliance = r.v1.fetchAlliance;
    r.v1.fetchAlliance = async (id, ...rest) => {
      asked();
      await gate;
      return fetchAlliance(id, ...rest);
    };
    const run = executeSnapshot(r.ctx, db, {
      event: r.event,
      phase: "before",
      force: false,
      origin: ORIGIN,
    });
    await out;
    const [row] = await db.select().from(snapshots).where(eq(snapshots.eventId, r.event.id));
    const held = { id: row?.id ?? 0, startedAt: later(3) };
    await createRepo(db).startSnapshot(r.event.id, "before", held.startedAt, {
      id: held.id,
      status: "running",
      startedAt: START,
    });
    return { run, answer, held };
  }

  it("answers snapshot_taken_over, sends no message, and leaves the newer run open", async () => {
    const r = await newRound(db);
    const { run, answer } = await takenOver(r);

    answer();

    expect(await run).toMatchObject({ ok: false, status: 409, code: "snapshot_taken_over" });
    expect(await stored(db, r.event.id, "before")).toMatchObject({
      status: "running",
      startedAt: later(3),
      finishedAt: null,
      rows: [],
    });
    expect([r.posts, r.edits]).toEqual([[], []]);
    const codes = (await db.select({ code: runLogs.code }).from(runLogs)).map((l) => l.code);
    expect(codes).toContain("run.claim_lost");
    expect(codes).not.toContain("run.crashed");
  });

  it("that crashes changes and sends nothing when another run takes over before it closes its row", async () => {
    const r = await newRound(db);
    // jsonb refuses a NUL: the write fails, which the collector does not handle.
    r.script.v1 = (id, now) => ({ ...read(id, now, 100), raw: { text: "\0" } });
    atCrash.run = async () => {
      const existing = await createRepo(db).findSnapshot(r.event.id, "before");
      const held = { id: existing?.id ?? 0, startedAt: later(3) };
      await createRepo(db).startSnapshot(r.event.id, "before", held.startedAt, existing);
      await createRepo(db).finishSnapshot(held, { ...RESULT, status: "complete", error: null });
    };

    const outcome = await executeSnapshot(r.ctx, db, {
      event: r.event,
      phase: "before",
      force: false,
      origin: ORIGIN,
    }).finally(() => (atCrash.run = async () => {}));

    expect(outcome).toMatchObject({ ok: false, status: 500, code: "run_failed" });
    expect(await stored(db, r.event.id, "before")).toMatchObject({
      status: "complete",
      startedAt: later(3),
      finishedAt: RESULT.finishedAt,
      error: null,
    });
    expect([r.posts, r.edits]).toEqual([[], []]);
    const codes = (await db.select({ code: runLogs.code }).from(runLogs)).map((l) => l.code);
    expect(codes).toContain("run.crashed");
  });

  it("finishes late, then the newer run crashes: the newer run closes its own row as failed", async () => {
    const r = await newRound(db);
    const repo = createRepo(db);
    const late = {
      id: (await repo.startSnapshot(r.event.id, "before", START, null)) ?? 0,
      startedAt: START,
    };
    r.clock.now = later(3);
    r.script.v1 = (id, now) => ({ ...read(id, now, 100), raw: { text: "\0" } });
    // The late run's close arrives after the newer run has claimed and crashed, before that one closes.
    let refused: unknown = null;
    atCrash.run = async () => {
      refused = await repo
        .finishSnapshot(late, { ...RESULT, status: "complete", error: null })
        .catch((e: unknown) => e);
    };

    const outcome = await executeSnapshot(r.ctx, db, {
      event: r.event,
      phase: "before",
      force: false,
      origin: ORIGIN,
    }).finally(() => (atCrash.run = async () => {}));

    expect(refused).toBeInstanceOf(ClaimLostError);
    expect(outcome).toMatchObject({
      ok: false,
      status: 500,
      code: "run_failed",
      snapshotId: late.id,
    });
    expect(await stored(db, r.event.id, "before")).toMatchObject({
      status: "failed",
      startedAt: later(3),
      finishedAt: later(3),
      rows: [],
    });
    expect(r.posts.length).toBeGreaterThan(0);
  });

  it("that closed its row but lost the answer does not then close it as failed, on either repo", async () => {
    const r = await newRound(db);
    const { repo: memory } = makeDeps(
      fakeV1(() => new Error("no read")),
      undefined,
      [],
    );
    for (const [repo, eventId] of [
      [createRepo(db), r.event.id],
      [memory, EVENT_ID],
    ] as const) {
      const id = (await repo.startSnapshot(eventId, "before", START, null)) ?? 0;
      const held = { id, startedAt: START };
      await repo.finishSnapshot(held, { ...RESULT, status: "complete", error: null });
      await expect(repo.finishSnapshot(held, RESULT)).rejects.toThrow(ClaimLostError);
      expect(await repo.findSnapshot(eventId, "before")).toMatchObject({ status: "complete" });
    }
  });
});

describe("a claim's started_at", () => {
  it("is later than the one it replaces, on a server whose clock is behind", async () => {
    const r = await newRound(db);
    r.script.v1 = () => new Error("down");
    await runSnapshot(r.event.id, "before", depsOf(db, r));
    for (const now of [START, later(-5)]) {
      const was = (await stored(db, r.event.id, "before"))?.startedAt as Date;
      r.clock.now = now;
      await runSnapshot(r.event.id, "before", depsOf(db, r));
      const is = (await stored(db, r.event.id, "before"))?.startedAt as Date;
      expect(is.getTime()).toBeGreaterThan(was.getTime());
    }
  });
});

describe("for any order of runs, takeovers and late writes", () => {
  it("a snapshot's rows are all from the claim that holds it or an earlier one, never a lost one's late write", async () => {
    type Op = { run: number; write: keyof typeof WRITES };
    const op: fc.Arbitrary<Op | "take"> = fc.oneof(
      fc.constant("take" as const),
      fc.record({ run: fc.nat(5), write: fc.constantFrom(...Object.keys(WRITES)) }),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(op, { maxLength: 20 }), async (ops) => {
        const deps: Deps = { ...makeDeps(fakeV1(() => new Error("no read"))).deps };
        deps.logger = silentLogger;
        const repo = deps.repo as ReturnType<typeof makeDeps>["repo"];
        const id = (await repo.startSnapshot(EVENT_ID, "before", START, null)) ?? 0;
        const claims: RunClaim[] = [{ id, startedAt: START }];
        for (const [i, o] of ops.entries()) {
          if (o === "take") {
            const existing = await repo.findSnapshot(EVENT_ID, "before");
            const startedAt = later(3 * (i + 1));
            await repo.startSnapshot(EVENT_ID, "before", startedAt, existing);
            claims.push({ id, startedAt });
            continue;
          }
          const held = claims[o.run % claims.length] as RunClaim;
          const current = held === claims.at(-1);
          const before = structuredClone(repo.tables);
          const result = await WRITES[o.write]?.(repo, held, EVENT_ID).then(
            () => "stored",
            (e: unknown) => e,
          );
          if (current) continue;
          expect(result).toBeInstanceOf(ClaimLostError);
          expect(repo.tables).toEqual(before);
        }
      }),
      { numRuns: 200 },
    );
  });
});
