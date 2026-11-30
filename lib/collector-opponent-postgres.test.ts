// INVARIANT kvk.within-time-left (issue 973) on Postgres: a KvK Start whose opponent claim goes silent, at its INSERT
// or its COMMIT, still closes in the time its 100 s has left, and the silent tag is never sent. Skipped unless
// CLAIM_TEST_DATABASE_URL names a local Postgres: lib/claimed-writes-postgres.test.ts says how to run these files.
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";

import { removeEvents, signal } from "./claimed-writes-postgres.test-helpers";
import { RUN_DEADLINE_MS, runSnapshot } from "./collector";
import { NOT_SENT } from "./collector-opponent";
import { fakeInternal, fakeV1, roster, silentLogger } from "./collector.test-helpers";
import { openDb, type Db } from "./db";
import { createRepo } from "./repo";
import { events, snapshots } from "./schema";
import { kvkOpponents, kvkReads } from "./schema-kvk";
import type { OnAttempt } from "./sources/types";

const url = process.env.CLAIM_TEST_DATABASE_URL ?? "";
const local =
  URL.canParse(url) &&
  ["localhost", "127.0.0.1"].includes(new URL(url).hostname) &&
  new URL(url).search === "";

/** Invented: our two alliances, and the opponent's three tags on server 326. */
const OURS = [67_973_001, 67_973_002];
const SERVER = 326;
const TAGS = ["T1", "T2", "T3"];
const enemyId = (tag: string) => 68_973_000 + Number(tag.slice(1));
/** The run's clock jumps this far at its quota check, so the opponent's reads have 7 s of its 100 s left. */
const JUMP_MS = 93_000;

interface Client {
  query(
    query: string | { text: string; values?: unknown[] },
    params?: unknown[],
    ...rest: unknown[]
  ): Promise<unknown>;
}

/** Holds back the claim of `tag` on the connections `db`'s pool opens: its INSERT, or the COMMIT after it, is not
 * sent until `gate`, as when a connection goes silent. */
function silentClaim(db: Db, tag: string, at: "insert" | "commit", gate: Promise<void>) {
  const { $client } = db as unknown as {
    $client: { on: (event: "connect", listener: (client: Client) => void) => void };
  };
  $client.on("connect", (client) => {
    const send = client.query.bind(client);
    let claiming = false;
    client.query = async (query, params, ...rest) => {
      const text = typeof query === "string" ? query : query.text;
      const values = params ?? (typeof query === "string" ? [] : (query.values ?? []));
      if (/^\s*insert into "kvk_reads"/i.test(text) && values.includes(tag)) {
        if (at === "insert") await gate;
        else claiming = true;
      } else if (claiming && /^\s*commit\b/i.test(text)) {
        claiming = false;
        await gate;
      }
      return send(query, params, ...rest);
    };
  });
}

describe.skipIf(!local)("the KvK opponent within the run's time left, on Postgres", () => {
  vi.setConfig({ testTimeout: 60_000 });
  let watch: ReturnType<typeof openDb>;
  const made: number[] = [];
  const opponents: number[] = [];
  beforeAll(() => {
    watch = openDb(url, { max: 1 });
  });
  afterAll(async () => {
    await watch.db.delete(kvkReads).where(inArray(kvkReads.opponentId, opponents));
    await watch.db.delete(kvkOpponents).where(inArray(kvkOpponents.id, opponents));
    await removeEvents(watch.db, made);
    await watch.close();
  });

  /** A new scheduled event with our two alliances, its war a day or more ahead, and its opponent's three tags. */
  async function newEvent() {
    const [last] = (
      await watch.db.execute(sql`select greatest(max(event_at_utc), now()) at from events`)
    ).rows as { at: string }[];
    const at = new Date(
      new Date(last?.at ?? 0).getTime() + 86_400_000 + Math.ceil(Math.random() * 86_400_000),
    );
    const before = new Date(Date.now() - 60_000);
    const [event] = await watch.db
      .insert(events)
      .values({
        name: "Opponent test",
        eventAtUtc: at,
        beforeAt: before,
        afterAt: at,
        allianceIds: OURS,
      })
      .returning({ id: events.id });
    made.push(event?.id ?? 0);
    const [o] = await watch.db
      .insert(kvkOpponents)
      .values({ eventAt: at, server: SERVER, tags: TAGS })
      .returning({ id: kvkOpponents.id });
    opponents.push(o?.id ?? 0);
    return { eventId: event?.id ?? 0, opponentId: o?.id ?? 0 };
  }

  it.each(["insert", "commit"] as const)(
    "closes a Start in the time left when an opponent claim's %s goes silent, and never sends that tag",
    async (at) => {
      const { eventId, opponentId } = await newEvent();
      const go = signal();
      const one = openDb(url);
      onTestFinished(async () => {
        go.fire();
        await one.close();
      });
      silentClaim(one.db, "T2", at, go.fired);
      let jump = 0;
      const now = () => new Date(Date.now() + jump);
      const v1 = fakeV1((id) => roster(id, now()));
      const quota = v1.fetchQuota;
      v1.fetchQuota = (...args) => {
        jump = JUMP_MS;
        return quota(...args);
      };
      const tagCalls: string[] = [];
      v1.fetchAllianceByTag = async (_server: number, tag: string, onAttempt?: OnAttempt) => {
        onAttempt?.(0);
        tagCalls.push(tag);
        return roster(enemyId(tag), now(), { tag, sid: SERVER });
      };
      const deps = {
        v1,
        internal: fakeInternal(),
        repo: createRepo(one.db),
        logger: silentLogger,
        now,
        keepBoard: () => {},
        lateAfterMs: 45 * 60_000,
      };

      const started = performance.now();
      const hung = new Promise<"hung">((resolve) => setTimeout(resolve, 20_000, "hung"));
      const summary = await Promise.race([runSnapshot(eventId, "before", deps), hung]);
      const tookMs = performance.now() - started;

      // Today's code waits for the silent claim, so the run never closes: "hung".
      expect(summary).toMatchObject({ status: "complete", failed: [] });
      expect(tookMs).toBeLessThan(RUN_DEADLINE_MS - JUMP_MS + 3_000);
      const id = summary === "hung" ? 0 : summary.snapshotId;
      const [row] = await watch.db.select().from(snapshots).where(eq(snapshots.id, id));
      expect(row).toMatchObject({ status: "complete" });
      expect(row?.durationMs).toBeLessThanOrEqual(RUN_DEADLINE_MS + 2_000);
      const reads = () =>
        watch.db
          .select({ tag: kvkReads.tag, error: kvkReads.error })
          .from(kvkReads)
          .where(eq(kvkReads.opponentId, opponentId))
          .orderBy(kvkReads.tag);
      // The other two tags were read as normal; the silent claim is not stored yet.
      expect(await reads()).toEqual([
        { tag: "T1", error: null },
        { tag: "T3", error: null },
      ]);

      // The connection answers again after the run closed: the claim is stored, and its call is never sent.
      go.fire();
      await expect
        .poll(async () => (await reads()).find((r) => r.tag === "T2")?.error, { timeout: 10_000 })
        .toBe(NOT_SENT);
      expect(tagCalls.toSorted()).toEqual(["T1", "T3"]);
    },
  );
});
