// A map plan started from members' current places (issue 1092): the rule on invented places, then the create
// on a real Postgres (PGlite): own alliance only, a copy taken at that moment, on one server (issue 1099: the
// next KvK's set server on a KvK plan, else the one most members' newest places name, else the officer's
// choice). Invented names and places.
import { randomUUID } from "node:crypto";

import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { TEST_ENV } from "../app-context.test-helpers";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { nextKvk } from "../schedule";
import { events } from "../schema";
import { playerReads } from "../schema-squads";
import { PRIVATE_MARKERS, seedRoster, seedWorkspace } from "../workspace-data.test-helpers";
import { requireWorkspace } from "./access";
import type { NowMember, NowStop } from "./map-now";
import { createMapPlan, mapPlanView } from "./map-plan";
import { pickServer, startFromPlaces } from "./map-plan-start";
import { createSession } from "./session";

const NOW = new Date("2026-11-30T12:00:00Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);
const stop = (x: number, y: number, hoursAgo: number, sid = 325): NowStop => ({
  x,
  y,
  at: ago(hoursAgo),
  sid,
  homeSid: 325,
  reads: 1,
});
const member = (uid: number, trail: NowStop[]): NowMember => ({
  uid,
  name: `Invented ${uid}`,
  undated: { x: 700, y: 700 },
  trail,
  might: null,
  lastSeen: null,
});

const HOME = { server: 325, by: "most" } as const;

describe("startFromPlaces (issue 1092)", () => {
  it("keeps a spot for each member at their newest place, and records the places' range of times", () => {
    const members = [
      member(1, [stop(100, 100, 30), stop(120, 120, 5)]),
      member(2, [stop(200, 200, 2)]),
    ];
    const { spots, start } = startFromPlaces([1, 2], members, HOME);
    expect(spots).toEqual([
      { x: 200, y: 200, uid: 2, n: 1 },
      { x: 120, y: 120, uid: 1, n: 2 },
    ]);
    expect(start).toEqual({
      oldest: ago(5).toISOString(),
      newest: ago(2).toISOString(),
      left: [],
      server: 325,
      by: "most",
    });
  });

  it("lists a member with no place or on another server, never using the roster's undated place", () => {
    const members = [member(1, []), member(2, [stop(300, 300, 1, 999)])];
    const { spots, start } = startFromPlaces([1, 2, 3], members, HOME);
    expect(spots).toEqual([]);
    expect(start.left).toEqual([
      { uid: 1, why: "none" },
      { uid: 2, why: "away" },
      { uid: 3, why: "none" },
    ]);
    expect([start.oldest, start.newest]).toEqual([null, null]);
  });

  it("never forces a place the game refuses: the newer of two on the same tiles wins, the castle is listed", () => {
    const members = [
      member(1, [stop(400, 400, 20)]),
      member(2, [stop(401, 401, 3)]),
      member(3, [stop(500, 500, 1)]),
    ];
    const { spots, start } = startFromPlaces([1, 2, 3], members, HOME);
    expect(spots).toEqual([{ x: 401, y: 401, uid: 2, n: 1 }]);
    expect(start.left).toEqual([
      { uid: 1, why: "spot" },
      { uid: 3, why: "castle" },
    ]);
  });
});

describe("the one server a plan copies (issue 1099)", () => {
  it("on a home week copies the home server, where most newest places are, and lists the one away", () => {
    const members = [
      member(1, [stop(100, 100, 2)]),
      member(2, [stop(200, 200, 3)]),
      member(3, [stop(300, 300, 1, 324)]),
    ];
    const pick = pickServer([1, 2, 3], members, null);
    expect(pick).toEqual({ server: 325, by: "most" });
    const { spots, start } = startFromPlaces([1, 2, 3], members, HOME);
    expect(spots.map((s) => s.uid)).toEqual([1, 2]);
    expect(start.left).toEqual([{ uid: 3, why: "away" }]);
  });

  it("on an away week copies the server most newest places name, even with older rows at home", () => {
    const members = [
      member(1, [stop(100, 100, 30), stop(110, 110, 2, 324)]),
      member(2, [stop(200, 200, 3, 324)]),
      member(3, [stop(300, 300, 1)]),
    ];
    const pick = pickServer([1, 2, 3], members, null);
    expect(pick).toEqual({ server: 324, by: "most" });
    if ("choose" in pick) throw new Error("no server");
    const { spots, start } = startFromPlaces([1, 2, 3], members, pick);
    expect(spots.map((s) => s.uid)).toEqual([1, 2]);
    expect(start).toMatchObject({ left: [{ uid: 3, why: "away" }], server: 324, by: "most" });
  });

  it("on a tie or with no server named offers the choice, never a guess, and takes only an offered one", () => {
    const tied = [member(1, [stop(100, 100, 2)]), member(2, [stop(200, 200, 3, 324)])];
    const options = [
      { server: 324, members: 1 },
      { server: 325, members: 1 },
    ];
    expect(pickServer([1, 2], tied, null)).toEqual({ choose: options });
    expect(pickServer([1, 2], tied, null, 999)).toEqual({ choose: options });
    expect(pickServer([1, 2], tied, null, "none")).toEqual({ choose: options });
    expect(pickServer([1, 2], tied, null, 324)).toEqual({ server: 324, by: "chosen" });
    // A member off the roster never counts; with no place naming a server, "none" is the one choice.
    expect(pickServer([1], [member(1, []), member(9, [stop(1, 1, 1)])], null)).toEqual({
      choose: [],
    });
    expect(pickServer([1], [member(1, [])], null, "none")).toEqual({ server: null, by: "chosen" });
  });
});

describe("createMapPlan from current places (issue 1092)", () => {
  let db: Db;
  const OURS = 67109944;
  const OTHER = 67100001;
  beforeAll(async () => {
    db = await openTestDb();
  });
  beforeEach(async () => {
    await truncateAll(db);
  });
  /** Our member 101's player read, holding one history row that names `rowUnion`. */
  const read = (unionId: number, rowUnion: number, x: number, hoursAgo: number) => ({
    unionId,
    uid: 101,
    readAt: ago(hoursAgo - 0.5),
    rawJson: {
      uid: 101,
      history: [
        { observed_at: ago(hoursAgo).getTime() / 1000, x, y: x, sid: 325, union_id: rowUnion },
      ],
    },
  });

  it("copies only the own alliance's places, says when, and later reads never change the plan", async () => {
    const ws = await seedWorkspace(db, "nse", OURS);
    await seedRoster(db, OURS);
    const { token } = await createSession(db, ws.workspaceId, ws.officer, NOW, null, "officer");
    const access = await requireWorkspace(db, "nse", { get: () => ({ value: token }) }, NOW);
    if (!access.ok) throw new Error("no access");
    await db.insert(playerReads).values([
      read(OURS, OURS, 420, 3),
      // Another alliance's read of our member, and our read of a row from while they were elsewhere.
      read(OTHER, OURS, 888, 1),
      read(OURS, OTHER, 999, 1),
    ]);
    const input = { action: "create", requestId: randomUUID(), kind: "kvk", name: "Now" } as const;
    const made = await createMapPlan(db, access, { ...input, from: "places" }, NOW, TEST_ENV);
    if (!("id" in made)) throw new Error("no plan");
    const { id } = made;
    await db.insert(playerReads).values(read(OURS, OURS, 430, 0.75));
    const view = await mapPlanView(db, access, id, "2026-11-30");
    expect(view?.spots).toEqual([{ x: 420, y: 420, uid: 101, n: 1 }]);
    expect(view?.start).toEqual({
      oldest: ago(3),
      newest: ago(3),
      left: [],
      server: 325,
      by: "most",
    });
    const sent = JSON.stringify(view);
    for (const leak of ["888", "999", "430", ...PRIVATE_MARKERS]) expect(sent).not.toContain(leak);
  });
  it("a KvK plan copies the server set for the next KvK over the majority; a day plan keeps the majority", async () => {
    const ws = await seedWorkspace(db, "nse", OURS);
    await seedRoster(db, OURS);
    const { token } = await createSession(db, ws.workspaceId, ws.officer, NOW, null, "officer");
    const access = await requireWorkspace(db, "nse", { get: () => ({ value: token }) }, NOW);
    if (!access.ok) throw new Error("no access");
    await db.insert(playerReads).values(read(OURS, OURS, 420, 3));
    const kvk = nextKvk(NOW, TEST_ENV);
    await db.insert(events).values({
      name: kvk.name,
      eventAtUtc: kvk.eventAtUtc,
      allianceIds: [],
      beforeAt: kvk.beforeAt,
      afterAt: kvk.afterAt,
      side: "attack",
      foughtOnServer: 324,
    });
    const startOf = async (kind: "kvk" | "day") => {
      const input = { action: "create", requestId: randomUUID(), kind, name: kind } as const;
      const made = await createMapPlan(db, access, { ...input, from: "places" }, NOW, TEST_ENV);
      if (!("id" in made)) throw new Error("no plan");
      return (await mapPlanView(db, access, made.id, "2026-11-30"))?.start;
    };
    expect(await startOf("kvk")).toMatchObject({
      server: 324,
      by: "set",
      left: [{ uid: 101, why: "away" }],
    });
    expect(await startOf("day")).toMatchObject({ server: 325, by: "most", left: [] });
  });
});
