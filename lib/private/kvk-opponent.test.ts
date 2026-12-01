// The desk's Opponent line (issue 1030) against a real Postgres (PGlite): the saved opponent's server, its
// board read's top alliances, our own alliance's newest might with its tracker time (none from a board row,
// issue 1034), and earlier battle results against that server; nothing when no opponent is saved; a read of another server is never theirs.
// Tags and numbers are invented.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { dailyRosters } from "../schema";
import { allianceBoard } from "../schema-alliances";
import { kvkOpponents, kvkSuggestions } from "../schema-kvk";
import type { WorkspaceAccess } from "./access";
import { kvkOpponent } from "./kvk-opponent";

const OGS = 67111155;
const OTHER = 67110000;
const ZONE = "Etc/GMT+2";
const KVK_DAY = "2026-11-28";
const WAR = new Date("2026-11-28T14:00:00Z"); // Sat 12:00 ST
const access = (unionId: number) => ({ unionId }) as WorkspaceAccess;

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
});

const opponent = (eventAt: Date, server: number, result: "won" | "lost" | null = null) =>
  db.insert(kvkOpponents).values({ eventAt, server, tags: [], result });

const suggestion = (server: number, status: "read" | "failed", readAt: Date) =>
  db.insert(kvkSuggestions).values({
    eventAt: WAR,
    server,
    status,
    claimedAt: readAt,
    readAt: status === "read" ? readAt : null,
    alliances:
      status === "read"
        ? [
            { tag: "KAT", name: "Kat", power: 9_000_000_000 },
            { tag: "ZED", name: "Zed", power: 12_000_000_000 },
            { tag: "MOO", name: "Moo", power: 3_000_000_000 },
            { tag: "OWL", name: "Owl", power: 7_000_000_000 },
          ]
        : null,
  });

const board = (unionId: number, day: string, power: number, pulledAt: Date) =>
  db.insert(allianceBoard).values({ day, unionId, power, pulledAt });

const roster = (unionId: number, readDay: string, totalPower: number, at: Date) =>
  db.insert(dailyRosters).values({
    readDay,
    unionId,
    memberCount: 1,
    totalPower,
    isFresh: true,
    sourceUpdatedAt: at,
    memberUids: [101],
    memberNames: ["Wren Hollow"],
    memberPower: [totalPower],
    memberKills: [0],
  });

describe("the Opponent line (issue 1030)", () => {
  it("shows the saved server, its top alliances by might, our might with no time from a board row, and earlier battle results", async () => {
    await opponent(WAR, 324);
    await opponent(new Date("2026-11-14T14:00:00Z"), 324, "won");
    await opponent(new Date("2026-11-21T14:00:00Z"), 555, "lost");
    await opponent(new Date("2026-11-07T14:00:00Z"), 324, "lost");
    await opponent(new Date("2026-12-05T14:00:00Z"), 324, "won");
    const readAt = new Date("2026-11-25T10:00:00Z");
    await suggestion(324, "read", readAt);
    await board(OGS, "2026-11-27", 8_000_000_000, new Date("2026-11-27T20:00:00Z"));
    await roster(OGS, "2026-11-26", 7_500_000_000, new Date("2026-11-27T01:30:00Z"));
    expect(await kvkOpponent(db, access(OGS), KVK_DAY, ZONE)).toEqual({
      server: 324,
      board: {
        top: [
          { tag: "ZED", power: 12_000_000_000 },
          { tag: "KAT", power: 9_000_000_000 },
          { tag: "OWL", power: 7_000_000_000 },
        ],
      },
      // The board row is newer than the daily roster, and states no tracker time.
      ours: { power: 8_000_000_000, at: null },
      results: [
        { eventAt: new Date("2026-11-14T14:00:00Z"), result: "won" },
        { eventAt: new Date("2026-11-07T14:00:00Z"), result: "lost" },
      ],
    });
  });

  it("is null when no opponent is saved for that KvK's day", async () => {
    await opponent(new Date("2026-11-21T14:00:00Z"), 324);
    await board(OGS, "2026-11-27", 8_000_000_000, new Date("2026-11-27T20:00:00Z"));
    expect(await kvkOpponent(db, access(OGS), KVK_DAY, ZONE)).toBeNull();
  });

  it("shows no board when only an old server's read or a failed read is stored, and our newer daily read", async () => {
    // The owner changed the server from 324 to 325 after 324's board was read; 325's read failed.
    await opponent(WAR, 325);
    await suggestion(324, "read", new Date("2026-11-22T10:00:00Z"));
    await db.insert(kvkSuggestions).values({
      eventAt: WAR,
      server: 325,
      status: "failed",
      claimedAt: new Date("2026-11-23T10:00:00Z"),
    });
    await board(OGS, "2026-11-20", 8_000_000_000, new Date("2026-11-20T20:00:00Z"));
    const daily = new Date("2026-11-27T01:30:00Z");
    await roster(OGS, "2026-11-26", 8_200_000_000, daily);
    const view = await kvkOpponent(db, access(OGS), KVK_DAY, ZONE);
    expect([view?.server, view?.board, view?.ours]).toEqual([
      325,
      null,
      { power: 8_200_000_000, at: daily },
    ]);
  });

  it("never shows another alliance's might as ours", async () => {
    await opponent(WAR, 324);
    await board(OTHER, "2026-11-27", 20_000_000_000, new Date("2026-11-27T22:00:00Z"));
    await roster(OTHER, "2026-11-27", 19_000_000_000, new Date("2026-11-28T01:30:00Z"));
    await board(OGS, "2026-11-26", 8_000_000_000, new Date("2026-11-26T20:00:00Z"));
    expect((await kvkOpponent(db, access(OGS), KVK_DAY, ZONE))?.ours).toEqual({
      power: 8_000_000_000,
      at: null,
    });
  });
});
