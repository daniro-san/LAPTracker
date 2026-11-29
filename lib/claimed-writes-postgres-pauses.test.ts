// INVARIANT run.claimed-writes-only (issue 951) with two connections: pauses around a write's last check, and two
// takeovers of one running row (second review of #959). Skipped unless CLAIM_TEST_DATABASE_URL names a local Postgres:
// lib/claimed-writes-postgres.test.ts says how to run both files.
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  closed,
  members,
  newClaim,
  newClaimAgo,
  pausedBeforeCommit,
  removeEvents,
  row,
  signal,
  takeoversWaiting,
  tenTimesFaster,
} from "./claimed-writes-postgres.test-helpers";
import { claim, RunRefusedError } from "./collector-claim";
import { openDb } from "./db";
import { createRepo } from "./repo";
import { insertAllianceRow, listAllianceRows } from "./repo/alliance-snapshots";
import type { EventWindow } from "./repo/events";
import { finishSnapshot, startSnapshot } from "./repo/snapshots";
import { later, START } from "./rerun.test-helpers";
import { snapshots } from "./schema";

const url = process.env.CLAIM_TEST_DATABASE_URL ?? "";
const local =
  URL.canParse(url) &&
  ["localhost", "127.0.0.1"].includes(new URL(url).hostname) &&
  new URL(url).search === "";

describe.skipIf(!local)("claimed writes on Postgres: pauses and takeovers", () => {
  vi.setConfig({ testTimeout: 60_000 });
  let a: ReturnType<typeof openDb>;
  let b: ReturnType<typeof openDb>;
  let watch: ReturnType<typeof openDb>;
  const made: number[] = [];
  beforeAll(() => {
    [a, b, watch] = [openDb(url, { max: 2 }), openDb(url, { max: 1 }), openDb(url, { max: 1 })];
  });
  afterAll(async () => {
    await removeEvents(watch.db, made);
    await Promise.all([a, b, watch].map((x) => x.close()));
  });

  it("of two takeovers of one running row that wait for the same write, only one wins", async () => {
    const c = await newClaim(watch.db, made, START);
    const [checked, go] = [signal(), signal()];
    const write = insertAllianceRow(
      pausedBeforeCommit(a.db, checked.fire, go.fired),
      c,
      row(1),
      members,
    );
    await checked.fired;
    const expected = { id: c.id, status: "running" as const, startedAt: START };
    const times = [later(3), later(4)];
    const takeovers = [a.db, b.db].map((db, i) =>
      startSnapshot(db, c.eventId, "after", times[i] as Date, expected),
    );
    await takeoversWaiting(watch.db, c.id).toBe(2);
    go.fire();

    await write;
    const taken = await Promise.all(takeovers);
    expect(taken.filter((id) => id !== null)).toEqual([c.id]);
    const [s] = await watch.db.select().from(snapshots).where(eq(snapshots.id, c.id));
    expect(s).toMatchObject({ status: "running", startedAt: times[taken.indexOf(c.id)] });
    expect(await listAllianceRows(watch.db, c.id)).toHaveLength(1);
  });

  /**
   * A claim made 9 s ago, with the idle limit ten times shorter: 6 s when the write gets the lock, as at 90 s in
   * real time. Its client then pauses twice: for `first` ms before the last check, and before COMMIT for
   * `second` ms, or until the server cuts it off (null). A takeover starts with the second pause.
   */
  async function pausedTwice(first: number, second: number | null) {
    const c = await newClaimAgo(watch.db, made, 9);
    const one = openDb(url, { max: 1 });
    const [atCheck, atCommit, go] = [signal(), signal(), signal()];
    const sent: string[] = [];
    let lockedAt = 0;
    const seen = tenTimesFaster(one.db, async (text) => {
      sent.push(text);
      if (sent.at(-2)?.includes("pg_advisory_xact_lock_shared")) {
        lockedAt = performance.now();
        atCheck.fire();
        await new Promise((resume) => setTimeout(resume, first));
      } else if (/^\s*commit\b/i.test(text)) {
        atCommit.fire();
        await go.fired;
      }
    });
    try {
      const write = insertAllianceRow(one.db, c, row(1), members).then(
        () => "stored",
        () => "refused",
      );
      await atCheck.fired;
      const locks = await watch.db.execute(
        sql`select mode from pg_locks where classid = 951 and objid = ${c.id}::int and granted`,
      );
      await atCommit.fired;
      const pausedAt = performance.now();
      if (second !== null) setTimeout(go.fire, second);
      const taken = await startSnapshot(
        b.db,
        c.eventId,
        "after",
        new Date(c.startedAt.getTime() + 1),
        {
          id: c.id,
          status: "running",
          startedAt: c.startedAt,
        },
      );
      const now = performance.now();
      go.fire();
      const stored = await write;
      return {
        c,
        sent,
        taken,
        stored,
        shortened: seen.shortened,
        locks: locks.rows,
        ms: { held: now - lockedAt, waited: now - pausedAt },
      };
    } finally {
      go.fire();
      await one.close();
    }
  }

  it("two pauses in one write, before its last check and its commit, do not each get the whole limit", async () => {
    const cut = await pausedTwice(4_000, null);
    expect(cut).toMatchObject({ taken: cut.c.id, stored: "refused" });
    expect(await listAllianceRows(watch.db, cut.c.id)).toEqual([]);
    // Held for 4 s, then 2 s (the 20 s minimum, ten times shorter), not 4 s and then the whole 6 s again.
    expect(cut.ms.waited).toBeGreaterThan(1_500);
    expect(cut.ms.held).toBeGreaterThan(5_500);
    expect(cut.ms.held).toBeLessThan(8_500);

    const late = await pausedTwice(1_000, 1_000);
    expect(late).toMatchObject({ taken: late.c.id, stored: "stored" });
    expect(await listAllianceRows(watch.db, late.c.id)).toHaveLength(1);

    for (const { sent, locks, shortened } of [cut, late]) {
      // The pauses were in this write, with its rows written and its lock held, at the last check and the COMMIT.
      const order = [
        "begin",
        'insert into "alliance_',
        'insert into "member_',
        "pg_advisory_xact_lock_shared",
      ];
      const at = order.map((text) => sent.findIndex((s) => s.includes(text)));
      expect(at).toEqual([...at].sort((x, y) => x - y));
      expect(at[0]).toBe(0);
      expect(locks).toEqual([{ mode: "ShareLock" }]);
      expect(sent.slice((at[3] ?? 0) + 1, (at[3] ?? 0) + 3)).toEqual([
        expect.stringMatching(/^select .* from "snapshots" where/),
        expect.stringMatching(/^commit$/),
      ]);
      // Three times each in the first check, with the lock and in the last check.
      expect(shortened).toBe(9);
    }
  });

  it("the lock sets the limit again, so a pause before the last check is not given the time slow work used", async () => {
    const c = await newClaimAgo(watch.db, made, 9);
    const one = openDb(url, { max: 1 });
    const [locked, go] = [signal(), signal()];
    const sent: string[] = [];
    tenTimesFaster(one.db, async (text) => {
      sent.push(text);
      if (text.includes("pg_advisory_xact_lock_shared"))
        await new Promise((resume) => setTimeout(resume, 3_500));
      else if (sent.at(-2)?.includes("pg_advisory_xact_lock_shared")) {
        locked.fire();
        await go.fired;
      }
    });
    try {
      const write = insertAllianceRow(one.db, c, row(1), members).then(
        () => "stored",
        () => "refused",
      );
      await locked.fired;
      const from = performance.now();
      const taken = await startSnapshot(
        b.db,
        c.eventId,
        "after",
        new Date(c.startedAt.getTime() + 1),
        { id: c.id, status: "running", startedAt: c.startedAt },
      );
      const waited = performance.now() - from;
      go.fire();
      expect([taken, await write]).toEqual([c.id, "refused"]);
      expect(await listAllianceRows(watch.db, c.id)).toEqual([]);
      // 2.5 s left (25 s, ten times shorter) when it gets the lock, not the first check's 6 s.
      expect(waited).toBeGreaterThan(1_500);
      expect(waited).toBeLessThan(4_500);
    } finally {
      go.fire();
      await one.close();
    }
  });

  /**
   * A re-run of an End with one saved row, closed `status`, while a write whose client broke still holds the
   * snapshot's shared lock, as when Postgres keeps its side of a broken connection open (D43). The lock is let go
   * `ms` after the re-run starts to wait for it; the 40 s limit is sent ten times shorter (4 s). `windows` gives
   * the event's windows from the time just before the claim (none: one window).
   */
  async function rerunWhileLocked(
    ms: number,
    status: "complete" | "partial",
    options: { force: boolean; stale: boolean | undefined },
    windows: (now: number) => EventWindow[] = () => [],
  ) {
    const c = await newClaim(watch.db, made, START);
    await insertAllianceRow(watch.db, c, row(1), members);
    await finishSnapshot(watch.db, c, { ...closed, status });
    const read = async () => ({
      snapshot: (await watch.db.select().from(snapshots).where(eq(snapshots.id, c.id)))[0],
      rows: await listAllianceRows(watch.db, c.id),
    });
    const before = await read();
    const one = openDb(url, { max: 1 });
    tenTimesFaster(one.db, () => {});
    const [locked, go] = [signal(), signal()];
    const stuck = a.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock_shared(951, ${c.id}::int)`);
      locked.fire();
      await go.fired;
    });
    try {
      await locked.fired;
      const deps = { repo: createRepo(one.db), now: () => new Date(), lateAfterMs: 45 * 60_000 };
      const rerun = claim(deps, c.eventId, "after", {
        ...options,
        window: 1,
        windows: windows(Date.now()),
      }).catch((e: unknown) => e);
      await takeoversWaiting(watch.db, c.id).toBe(1);
      setTimeout(go.fire, ms);
      const result = await rerun;
      await stuck;
      return { c, result, before, after: await read() };
    } finally {
      go.fire();
      await one.close();
    }
  }

  it("a forced or stale=1 re-run that waited longer than its limit is refused and changes nothing", async () => {
    for (const [status, options] of [
      ["complete", { force: true, stale: undefined }],
      ["partial", { force: false, stale: true }],
    ] as const) {
      const late = await rerunWhileLocked(5_000, status, options);
      expect(late.result).toBeInstanceOf(RunRefusedError);
      expect(late.result).toMatchObject({ reason: "waited" });
      expect(late.after).toEqual(late.before);
      expect(late.before.rows).toHaveLength(1);
    }
    // Under the limit, the forced run claims its row and drops the saved rows it reads again.
    const soon = await rerunWhileLocked(500, "complete", { force: true, stale: undefined });
    expect(soon.result).toMatchObject({ id: soon.c.id });
    expect(soon.after).toMatchObject({ snapshot: { status: "running" }, rows: [] });
  });

  // Window 1's End, in an event with two windows (owner 2026-11-29: the limits are checked again after the wait).
  const twoWindows = (endAt: number, window2At: number): EventWindow[] => [
    { n: 1, beforeAt: new Date(endAt - 12 * 3_600_000), afterAt: new Date(endAt) },
    { n: 2, beforeAt: new Date(window2At), afterAt: new Date(window2At + 3_600_000) },
  ];
  const minutes45 = 45 * 60_000;

  it("a forced re-run that gets the lock after its 45-minute limit is refused as late and changes nothing", async () => {
    // The limit is 1.5 s after the claim begins, and the lock is let go after 3 s, inside the 4 s wait limit.
    const late = await rerunWhileLocked(
      3_000,
      "complete",
      { force: true, stale: undefined },
      (now) => twoWindows(now - minutes45 + 1_500, now + 3_600_000),
    );
    expect(late.result).toMatchObject({ reason: "late-retry" });
    expect(late.after).toEqual(late.before);
    expect(late.before.rows).toHaveLength(1);
    // With 10 s left when the lock is let go, it claims and drops the rows it reads again.
    const soon = await rerunWhileLocked(500, "complete", { force: true, stale: undefined }, (now) =>
      twoWindows(now - minutes45 + 10_000, now + 3_600_000),
    );
    expect(soon.result).toMatchObject({ id: soon.c.id });
    expect(soon.after).toMatchObject({ snapshot: { status: "running" }, rows: [] });
    // An event with one window has no such limit: hours late, the same wait still claims.
    const one = await rerunWhileLocked(
      3_000,
      "complete",
      { force: true, stale: undefined },
      (now) => [
        { n: 1, beforeAt: new Date(now - 10 * 3_600_000), afterAt: new Date(now - 5 * 3_600_000) },
      ],
    );
    expect(one.result).toMatchObject({ id: one.c.id });
  });

  it("a stale=1 re-run of window 1's End that gets the lock once window 2's Start is due is refused and changes nothing", async () => {
    const late = await rerunWhileLocked(3_000, "partial", { force: false, stale: true }, (now) =>
      twoWindows(now - 60_000, now + 1_500),
    );
    expect(late.result).toMatchObject({ reason: "window-closed" });
    expect(late.after).toEqual(late.before);
    const soon = await rerunWhileLocked(500, "partial", { force: false, stale: true }, (now) =>
      twoWindows(now - 60_000, now + 10_000),
    );
    expect(soon.result).toMatchObject({ id: soon.c.id });
  });

  it("an ordinary retry and a first run have no limit on the wait", async () => {
    const retry = await rerunWhileLocked(5_000, "partial", { force: false, stale: false });
    expect(retry.result).toMatchObject({ id: retry.c.id });
    expect(retry.after).toMatchObject({ snapshot: { status: "running" } });
    expect(retry.after.rows).toEqual(retry.before.rows);
    // A first run inserts its row and never takes the lock.
    const deps = { repo: createRepo(b.db), now: () => new Date(), lateAfterMs: 45 * 60_000 };
    const options = { force: true, stale: true, window: 1, windows: [] };
    expect(await claim(deps, retry.c.eventId, "before", options)).toMatchObject({
      id: expect.any(Number),
    });
  });
});
