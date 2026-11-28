// Insights → KvK's map (D163 amendment 2026-11-28f): which KvKs it can open (running, past, with no usable
// End) and which it never does, also by an id in the address; places from the chosen reading's own row, by
// uid, for the own alliance only and never from a daily read; the shield scans before the war only; the
// workspace's own castle point or the default; and one own member's timeline. Against a real Postgres
// (PGlite). Invented names and places only.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { mapClusters } from "../repo/map-clusters";
import { saveCastle } from "../repo/workspaces";
import {
  allianceSnapshots,
  dailyRosters,
  events,
  memberSnapshots,
  snapshots,
  workspaces,
} from "../schema";
import { playerReads } from "../schema-squads";
import type { WorkspaceAccess } from "./access";
import { kvkMapView, kvkTimeline } from "./kvk-map";

const OURS = 900_001;
const THEIRS = 900_002;
/** KvK on Saturday 2026-11-21: Start 10:00, the war 12:00, End 14:00 (ST is UTC here). */
const DAY = "2026-11-21";
const at = (time: string, day = DAY) => new Date(`${day}T${time}:00.000Z`);
const slot = (time: string) => at(time).toISOString();
const CFG = { zone: "UTC", windowMin: 45, everyMin: 15 };

let db: Db;
const ids = { ours: 0, theirs: 0 };
const access = () => ({ workspaceId: ids.ours, unionId: OURS }) as WorkspaceAccess;

beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  const rows = await db
    .insert(workspaces)
    .values([
      { unionId: OURS, slug: "alpha", discordGuildId: "1", leaderRoleIds: ["2"] },
      { unionId: THEIRS, slug: "bravo", discordGuildId: "3", leaderRoleIds: ["4"] },
    ])
    .returning({ id: workspaces.id });
  ids.ours = rows[0]?.id ?? 0;
  ids.theirs = rows[1]?.id ?? 0;
});

type Row = Partial<typeof allianceSnapshots.$inferInsert>;

/** A scheduled event on `day` with no reading yet; `o` varies it. */
async function event(day = DAY, o: Partial<typeof events.$inferInsert> = {}) {
  const [row] = await db
    .insert(events)
    .values({
      name: `Saturday Event ${day}`,
      eventAtUtc: at("12:00", day),
      allianceIds: [OURS, THEIRS],
      beforeAt: at("10:00", day),
      afterAt: at("14:00", day),
      ...o,
    })
    .returning({ id: events.id });
  return row?.id ?? 0;
}

/** A Start or End of `eventId`: our members 1 and 2 at (400, 600) plus their uid. */
async function phase(
  eventId: number,
  kind: "before" | "after",
  startedAt: Date,
  o: { status?: "complete" | "failed" | "running"; row?: Row } = {},
) {
  const [snap] = await db
    .insert(snapshots)
    .values({ eventId, phase: kind, startedAt, status: o.status ?? "complete" })
    .returning({ id: snapshots.id });
  const [row] = await db
    .insert(allianceSnapshots)
    .values({
      snapshotId: snap?.id ?? 0,
      unionId: OURS,
      source: "v1",
      isFresh: true,
      rawJson: { members: [1, 2].map((uid) => ({ uid, x: 400 + uid, y: 600 + uid, online: 1 })) },
      ...o.row,
    })
    .returning({ id: allianceSnapshots.id });
  await db.insert(memberSnapshots).values(
    [1, 2].map((uid) => ({
      allianceSnapshotId: row?.id ?? 0,
      uid,
      name: `Invented ${uid}`,
      kills: kind === "before" ? 100 : 200,
    })),
  );
}

/** A sample with one row per alliance, its members in the order given; `row` varies them. */
async function sample(eventId: number, time: string, rows: [number, number[]][], row: Row = {}) {
  const [snap] = await db
    .insert(snapshots)
    .values({
      eventId,
      phase: "sample",
      slotAt: at(time),
      startedAt: at(time),
      status: "complete",
    })
    .returning({ id: snapshots.id });
  for (const [unionId, uids] of rows)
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
}

const started = async (day = DAY, o: Partial<typeof events.$inferInsert> = {}) => {
  const id = await event(day, o);
  await phase(id, "before", at("10:00", day));
  return id;
};
const view = (now: Date, asked?: { event: number | null; reading: string | null }) =>
  kvkMapView(db, access(), now, CFG, asked);
const LATER = at("12:00", "2026-11-30");

describe("the KvKs the map can open", () => {
  it("shows a running KvK with only its Start, and looks again when a reading is due or at a tick", async () => {
    const id = await started();
    const { map } = await view(at("10:05"));
    expect(map).toMatchObject({ event: { id, live: true }, chosen: 0, noEnd: false });
    expect(map?.hasGains).toBe(false);
    expect(map?.dots.map((d) => [d.uid, d.x])).toEqual([
      [1, 401],
      [2, 402],
    ]);
    expect(map?.refresh?.at).toEqual(at("10:16"));
    // Past the wait for an End on time, the fallback is one tick.
    expect((await view(at("14:30"))).map?.refresh?.at).toEqual(at("14:45"));
  });

  it("follows the newest sample of a running KvK, never an older place, and keeps a chosen one", async () => {
    const id = await started();
    await sample(id, "12:15", [[OURS, [1, 2]]]);
    await sample(id, "12:30", [[THEIRS, [7]]]);
    const newest = (await view(at("12:35"))).map;
    expect([newest?.chosen, newest?.dots]).toEqual([2, []]);
    expect(newest?.absent.map((m) => [m.uid, m.why])).toEqual([
      [1, "notRead"],
      [2, "notRead"],
    ]);
    const chosen = (await view(at("12:35"), { event: id, reading: slot("12:15") })).map;
    expect(chosen?.dots.map((d) => d.x)).toEqual([501, 502]);
    // A reading with no KvK beside it could be another KvK's: not used.
    expect((await view(at("12:35"), { event: null, reading: slot("12:15") })).map?.chosen).toBe(2);
  });

  it("opens on an early End as soon as it has finished, not while it runs", async () => {
    const id = await started();
    await phase(id, "after", at("13:00"), { status: "running" });
    expect((await view(at("13:01"))).map).toMatchObject({ event: { live: true }, chosen: 0 });
    await db.update(snapshots).set({ status: "complete" }).where(eq(snapshots.phase, "after"));
    const { map } = await view(at("13:02"));
    expect(map).toMatchObject({ event: { live: false }, chosen: 1, noEnd: false, refresh: null });
    expect(map?.dots.map((d) => d.gain)).toEqual([100, 100]);
  });

  it("keeps a KvK whose End failed, was not usable or never came, on its newest reading, and says so", async () => {
    const id = await started();
    await sample(id, "12:15", [[OURS, [1, 2]]]);
    expect((await view(LATER)).map).toMatchObject({ event: { id, live: false }, noEnd: true });
    await phase(id, "after", at("14:00"), { row: { isFresh: false } });
    expect((await view(LATER)).map).toMatchObject({ chosen: 1, noEnd: true });
    await db.update(snapshots).set({ status: "failed" }).where(eq(snapshots.phase, "after"));
    expect((await view(at("14:05"))).map).toMatchObject({ event: { live: false }, noEnd: true });
  });

  it("opens a past KvK by its id while another runs, with no refresh", async () => {
    const past = await started("2026-11-14");
    const now = await started();
    const { events: list, map } = await view(at("12:05"), { event: past, reading: null });
    expect(list.map((e) => [e.id, e.live])).toEqual([
      [now, true],
      [past, false],
    ]);
    expect([map?.event.id, map?.refresh]).toEqual([past, null]);
  });

  it("never opens another kind of event, running or asked for by id, and opens no KvK in its place", async () => {
    const kvk = await started("2026-11-14");
    const refused = [
      await started(DAY, { visibility: "admin" }),
      await started("2026-11-22", { isTest: true }),
      await started("2026-11-23", { manual: true }),
      await started("2026-11-24", { allianceIds: [THEIRS] }),
      await started("2026-12-05", { name: "Origin of Chaos 2026-12-05" }),
      // Event 9: before the cycle `isKvkDay` knows, so only its name tells it.
      await started("2026-11-07", { name: "Origin of chaos 11-07" }),
      // No reading has finished yet.
      await event("2026-11-28"),
      999_999,
    ];
    for (const day of ["2026-11-07", DAY, "2026-11-22", "2026-11-23", "2026-11-24", "2026-12-05"])
      expect((await view(at("12:05", day))).map?.event.id).toBe(kvk);
    for (const id of refused) {
      expect(await view(LATER, { event: id, reading: null })).toMatchObject({
        events: [{ id: kvk }],
        found: false,
        map: null,
      });
      expect(await kvkTimeline(db, access(), LATER, CFG, { event: id, uid: 1 })).toBeNull();
    }
  });
});

describe("a reading's last known places", () => {
  it("come from the sample's arrays by uid, for the own alliance only", async () => {
    const id = await started();
    await sample(id, "12:15", [
      [OURS, [2, 1]],
      [THEIRS, [7]],
    ]);
    const { map } = await view(LATER);
    expect(map?.dots.map((d) => [d.uid, d.x, d.y, d.gain])).toEqual([
      [1, 501, 701, 10],
      [2, 502, 702, 20],
    ]);
    expect(JSON.stringify(map)).not.toMatch(/Invented 7|\b507\b/);
    expect(await kvkTimeline(db, access(), LATER, CFG, { event: id, uid: 7 })).toBeNull();
    const steps = await kvkTimeline(db, access(), LATER, CFG, { event: id, uid: 2 });
    expect(steps?.map((s) => s.place)).toEqual([
      { x: 402, y: 602 },
      { x: 502, y: 702 },
    ]);
  });

  it("are missing as not read for a stale or failed row and as no place for a null or absent one", async () => {
    const id = await started();
    await sample(id, "12:15", [[OURS, [1, 2]]], { isFresh: false });
    await sample(id, "12:30", [[OURS, [1, 2]]], { error: "upstream 500" });
    await sample(id, "12:45", [[OURS, [1, 2]]], { memberX: null, memberY: null });
    await sample(id, "13:00", [[OURS, [2]]]);
    const why = async (time: string) => {
      const { map } = await view(LATER, { event: id, reading: slot(time) });
      return map?.absent.map((m) => [m.uid, m.why]);
    };
    const notRead = [
      [1, "notRead"],
      [2, "notRead"],
    ];
    expect([await why("12:15"), await why("12:30")]).toEqual([notRead, notRead]);
    expect(await why("12:45")).toEqual([
      [1, "noPlace"],
      [2, "noPlace"],
    ]);
    expect(await why("13:00")).toEqual([[1, "notRead"]]);
  });

  it("never come from a daily read, also when the sample stored none", async () => {
    const id = await started();
    await sample(id, "12:15", [[OURS, [1, 2]]], { memberX: null, memberY: null });
    await db.insert(dailyRosters).values({
      readDay: DAY,
      unionId: OURS,
      tag: "OUR",
      memberCount: 2,
      isFresh: true,
      sourceUpdatedAt: at("12:20"),
      memberUids: [1, 2],
      memberNames: ["Invented 1", "Invented 2"],
      memberPower: [1, 1],
      memberKills: [0, 0],
      rawJson: { members: [1, 2].map((uid) => ({ uid, power: 5, x: 11, y: 11 })) },
    });
    // Positive control: the daily read is there, and gives the might only.
    const start = (await view(LATER, { event: id, reading: "start" })).map;
    expect(start?.dots.map((d) => [d.x, d.might])).toEqual([
      [401, 5],
      [402, 5],
    ]);
    expect((await view(LATER)).map?.dots).toEqual([]);
  });

  it("show the own workspace's castle point, else (500, 500)", async () => {
    await started();
    await saveCastle(db, ids.theirs, { x: 9, y: 9 });
    expect((await view(LATER)).map?.castle).toEqual({ x: 500, y: 500, saved: false });
    await saveCastle(db, ids.ours, { x: 412, y: 87 });
    expect((await view(LATER)).map?.castle).toEqual({ x: 412, y: 87, saved: true });
  });
});

describe("the shields before the war", () => {
  const read = (
    uid: number,
    readAt: string,
    mapAt: string | null,
    o: { shielding?: number | null; unionId?: number; day?: string } = {},
  ) => ({
    unionId: o.unionId ?? OURS,
    uid,
    readAt: at(readAt, o.day ?? DAY),
    shielding: o.shielding === undefined ? 1 : o.shielding,
    shieldType: 0,
    mapUpdatedAt: mapAt === null ? null : at(mapAt),
  });
  const shieldsAt = async (id: number, reading: string) => {
    const { map } = await view(LATER, { event: id, reading });
    return [map?.shields, ...(map?.dots ?? []).map((d) => [d.shield, d.scanAt])];
  };

  it("use the newest map scan at or before the reading, not the newest read", async () => {
    const id = await started();
    await sample(id, "11:00", [[OURS, [1, 2]]]);
    await db.insert(playerReads).values([
      read(1, "10:10", "10:05", { shielding: 0 }),
      // Read later but scanned earlier: its scan is the older one.
      read(1, "10:40", "09:00"),
      // Scanned after 11:00: not for that reading.
      read(1, "11:30", "11:20"),
      read(2, "10:30", "09:30"),
    ]);
    expect(await shieldsAt(id, "start")).toEqual([true, ["on", at("09:00")], ["on", at("09:30")]]);
    expect(await shieldsAt(id, slot("11:00"))).toEqual([
      true,
      ["not_seen", at("10:05")],
      ["on", at("09:30")],
    ]);
  });

  it("say no reading without a value, a scan time, the window or the own alliance", async () => {
    const id = await started();
    await db.insert(playerReads).values([
      read(1, "09:10", null),
      read(1, "09:20", "09:15", { shielding: null }),
      // Read before Friday's night window.
      read(1, "12:00", "09:00", { day: "2026-11-20" }),
      // Read once the war had started.
      read(2, "12:00", "09:00"),
      read(2, "09:30", "09:25", { unionId: THEIRS }),
    ]);
    expect(await shieldsAt(id, "start")).toEqual([true, ["unknown", null], ["unknown", null]]);
  });

  it("are gone from the war's start on", async () => {
    const id = await started();
    await db.insert(playerReads).values(read(1, "10:30", "09:30"));
    await sample(id, "11:45", [[OURS, [1]]]);
    await sample(id, "12:00", [[OURS, [1]]]);
    expect(await shieldsAt(id, slot("11:45"))).toEqual([true, ["on", at("09:30")]]);
    expect(await shieldsAt(id, slot("12:00"))).toEqual([false, ["unknown", null]]);
  });
});

describe("the other alliances' clusters", () => {
  /** A fresh daily roster of `unionId` on the KvK's day; uid 99 sent a place but is not listed. */
  const roster = (unionId: number, tag: string, members: Record<string, unknown>[]) => ({
    readDay: DAY,
    unionId,
    tag,
    memberCount: members.length,
    isFresh: true,
    sourceUpdatedAt: at("23:00"),
    memberUids: members.map((m) => m.uid as number).filter((uid) => uid !== 99),
    memberNames: members.map((m) => `Invented ${String(m.uid)}`),
    memberPower: members.map(() => 1),
    memberKills: members.map(() => 0),
    rawJson: { members },
  });

  it("are a tag, a count and a centre, at the newest reading only", async () => {
    const id = await started();
    await phase(id, "after", at("14:00"));
    await db
      .insert(dailyRosters)
      .values(
        roster(THEIRS, "RIV", [
          { uid: 7, x: 100, y: 200 },
          { uid: 8, x: 300, y: 400 },
          { uid: 10, x: 200, y: 300 },
          { uid: 9 },
          { uid: 99, x: 900, y: 900 },
        ]),
      );
    const { map } = await view(LATER);
    expect(map?.clusters).toEqual([{ tag: "RIV", members: 5, x: 200, y: 300 }]);
    expect(map?.clustersAt).toEqual(at("23:00"));
    expect(JSON.stringify(map)).not.toMatch(/Invented (?:[789]|10)/);
    expect((await view(LATER, { event: id, reading: "start" })).map).toMatchObject({
      clusters: [],
      clustersAt: null,
    });
  });

  it("need at least 3 placed members, so no mean is one member's place", async () => {
    await db.insert(dailyRosters).values([
      roster(THEIRS, "ONE", [{ uid: 7, x: 100, y: 200 }, { uid: 9 }]),
      roster(900_003, "TWO", [
        { uid: 11, x: 100, y: 200 },
        { uid: 12, x: 300, y: 400 },
      ]),
      roster(900_004, "TRI", [
        { uid: 13, x: 100, y: 200 },
        { uid: 14, x: 300, y: 400 },
        { uid: 15, x: 500, y: 600 },
      ]),
    ]);
    expect((await mapClusters(db, OURS, DAY)).clusters).toEqual([
      { tag: "TRI", members: 3, x: 300, y: 400 },
    ]);
  });
});
