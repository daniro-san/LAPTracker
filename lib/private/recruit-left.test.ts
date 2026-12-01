// The recruit check's recently-left list (issue 1033): a player who left an alliance we read and is not seen in
// one since, newest first, with the alliance and tracker times, might when last listed and the newest KvK's
// kills gained from the D173 rule; seen again drops them; an unknown is never 0; paused reads no kills; the
// label never says "free" or "available"; no private roster field leaves. Invented data, PGlite.
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { reading, row } from "../kills.test-helpers";
import { findBlockedKeys } from "../queries/blocked-keys";
import { eventKills } from "../queries/kills";
import { storeEvent, watched } from "../queries/kills.test-helpers";
import { dailyRosters } from "../schema";
import { recruitEn } from "./dictionary.recruit";
import { recentlyLeftRows } from "./recruit-left";

const TODAY = "2026-11-28";
const ZONE = "UTC";
const [OGS, CROW] = [7, 8];
/** The workspace's own alliance: CROW, so OGS's leavers are not ours unless a test says so. */
const opts = (paused: boolean, ownUnionId = CROW) => ({
  today: TODAY,
  zone: ZONE,
  paused,
  ownUnionId,
});

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

/** One usable daily roster: `[uid, might]` pairs, a null might as the tracker can send it. */
async function daily(day: string, unionId: number, members: [number, number | null][]) {
  await db.insert(dailyRosters).values({
    readDay: day,
    unionId,
    tag: `T${unionId}`,
    name: `Alliance ${unionId}`,
    memberCount: members.length,
    totalPower: 1,
    totalKills: 0,
    isFresh: true,
    sourceUpdatedAt: new Date(`${day}T23:00:00Z`),
    memberUids: members.map(([uid]) => uid),
    memberNames: members.map(([uid]) => `P${uid}`),
    // As SQL: Drizzle would store a null element as 0.
    memberPower:
      sql`${`{${members.map(([, might]) => might ?? "NULL").join(",")}}`}::bigint[]` as unknown as number[],
    memberKills: members.map(() => 0),
    // As /v1 sends it, private fields included: none of them may leave the read.
    rawJson: {
      members: members.map(([uid]) => ({ uid, x: 11, y: 22, online: true, joined_at: 1793000000 })),
    },
  });
}

/** A one-window KvK on `day` (January 2026: before the cycle, so a KvK) with OGS's Start and End. */
const kvk = (
  day: number,
  start: Record<number, number | null>,
  end: Record<number, number | null>,
) =>
  storeEvent(db, {
    day,
    expected: [OGS],
    readings: [reading("start", [row(OGS, 0, start)]), reading("end", [row(OGS, 60, end)])],
  });

describe("recently left an alliance we read (issue 1033)", () => {
  it("lists who left and is not seen since, newest first, with the tracker time, might and D173 kills", async () => {
    await daily("2026-11-20", OGS, [
      [1, 5_000_000],
      [2, 3_000_000],
      [3, 1],
    ]);
    await daily("2026-11-22", OGS, [
      [2, 3_000_000],
      [3, 1],
    ]);
    await daily("2026-11-25", OGS, [[3, 1]]);
    const { eventId } = await kvk(0, { 1: 100, 2: 10 }, { 1: 160, 2: 10 });
    const list = await recentlyLeftRows(db, opts(false));
    expect(list.rows.map((r) => r.uid)).toEqual([2, 1]);
    const truth = await eventKills(db, eventId, "start", "end");
    expect(list.rows[1]).toMatchObject({
      name: "P1",
      left: { unionId: OGS, tag: `T${OGS}` },
      day: "2026-11-22",
      notListedAt: new Date("2026-11-22T23:00:00Z"),
      might: 5_000_000,
      kills: truth?.members.find((m) => m.uid === 1)?.gain,
      why: null,
    });
    expect(list.rows[1]?.kills).toBe(60);
    // 0 is a known figure, never "not known".
    expect(list.rows[0]).toMatchObject({ kills: 0, why: null });
    expect(list.kvk?.id).toBe(eventId);
    expect(list.checkedTo).toEqual(new Date("2026-11-25T23:00:00Z"));
  });

  it("drops a player seen again in an alliance we read: moved, seen later, or back", async () => {
    await daily("2026-11-20", OGS, [
      [1, 1],
      [2, 1],
      [3, 1],
      [4, 1],
    ]);
    await daily("2026-11-20", CROW, [[9, 1]]);
    await daily("2026-11-22", OGS, [[3, 1]]);
    // P1 moves to CROW the same day; P2 shows up in CROW later; P3 stays.
    await daily("2026-11-22", CROW, [
      [9, 1],
      [1, 1],
    ]);
    await daily("2026-11-24", CROW, [
      [9, 1],
      [1, 1],
      [2, 1],
    ]);
    // P4 left OGS on Nov 22 and comes back on Nov 25.
    await daily("2026-11-25", OGS, [
      [3, 1],
      [4, 1],
    ]);
    const list = await recentlyLeftRows(db, opts(false));
    expect(list.rows).toEqual([]);
  });

  it("keeps an unknown as null with its reason, never 0", async () => {
    await daily("2026-11-20", OGS, [
      [1, null],
      [2, 1],
      [3, 1],
    ]);
    await daily("2026-11-22", OGS, [[3, 1]]);
    // P1 is listed at Start only; P2 is in no reading of the KvK.
    await kvk(0, { 1: 10, 3: 1 }, { 3: 1 });
    const list = await recentlyLeftRows(db, opts(false));
    const by = new Map(list.rows.map((r) => [r.uid, r]));
    expect(by.get(1)).toMatchObject({ might: null, kills: null, why: "lists" });
    expect(by.get(2)).toMatchObject({ kills: null, why: "not_seen" });
  });

  it("takes the newest KvK, never an Origin of the Curse", async () => {
    await daily("2026-11-20", OGS, [[1, 1]]);
    await daily("2026-11-22", OGS, [[9, 1]]);
    const older = await kvk(0, { 1: 10 }, { 1: 30 });
    await storeEvent(db, {
      day: 7,
      expected: [OGS],
      readings: [
        reading("start", [row(OGS, 0, { 1: 30 })]),
        reading("end", [row(OGS, 60, { 1: 99 })]),
      ],
      values: { name: "Origin of the Curse 2026-01-08" },
    });
    const list = await recentlyLeftRows(db, opts(false));
    expect(list.kvk?.id).toBe(older.eventId);
    expect(list.rows[0]?.kills).toBe(20);
  });

  it("reads no kills while the gains are paused, and says why", async () => {
    await daily("2026-11-20", OGS, [[1, 1]]);
    await daily("2026-11-22", OGS, [[9, 1]]);
    await kvk(0, { 1: 10 }, { 1: 30 });
    const { db: counted, seen } = watched(db);
    const list = await recentlyLeftRows(counted, opts(true));
    expect(seen.selects).toBe(0);
    expect(list.rows[0]).toMatchObject({ uid: 1, kills: null, why: "paused" });
  });

  it("keeps our own alliance's leavers, marked as ours", async () => {
    await daily("2026-11-20", OGS, [[1, 1]]);
    await daily("2026-11-20", CROW, [[2, 1]]);
    await daily("2026-11-22", OGS, [[9, 1]]);
    await daily("2026-11-22", CROW, [[8, 1]]);
    const list = await recentlyLeftRows(db, opts(false, OGS));
    expect(list.rows.map((r) => [r.uid, r.ours])).toEqual([
      [1, true],
      [2, false],
    ]);
  });

  it("never calls them free or available", () => {
    const words = Object.entries(recruitEn).filter(([key]) => key.startsWith("recruit.left"));
    expect(words.length).toBeGreaterThan(0);
    for (const [, text] of words) expect(text).not.toMatch(/free|available/i);
    expect(recruitEn["recruit.left.lead"]).toContain("not seen in any alliance we read");
  });

  it("carries no private roster field", async () => {
    await daily("2026-11-20", OGS, [
      [1, 1],
      [2, 1],
    ]);
    await daily("2026-11-22", OGS, [[2, 1]]);
    await kvk(0, { 1: 10 }, { 1: 30 });
    const list = await recentlyLeftRows(db, opts(false));
    expect(list.rows).toHaveLength(1);
    expect(findBlockedKeys(list)).toEqual([]);
    const text = JSON.stringify(list);
    for (const secret of ["1793000000", '"x"', '"y"', "online", "joined_at", "photos.test", "raw"])
      expect(text).not.toContain(secret);
  });
});
