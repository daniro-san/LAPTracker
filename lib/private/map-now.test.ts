// The desk map's Now view (issue 1088, D163 amendment 2026-11-30g): the rule on invented rosters and history
// rows, then the read on a real Postgres (PGlite): own alliance only, newest place by the tracker's time.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import type { RosterRead } from "../repo/workspace-rosters";
import { dailyRosters } from "../schema";
import { playerReads } from "../schema-squads";
import type { WorkspaceAccess } from "./access";
import type { ServerPlaceRow } from "./kvk-mud";
import { mapNowOf, mapNowView } from "./map-now";

const NOW = new Date("2026-11-30T12:00:00Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);
const FROM = ago(14 * 24);

const member = (uid: number, name: string, place: { x: number; y: number } | null) => ({
  uid,
  name,
  power: 1000,
  kills: null,
  lv: null,
  rankCode: null,
  rankLabel: null,
  dailyTech: null,
  dailyHonor: null,
  active: null,
  joinedAt: null,
  lastOnlineAt: null,
  x: place?.x ?? null,
  y: place?.y ?? null,
});
const rosterOf = (at: Date, members: ReturnType<typeof member>[]): RosterRead => ({
  day: "2026-11-29",
  at,
  members,
});
const seen = (uid: number, hoursAgo: number, x: number, y: number): ServerPlaceRow => ({
  uid,
  at: ago(hoursAgo),
  x,
  y,
  sid: 325,
  homeSid: 325,
});

describe("mapNowOf", () => {
  it("picks each member's newest place by the tracker's observed_at, never by the roster's time (D163 28g)", () => {
    // The roster's place has no time of its own: a newer roster never beats an older history row.
    const roster = rosterOf(ago(1), [member(1, "Alder", { x: 100, y: 100 })]);
    const history = [seen(1, 30, 222, 222), seen(1, 2, 111, 111), seen(1, 10, 333, 333)];
    const [alder] = mapNowOf(roster, history, FROM);
    expect(alder?.trail.map((s) => [s.x, s.at])).toEqual([
      [222, ago(30)],
      [333, ago(10)],
      [111, ago(2)],
    ]);
    expect(alder?.undated).toEqual({ x: 100, y: 100 });
  });

  it("never draws a member with no history row, and lists them last with the roster's undated place", () => {
    const roster = rosterOf(ago(1), [
      member(1, "Alder", { x: 100, y: 100 }),
      member(2, "Birch", null),
    ]);
    const members = mapNowOf(roster, [seen(2, 5, 300, 300)], FROM);
    expect(members.map((m) => [m.name, m.trail.length, m.undated])).toEqual([
      ["Birch", 1, null],
      ["Alder", 0, { x: 100, y: 100 }],
    ]);
  });

  it("joins rows at the same place and server into one stop, starts a new one on another server, and keeps to the range", () => {
    const roster = rosterOf(ago(20), [member(1, "Alder", null)]);
    const elsewhere = { ...seen(1, 1, 100, 100), sid: 328 };
    const history = [
      seen(1, 15 * 24, 50, 50),
      seen(1, 6, 100, 100),
      seen(1, 3, 100, 100),
      elsewhere,
    ];
    const [alder] = mapNowOf(roster, history, FROM);
    expect(alder?.trail).toEqual([
      { x: 100, y: 100, at: ago(3), sid: 325, homeSid: 325, reads: 2 },
      { x: 100, y: 100, at: ago(1), sid: 328, homeSid: 325, reads: 1 },
    ]);
  });

  it("leaves out rows of a uid that is not in the newest roster", () => {
    const roster = rosterOf(ago(10), [member(1, "Alder", null)]);
    const members = mapNowOf(roster, [seen(9, 1, 900, 900)], FROM);
    expect(members.map((m) => m.uid)).toEqual([1]);
    expect(JSON.stringify(members)).not.toContain("900");
  });
});

describe("mapNowView", () => {
  let db: Db;
  const OURS = 900_001;
  const OTHER = 900_002;
  const access = { workspaceId: 1, unionId: OURS } as WorkspaceAccess;
  const rosterRow = (unionId: number, uid: number, x: number, y: number) => ({
    readDay: "2026-11-29",
    unionId,
    memberCount: 1,
    sourceUpdatedAt: ago(10),
    isFresh: true,
    memberUids: [uid],
    memberNames: [`Invented ${uid}`],
    memberPower: [1000],
    memberKills: [10],
    rawJson: { members: [{ uid, nick_name: `Invented ${uid}`, x, y }] },
  });
  const read = (unionId: number, uid: number, rowUnion: number, x: number) => ({
    unionId,
    uid,
    readAt: ago(1),
    rawJson: {
      uid,
      history: [{ observed_at: ago(2).getTime() / 1000, x, y: x, sid: 325, union_id: rowUnion }],
    },
  });
  beforeAll(async () => {
    db = await openTestDb();
  });
  beforeEach(async () => {
    await truncateAll(db);
  });

  it("reads only the own alliance's rosters and reads, never another alliance's places or members", async () => {
    await db
      .insert(dailyRosters)
      .values([rosterRow(OURS, 1, 410, 410), rosterRow(OTHER, 7, 777, 777)]);
    await db.insert(playerReads).values([
      read(OURS, 1, OURS, 420),
      // Another alliance's read of our member, and our read of a row from while they were elsewhere.
      read(OTHER, 1, OURS, 888),
      read(OURS, 1, OTHER, 999),
    ]);
    const now = await mapNowView(db, access, NOW, "Etc/GMT+2");
    expect(now.members.map((m) => m.uid)).toEqual([1]);
    expect(now.members[0]?.trail.map((s) => [s.x, s.at])).toEqual([[420, ago(2)]]);
    expect(now.members[0]?.undated).toEqual({ x: 410, y: 410 });
    const text = JSON.stringify(now.members);
    for (const leak of ["777", "888", "999", "Invented 7"]) expect(text).not.toContain(leak);
  });
});
