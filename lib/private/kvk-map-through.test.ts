// The officers' KvK map through the event (owner, 2026-11-28): a reading's places come from that reading's
// own row, aligned by uid, for the own alliance only and never from a daily read; a missing place is "not
// read"; kills since Start and since the previous reading. Against a real Postgres (PGlite) where it reads.
// Invented names and places only.
import { eq, inArray } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import {
  allianceSnapshots,
  dailyRosters,
  events,
  memberSnapshots,
  snapshots,
  workspaces,
} from "../schema";
import type { WorkspaceAccess } from "./access";
import { kvkMapThrough, kvkMapView } from "./kvk-map";

const AT = new Date("2026-11-21T14:00:00Z");
const END_AT = new Date("2026-11-21T16:00:00Z");
const slot = (time: string) => `2026-11-21T${time}:00.000Z`;

describe("kvkMapThrough", () => {
  const m = (uid: number, kills: number | null, power: number, x: number | null = 1) => ({
    uid,
    name: `Invented ${uid}`,
    x,
    y: x,
    kills,
    power,
  });
  const ev = {
    at: AT,
    endAt: END_AT,
    live: null,
    readings: [
      { kind: "start" as const, at: AT, members: [m(1, 100, 1_000), m(2, 50, 500)] },
      {
        kind: "sample" as const,
        at: new Date(slot("14:15")),
        members: [m(1, 120, 1_100), m(2, 60, 500, null)],
      },
      { kind: "sample" as const, at: new Date(slot("14:30")), members: null },
      { kind: "end" as const, at: END_AT, members: [m(1, 150, 900), m(2, 80, 520)] },
    ],
  };

  it("counts kills since Start and since the member's previous reading, over a missing one", () => {
    const end = kvkMapThrough(ev, null, null);
    expect(end.dots.map((d) => [d.uid, d.gain])).toEqual([
      [1, 50],
      [2, 30],
    ]);
    // 14:30 read nobody, so the End's change is since 14:15.
    expect([...(end.through?.sincePrev ?? [])]).toEqual([
      [1, 30],
      [2, 20],
    ]);
    expect(end.through?.steps.get(1)?.map((s) => [s.gain, s.might])).toEqual([
      [null, null],
      [20, 100],
      [null, null],
      [30, -200],
    ]);
  });

  it("shows no marker for a member with no place, and opens on the End for an unknown reading", () => {
    const sample = kvkMapThrough(ev, slot("14:15"), null);
    expect(sample.dots.map((d) => [d.uid, d.gain])).toEqual([[1, 20]]);
    expect(sample.through?.notRead).toEqual([{ uid: 2, name: "Invented 2" }]);
    expect(kvkMapThrough(ev, slot("09:00"), null).through?.chosen).toBe(3);
  });

  it("shows the other alliances' daily centres at the newest reading only", () => {
    const more = { clusters: [{ tag: "RIV", members: 3, x: 1, y: 1 }], clustersAt: AT };
    expect(kvkMapThrough(ev, null, null, [], more).clusters).toHaveLength(1);
    expect(kvkMapThrough(ev, slot("14:15"), null, [], more)).toMatchObject({
      clusters: [],
      clustersAt: null,
    });
  });

  it("keeps the shield scan from before the KvK to the End: no other reading has one", () => {
    const at = new Date(slot("10:00"));
    const scan = [{ uid: 1, shielding: 1, shieldType: 0, mapAt: at, readAt: at }];
    expect(kvkMapThrough(ev, null, null, scan).dots[0]?.shield).toBe("on");
    const sample = kvkMapThrough(ev, slot("14:15"), null, scan);
    expect([sample.dots[0]?.shield, sample.shieldAt]).toEqual(["unknown", null]);
  });
});

describe("kvkMapView at a reading", () => {
  const OURS = 900_001;
  const THEIRS = 900_002;
  let db: Db;
  let workspaceId = 0;
  let eventId = 0;
  beforeAll(async () => {
    db = await openTestDb();
  });
  beforeEach(async () => {
    await truncateAll(db);
    const [ws] = await db
      .insert(workspaces)
      .values({ unionId: OURS, slug: "alpha", discordGuildId: "1", leaderRoleIds: ["2"] })
      .returning({ id: workspaces.id });
    workspaceId = ws?.id ?? 0;
    const [event] = await db
      .insert(events)
      .values({
        name: "Saturday Event",
        eventAtUtc: AT,
        allianceIds: [OURS, THEIRS],
        beforeAt: AT,
        afterAt: END_AT,
      })
      .returning({ id: events.id });
    eventId = event?.id ?? 0;
    for (const [phase, startedAt] of [
      ["before", AT],
      ["after", END_AT],
    ] as const) {
      const [snap] = await db
        .insert(snapshots)
        .values({ eventId, phase, startedAt, status: "complete" })
        .returning({ id: snapshots.id });
      const [row] = await db
        .insert(allianceSnapshots)
        .values({
          snapshotId: snap?.id ?? 0,
          unionId: OURS,
          source: "v1",
          isFresh: true,
          rawJson: { members: [1, 2].map((uid) => ({ uid, x: 400 + uid, y: 600 + uid })) },
        })
        .returning({ id: allianceSnapshots.id });
      await db.insert(memberSnapshots).values(
        [1, 2].map((uid) => ({
          allianceSnapshotId: row?.id ?? 0,
          uid,
          name: `Invented ${uid}`,
          kills: phase === "before" ? 100 : 200,
        })),
      );
    }
  });

  /** A sample with one row for `unionId`, its members in the order given; `row` varies it. */
  async function sample(
    time: string,
    unionId: number,
    uids: number[],
    row: Partial<typeof allianceSnapshots.$inferInsert> = {},
  ) {
    const at = new Date(slot(time));
    const [snap] = await db
      .insert(snapshots)
      .values({ eventId, phase: "sample", slotAt: at, startedAt: at, status: "complete" })
      .onConflictDoNothing()
      .returning({ id: snapshots.id });
    await db.insert(allianceSnapshots).values({
      snapshotId: snap?.id ?? 0,
      unionId,
      source: "v1",
      isFresh: true,
      memberUids: uids,
      memberNames: uids.map((uid) => `Invented ${uid}`),
      memberPower: uids.map(() => 1),
      memberKills: uids.map((uid) => 100 + uid * 10),
      memberX: uids.map((uid) => 500 + uid),
      memberY: uids.map((uid) => 700 + uid),
      ...row,
    });
    return snap?.id ?? 0;
  }

  const view = (reading: string | null, now = "2026-11-22T00:00:00Z") =>
    kvkMapView(
      db,
      { workspaceId, unionId: OURS } as WorkspaceAccess,
      new Date(now),
      "UTC",
      { windowMin: 45, everyMin: 15 },
      reading,
    );
  /** Takes the fixture's End away: the KvK is still running. */
  async function noEnd() {
    const [end] = await db
      .select({ id: snapshots.id })
      .from(snapshots)
      .where(eq(snapshots.phase, "after"));
    const id = end?.id ?? 0;
    const rows = db
      .select({ id: allianceSnapshots.id })
      .from(allianceSnapshots)
      .where(eq(allianceSnapshots.snapshotId, id));
    await db.delete(memberSnapshots).where(inArray(memberSnapshots.allianceSnapshotId, rows));
    await db.delete(allianceSnapshots).where(eq(allianceSnapshots.snapshotId, id));
    await db.delete(snapshots).where(eq(snapshots.id, id));
  }
  const placesAt = async (reading: string) =>
    (await view(reading))?.dots.map((d) => [d.uid, d.x, d.y, d.gain]);

  it("places members from the sample's arrays by uid, for the own alliance only", async () => {
    const id = await sample("14:15", OURS, [2, 1]);
    await db.insert(allianceSnapshots).values({
      snapshotId: id,
      unionId: THEIRS,
      source: "v1",
      isFresh: true,
      memberUids: [7],
      memberNames: ["Invented 7"],
      memberX: [777],
      memberY: [778],
    });
    expect(await placesAt(slot("14:15"))).toEqual([
      [1, 501, 701, 10],
      [2, 502, 702, 20],
    ]);
    expect(await placesAt("start")).toEqual([
      [1, 401, 601, 0],
      [2, 402, 602, 0],
    ]);
    const map = await view(slot("14:15"));
    expect([...(map?.through?.steps.keys() ?? [])].sort()).toEqual([1, 2]);
    expect(map?.through?.notRead).toEqual([]);
    expect(map?.clusters).toEqual([]);
  });

  it("shows a missing, stale or failed row, an absent member and a null place as not read", async () => {
    await sample("14:15", THEIRS, [7]);
    await sample("14:30", OURS, [1, 2], { isFresh: false });
    await sample("14:45", OURS, [1, 2], { error: "upstream 500" });
    await sample("15:00", OURS, [2]);
    await sample("15:15", OURS, [1, 2], {
      memberX: [501, null] as number[],
      memberY: [701, null] as number[],
    });
    const notRead = async (time: string) =>
      (await view(slot(time)))?.through?.notRead.map((m) => m.name);
    for (const time of ["14:15", "14:30", "14:45"]) {
      expect(await placesAt(slot(time))).toEqual([]);
      expect(await notRead(time)).toEqual(["Invented 1", "Invented 2"]);
    }
    expect(await notRead("15:00")).toEqual(["Invented 1"]);
    expect(await notRead("15:15")).toEqual(["Invented 2"]);
  });

  it("never takes a place from a daily read, also when the sample stored none", async () => {
    await sample("14:15", OURS, [1, 2], { memberX: null, memberY: null });
    await db.insert(dailyRosters).values({
      readDay: "2026-11-21",
      unionId: OURS,
      tag: "OUR",
      memberCount: 2,
      isFresh: true,
      sourceUpdatedAt: new Date(slot("14:20")),
      memberUids: [1, 2],
      memberNames: ["Invented 1", "Invented 2"],
      memberPower: [1, 1],
      memberKills: [0, 0],
      rawJson: { members: [1, 2].map((uid) => ({ uid, power: 5, x: 11, y: 11 })) },
    });
    // Positive control: the daily read is there, and gives the might only.
    expect((await view("start"))?.dots.map((d) => [d.x, d.might])).toEqual([
      [401, 5],
      [402, 5],
    ]);
    expect(await placesAt(slot("14:15"))).toEqual([]);
  });

  it("shows a running KvK with only its Start, and stops once a late End is no longer waited for", async () => {
    await noEnd();
    const map = await view(null, slot("14:05"));
    expect(map?.through).toMatchObject({ live: true, startRead: true, chosen: 0 });
    expect(map?.dots.map((d) => [d.uid, d.x, d.gain])).toEqual([
      [1, 401, 0],
      [2, 402, 0],
    ]);
    expect(map?.refresh?.at).toEqual(new Date("2026-11-21T14:16:00Z"));
    expect(await view(null, slot("16:59"))).not.toBeNull();
    expect(await view(null, slot("17:00"))).toBeNull();
  });

  it("opens a KvK mid-event on its newest sample, never on an older place, and keeps a chosen one", async () => {
    await noEnd();
    await sample("14:15", OURS, [1, 2]);
    expect(await view(null, slot("14:20"))).toMatchObject({
      endAt: new Date(slot("14:15")),
      through: { live: true, chosen: 1, notRead: [] },
    });
    // The newest reading missed the alliance: nobody is shown where 14:15 saw them.
    await sample("14:30", THEIRS, [7]);
    const newest = await view(null, slot("14:35"));
    expect(newest?.dots).toEqual([]);
    expect(newest?.through?.notRead.map((m) => m.uid)).toEqual([1, 2]);
    const chosen = await view(slot("14:15"), slot("14:35"));
    expect(chosen?.through?.chosen).toBe(1);
    expect(chosen?.dots.map((d) => d.x)).toEqual([501, 502]);
  });

  it("opens on an early End as soon as it is stored", async () => {
    await sample("14:15", OURS, [1, 2]);
    // The End is stored and its time (16:00) has not come.
    const map = await view(null, slot("14:40"));
    expect(map?.through).toMatchObject({ live: false, chosen: 2 });
    expect(map?.dots.map((d) => [d.x, d.gain])).toEqual([
      [401, 100],
      [402, 100],
    ]);
    expect(map?.refresh).toBeNull();
  });

  it("shows a running KvK whose Start missed the alliance, with no kills since Start", async () => {
    await noEnd();
    await db.update(allianceSnapshots).set({ isFresh: false });
    await sample("14:15", OURS, [1, 2]);
    const map = await view(null, slot("14:20"));
    expect(map?.through?.startRead).toBe(false);
    expect(map?.dots.map((d) => [d.x, d.gain])).toEqual([
      [501, null],
      [502, null],
    ]);
  });
});
