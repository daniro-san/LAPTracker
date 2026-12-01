// Where a KvK week's kills came from (issue 919), on invented stored reads: four parts, each lib/kills.ts's gain
// between two stored readings with its tracker times; a part without a reading at an edge is not known, never 0,
// and then the parts are not added up.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { allianceSnapshots, dailyRosters, events, memberSnapshots, snapshots } from "../schema";
import { weekKills } from "./week-kills";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const CFG = { SERVER_TZ: "Etc/GMT+2" };
const ALLIANCE = 7;
/** Kills and might of uid 11 and uid 12 at each reading. */
type List = Record<number, [kills: number | null, might: number]>;

/** A daily read stored on `day` at 23:30 ST. */
async function daily(day: string, members: List) {
  const uids = Object.keys(members).map(Number);
  await db.insert(dailyRosters).values({
    readDay: day,
    unionId: ALLIANCE,
    tag: "AAA",
    memberCount: uids.length,
    sourceUpdatedAt: new Date(`${day}T23:30:00-02:00`),
    isFresh: true,
    memberUids: uids,
    memberNames: uids.map((u) => `Member ${u}`),
    memberPower: uids.map((u) => members[u]?.[1] ?? 0),
    // A null stays null (D15): Drizzle would store it as 0.
    memberKills: uids.map((u) => members[u]?.[0]) as number[],
  });
}

/** The KvK of Saturday 2026-11-28: Start at 10:00 ST, End at 16:00 ST. */
async function kvk(start: List, end: List, endStatus: "complete" | "running" = "complete") {
  const [event] = await db
    .insert(events)
    .values({
      name: "Saturday Event 2026-11-28",
      eventAtUtc: new Date("2026-11-28T14:00:00Z"),
      allianceIds: [ALLIANCE],
      beforeAt: new Date("2026-11-28T12:00:00Z"),
      afterAt: new Date("2026-11-28T18:00:00Z"),
    })
    .returning({ id: events.id });
  const eventId = (event as { id: number }).id;
  for (const [phase, at, list, status] of [
    ["before", "2026-11-28T12:01:00Z", start, "complete"],
    ["after", "2026-11-28T18:02:00Z", end, endStatus],
  ] as const) {
    const [snap] = await db
      .insert(snapshots)
      .values({ eventId, phase, startedAt: new Date(at), status })
      .returning({ id: snapshots.id });
    const [row] = await db
      .insert(allianceSnapshots)
      .values({
        snapshotId: (snap as { id: number }).id,
        unionId: ALLIANCE,
        tag: "AAA",
        source: "v1",
        sourceUpdatedAt: new Date(at),
        isFresh: true,
      })
      .returning({ id: allianceSnapshots.id });
    await db.insert(memberSnapshots).values(
      Object.entries(list).map(([uid, [kills, power]]) => ({
        allianceSnapshotId: (row as { id: number }).id,
        uid: Number(uid),
        name: `Member ${uid}`,
        kills,
        power,
      })),
    );
  }
  return eventId;
}

/** uid 11 gains 50, 250, 500 and 50; uid 12 gains 10 in each part. */
async function week({ friday = true, endKills = 900 as number | null } = {}) {
  await daily("2026-11-21", { 11: [100, 1_000], 12: [10, 500] });
  if (friday) await daily("2026-11-27", { 11: [150, 1_000], 12: [20, 500] });
  const eventId = await kvk(
    { 11: [400, 1_000], 12: [30, 500] },
    { 11: [endKills, 800], 12: [40, 500] },
  );
  await daily("2026-11-28", { 11: [950, 800], 12: [50, 500] });
  return eventId;
}

const gains = (w: Awaited<ReturnType<typeof weekKills>>) => w?.parts.map((p) => p.gain);

describe("weekKills", () => {
  it("splits an alliance's week into four parts with their tracker times, and adds them up", async () => {
    const eventId = await week();
    const w = await weekKills(db, { unionId: ALLIANCE }, CFG);
    expect(w).toMatchObject({ eventId, day: "2026-11-28", total: 60 + 260 + 510 + 60 });
    expect(gains(w)).toEqual([60, 260, 510, 60]);
    const reset = w?.parts[1];
    expect([reset?.fromAt, reset?.toAt]).toEqual([
      Date.parse("2026-11-28T01:30:00Z"),
      Date.parse("2026-11-28T12:01:00Z"),
    ]);
  });

  it("says a part with no reading at an edge is not known, never 0, and does not add the parts up", async () => {
    await week({ friday: false });
    const w = await weekKills(db, { unionId: ALLIANCE }, CFG);
    expect(gains(w)).toEqual([null, null, 510, 60]);
    expect(w?.parts[0]).toMatchObject({ fromAt: null, toAt: null });
    expect(w?.total).toBeNull();
  });

  it("gives a player their own gain and might change in each part", async () => {
    await week();
    const w = await weekKills(db, { uid: 11 }, CFG);
    expect(gains(w)).toEqual([50, 250, 500, 50]);
    expect(w?.parts.map((p) => p.might)).toEqual([0, 0, -200, 0]);
    expect(w?.total).toBe(850);
  });

  it("leaves a part unknown when D173 can't use a value at its edge", async () => {
    await week({ endKills: null });
    const w = await weekKills(db, { uid: 11 }, CFG);
    expect(gains(w)).toEqual([50, 250, null, null]);
    expect(w?.total).toBeNull();
  });

  it("has no week while the KvK's End is still being read", async () => {
    await daily("2026-11-27", { 11: [150, 1_000] });
    await kvk({ 11: [400, 1_000] }, { 11: [900, 800] }, "running");
    expect(await weekKills(db, { unionId: ALLIANCE }, CFG)).toBeNull();
  });
});
