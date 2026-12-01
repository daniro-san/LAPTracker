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
const roster = (at: Date | null, members: ReturnType<typeof member>[]): RosterRead => ({
  day: "2026-11-29",
  at: at as Date,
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
  it("picks each member's newest place by the tracker's time, whichever source it comes from", () => {
    const rosters = [
      roster(ago(10), [
        member(1, "Alder", { x: 100, y: 100 }),
        member(2, "Birch", { x: 200, y: 200 }),
      ]),
    ];
    // Alder's history row is newer than the roster; Birch's is older, so the roster's place wins.
    const history = [seen(1, 2, 111, 111), seen(2, 30, 222, 222)];
    const [alder, birch] = mapNowOf(rosters, history, FROM);
    expect(alder?.trail.at(-1)).toMatchObject({ x: 111, y: 111, at: ago(2), sid: 325 });
    expect(birch?.trail.at(-1)).toMatchObject({ x: 200, y: 200, at: ago(10) });
    expect(birch?.trail.map((s) => [s.x, s.y])).toEqual([
      [222, 222],
      [200, 200],
    ]);
  });

  it("gives no place from a roster with no tracker time, and keeps a member with no place, last", () => {
    const rosters = [
      roster(null, [member(1, "Alder", { x: 100, y: 100 }), member(2, "Birch", null)]),
    ];
    const members = mapNowOf(rosters, [seen(2, 5, 300, 300)], FROM);
    expect(members.map((m) => [m.name, m.trail.length])).toEqual([
      ["Birch", 1],
      ["Alder", 0],
    ]);
  });

  it("joins reads at the same place into one stop (the same place as the last read), never older than the range", () => {
    const rosters = [roster(ago(20), [member(1, "Alder", { x: 100, y: 100 })])];
    const history = [seen(1, 15 * 24, 50, 50), seen(1, 6, 100, 100), seen(1, 3, 100, 100)];
    const [alder] = mapNowOf(rosters, history, FROM);
    expect(alder?.trail).toEqual([{ x: 100, y: 100, at: ago(3), sid: 325, reads: 3 }]);
  });

  it("leaves out rows of a uid that is not in the newest roster", () => {
    const rosters = [roster(ago(10), [member(1, "Alder", null)])];
    const members = mapNowOf(rosters, [seen(9, 1, 900, 900)], FROM);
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
    expect(now.members[0]?.trail.map((s) => [s.x, s.at])).toEqual([
      [410, ago(10)],
      [420, ago(2)],
    ]);
    const text = JSON.stringify(now.members);
    for (const leak of ["777", "888", "999", "Invented 7"]) expect(text).not.toContain(leak);
  });
});
