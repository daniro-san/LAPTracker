// What claimed-writes-postgres.test.ts writes, and how it stops a write just before its commit.
import { inArray, sql } from "drizzle-orm";
import { expect, onTestFinished } from "vitest";

import { RUN_STALE_AFTER_MS } from "./compute";
import type { Db } from "./db";
import type { RunClaim } from "./repo";
import { FORCED_WAIT_MS, FROZEN_WRITE_MS } from "./repo/claim";
import { startSnapshot } from "./repo/snapshots";
import { later, read, START } from "./rerun.test-helpers";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "./schema";

export const row = (kills: number) => ({
  ...read(7, START, kills),
  powerBoard: null,
  killsBoard: null,
  source: "v1" as const,
  isFresh: true,
  error: null,
});
export const members = read(7, START, 1).members;
export const closed = {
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
export const pausedBeforeCommit = (db: Db, reached: () => void, gate: Promise<void>) =>
  new Proxy(db, {
    get: (target, key) =>
      key === "transaction"
        ? (...[work, config]: Parameters<Db["transaction"]>) =>
            target.transaction(async (tx) => {
              const result = await work(tx);
              reached();
              await gate;
              return result;
            }, config)
        : Reflect.get(target, key),
  });

interface Client {
  query(query: string | { text: string }, params?: unknown[], ...rest: unknown[]): Promise<unknown>;
}

/**
 * Watches every statement the driver sends on the connections `db`'s pool opens from now on. `before` can hold
 * one back: it is not sent until `before` returns, as when a client freezes. The idle limit's two times (150 s
 * and 20 s) and a forced re-run's longest wait (40 s) are sent ten times shorter, so a real pause takes
 * seconds. `shortened` counts them.
 */
export function tenTimesFaster(db: Db, before: (text: string) => Promise<void> | void) {
  const seen = { shortened: 0 };
  const shorter = (value: unknown) => {
    if (
      typeof value !== "number" ||
      ![RUN_STALE_AFTER_MS, FROZEN_WRITE_MS, FORCED_WAIT_MS].includes(value)
    )
      return value;
    seen.shortened++;
    return value / 10;
  };
  const { $client } = db as unknown as {
    $client: { on: (event: "connect", listener: (client: Client) => void) => void };
  };
  $client.on("connect", (client) => {
    const send = client.query.bind(client);
    client.query = async (query, params, ...rest) => {
      await before(typeof query === "string" ? query : query.text);
      return send(query, params?.map(shorter), ...rest);
    };
  });
  return seen;
}

/** A gate that also opens when its test ends, so a failed test leaves no transaction open for the next ones. */
export const signal = () => {
  let fire = () => {};
  const fired = new Promise<void>((resolve) => (fire = resolve));
  onTestFinished(() => fire());
  return { fire, fired };
};

/** A running End of a new event, claimed at `startedAt`; its id joins `made`. `event_at_utc` is unique, so each
 * event has its own random time after the newest one, also when another file adds one at the same moment. */
export async function newClaim(
  db: Db,
  made: number[],
  startedAt: Date,
): Promise<RunClaim & { eventId: number }> {
  const [last] = (await db.execute(sql`select coalesce(max(event_at_utc), now()) at from events`))
    .rows as { at: string }[];
  const at = new Date(new Date(last?.at ?? 0).getTime() + Math.ceil(Math.random() * 86_400_000));
  const [event] = await db
    .insert(events)
    .values({ name: "Claim test", eventAtUtc: at, beforeAt: at, afterAt: at, allianceIds: [] })
    .returning({ id: events.id });
  const eventId = event?.id ?? 0;
  made.push(eventId);
  return {
    eventId,
    id: (await startSnapshot(db, eventId, "after", startedAt, null)) ?? 0,
    startedAt,
  };
}

/** `newClaim` made `seconds` ago, on the database's clock, which the idle limit uses. */
export async function newClaimAgo(db: Db, made: number[], seconds: number) {
  const [now] = (await db.execute(sql`select clock_timestamp() at`)).rows as { at: string }[];
  return newClaim(db, made, new Date(new Date(now?.at ?? 0).getTime() - seconds * 1000));
}

/** How many takeovers of this snapshot wait for its lock; checked until the next matcher passes, for up to 10 s.
 * Only its own: the two Postgres files run at the same time in one database. */
export const takeoversWaiting = (db: Db, snapshotId: number) =>
  expect.poll(
    async () =>
      (
        await db.execute(
          sql`select 1 from pg_locks where classid = 951 and objid = ${snapshotId}::int and mode = 'ExclusiveLock' and not granted`,
        )
      ).rows.length,
    { timeout: 10_000 },
  );

/** Deletes the events a test file made, with everything under them. */
export async function removeEvents(db: Db, made: number[]) {
  const own = db
    .select({ id: snapshots.id })
    .from(snapshots)
    .where(inArray(snapshots.eventId, made));
  const rows = db
    .select({ id: allianceSnapshots.id })
    .from(allianceSnapshots)
    .where(inArray(allianceSnapshots.snapshotId, own));
  await db.delete(memberSnapshots).where(inArray(memberSnapshots.allianceSnapshotId, rows));
  await db.delete(allianceSnapshots).where(inArray(allianceSnapshots.snapshotId, own));
  await db.delete(snapshots).where(inArray(snapshots.eventId, made));
  await db.delete(events).where(inArray(events.id, made));
}
