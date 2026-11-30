// Issue 857's one-off language probe against PGlite with a stubbed `fetchPlayer`: one read per slot of
// 14:52, 15:22, 15:52 and 16:22 UTC on Sun 2026-11-29, on the first tick at or after it and never again;
// nothing else that day or from 16:45; it keeps the squads read's reserve; its run-log lines hold the
// language and a nick-changed boolean, never the nick or the uid. Removed with lib/language-probe.ts.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { OWN_ALLIANCE_ID, TRACKED_COUNT } from "../config/alliances";
import { TEST_ENV, testContext } from "./app-context.test-helpers";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { languageProbe, type LanguageProbeDeps } from "./language-probe";
import { saveWorkspace } from "./repo/workspaces";
import { quotaDayRead } from "./schedule";
import { dailyReads, runLogs, workspaces, workspaceUsers } from "./schema";
import type { PlayerSquadsInput } from "./sources/types";
import { squadsReserve } from "./squads";
import { squadsBatch } from "./squads-tick";
import { tickMayBeDue } from "./tick-gate";

const AT = new Date("2026-11-29T14:52:00Z");
const DAY = quotaDayRead(AT, TEST_ENV);
const UID = 424_242_424_242;
const NICK = "Sentinel-Wren-7731";
const ADMIN = "123456789012345678";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  await db.insert(dailyReads).values({
    day: DAY,
    startedAt: new Date(`${DAY}T23:30:00-02:00`),
    status: "complete",
    callsUsed: 21,
    quotaRemainingBefore: 900,
  });
});

const answer = (language: string, nick: string): PlayerSquadsInput => ({
  uid: UID,
  squads: [],
  quota: null,
  facts: {
    ageSeconds: null,
    shielding: null,
    shieldType: null,
    mapUpdatedAt: new Date("2026-11-29T14:45:00Z"),
    lastSeenAt: null,
    language,
    power: null,
    kills: null,
    unionId: null,
    sid: null,
    homeSid: null,
    vip: null,
  },
  history: [],
  raw: { nick, uid: UID },
  roster: null,
});

function deps(env: Partial<LanguageProbeDeps["env"]> = { PROBE_PLAYER_UID: String(UID) }) {
  const reads: number[] = [];
  const d = {
    reads,
    at: AT,
    reply: answer("en", NICK),
    now: () => d.at,
    env: { ...TEST_ENV, ...env },
    v1: {
      fetchPlayer: async (uid: number) => {
        reads.push(uid);
        return d.reply;
      },
    },
  };
  return d;
}

const tick = (d: ReturnType<typeof deps>, at: string) => {
  d.at = new Date(at);
  return languageProbe(d, db, d.at.getTime() + 180_000);
};
const lines = async () =>
  (await db.select().from(runLogs))
    .filter((l) => l.code === "language.probe")
    .toSorted((a, b) => a.id - b.id)
    .map((l) => l.data as Record<string, unknown>);

describe("the language probe of 2026-11-29 (issue 857)", () => {
  it("reads each slot once, on the first tick at or after it, and only that day until 16:45 UTC", async () => {
    const d = deps();
    for (const at of [
      "2026-11-28T14:52:00Z",
      "2026-11-29T14:51:59Z",
      "2026-11-29T14:52:00Z",
      "2026-11-29T14:52:01Z",
      "2026-11-29T15:00:00Z",
      "2026-11-29T15:22:00Z",
      "2026-11-29T15:30:00Z",
      "2026-11-29T15:52:00Z",
      "2026-11-29T16:22:00Z",
      "2026-11-29T16:30:00Z",
      "2026-12-06T15:22:00Z",
    ])
      await tick(d, at);
    expect(d.reads).toEqual([UID, UID, UID, UID]);
    expect((await lines()).map((l) => [l.slot, l.at])).toEqual([
      ["14:52", "2026-11-29T14:52:00.000Z"],
      ["15:22", "2026-11-29T15:22:00.000Z"],
      ["15:52", "2026-11-29T15:52:00.000Z"],
      ["16:22", "2026-11-29T16:22:00.000Z"],
    ]);

    // A first tick at or after 16:45 reads nothing at all.
    await truncateAll(db);
    const late = deps();
    await tick(late, "2026-11-29T16:45:00Z");
    expect(late.reads).toEqual([]);
  });

  it("logs the language and whether the nick changed, never the nick or the uid", async () => {
    const d = deps();
    await tick(d, "2026-11-29T14:52:00Z");
    d.reply = answer("pt", NICK);
    await tick(d, "2026-11-29T15:22:00Z");
    d.reply = answer("pt", "Another-Name");
    await tick(d, "2026-11-29T15:52:00Z");
    d.reply = answer("en", "Another-Name");
    await tick(d, "2026-11-29T16:22:00Z");
    const logged = await lines();
    expect(logged.map((l) => [l.language, l.nick_changed])).toEqual([
      ["en", null],
      ["pt", false],
      ["pt", true],
      ["en", false],
    ]);
    expect(logged[0]).toMatchObject({ map_updated_at: "2026-11-29T14:45:00.000Z" });
    const stored = JSON.stringify(await db.select().from(runLogs));
    for (const secret of [NICK, "Another-Name", String(UID)]) expect(stored).not.toContain(secret);
  });

  it("makes no read when it would cut into the squads read's reserve", async () => {
    const reserve = squadsReserve(AT, TEST_ENV, TRACKED_COUNT);
    await db.update(dailyReads).set({ quotaRemainingBefore: 21 + reserve });
    const d = deps();
    await tick(d, "2026-11-29T14:52:00Z");
    expect(d.reads).toEqual([]);
    expect(await lines()).toEqual([
      expect.objectContaining({ slot: "14:52", reason: "quota_low" }),
    ]);
  });

  it("reads the player NOTIFY_ADMIN_MENTION's account linked (D142) when PROBE_PLAYER_UID is unset", async () => {
    const none = deps({ NOTIFY_ADMIN_MENTION: ADMIN });
    await tick(none, "2026-11-29T14:52:00Z");
    expect(none.reads).toEqual([]);
    expect(await lines()).toEqual([expect.objectContaining({ reason: "no_target" })]);

    await saveWorkspace(db, {
      unionId: OWN_ALLIANCE_ID,
      slug: "ogs",
      discordGuildId: "1",
      leaderRoleIds: ["2"],
    });
    const [ws] = await db.select({ id: workspaces.id }).from(workspaces);
    await db.insert(workspaceUsers).values({
      workspaceId: ws?.id ?? 0,
      discordUserId: ADMIN,
      playerUid: UID,
      playerLink: "approved",
    });
    const linked = deps({ NOTIFY_ADMIN_MENTION: ADMIN });
    await tick(linked, "2026-11-29T15:22:00Z");
    expect(linked.reads).toEqual([UID]);
  });

  it("opens the tick's gate at 16:37 UTC, and the tick's batch reads every slot not yet read", async () => {
    const { ctx, clock } = testContext(db, { ...TEST_ENV, PROBE_PLAYER_UID: String(UID) });
    clock.now = new Date("2026-11-29T16:37:00Z");
    const stub = deps();
    ctx.v1 = { ...ctx.v1, fetchPlayer: stub.v1.fetchPlayer };
    expect(await tickMayBeDue(ctx, db)).toBe(true);
    await squadsBatch(ctx, undefined, "https://laptracker.test");
    expect(stub.reads).toEqual([UID, UID, UID, UID]);
  });
});
