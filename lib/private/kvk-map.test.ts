// Insights → KvK's map (D163 amendment 2026-11-28f): which KvKs it can open (running, past, with no usable
// End) and which it never does, also by an id in the address; places from the chosen reading's own row, by
// uid, for the own alliance only and never from a daily read; and one own member's timeline, with their last known places
// from alliance readings and tracker history (issue 972). Against a real Postgres
// (PGlite). Invented names and places only.
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { mapClusters } from "../repo/map-clusters";
import { dailyRosters, snapshots } from "../schema";
import { playerReads } from "../schema-squads";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { kvkMapList, kvkTimeline } from "./kvk-map";
import { placeItems } from "./kvk-map-words";
import {
  access,
  at,
  CFG,
  db,
  event,
  LATER,
  OURS,
  phase,
  sample,
  slot,
  started,
  THEIRS,
  timeline,
  useKvkDb,
  view,
} from "./kvk-map.test-helpers";

/** KvK on Saturday 2026-11-21. */
const DAY = "2026-11-21";

useKvkDb();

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
      [1, "noRow"],
      [2, "noRow"],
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
      await started("2026-12-05", { name: "Origin of the Curse 2026-12-05" }),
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
      expect(await kvkTimeline(db, access(), LATER, CFG, await timeline(id, 1))).toBeNull();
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
    expect(await kvkTimeline(db, access(), LATER, CFG, await timeline(id, 7))).toBeNull();
    const got = await kvkTimeline(db, access(), LATER, CFG, await timeline(id, 2));
    expect(typeof got === "object" && got?.steps.map((s) => s.place)).toEqual([
      { x: 402, y: 602 },
      { x: 502, y: 702 },
    ]);
  });

  it("are missing for no usable row when it is stale or failed, and as no place for a null or absent one", async () => {
    const id = await started();
    await sample(id, "12:15", [[OURS, [1, 2]]], { isFresh: false });
    await sample(id, "12:30", [[OURS, [1, 2]]], { error: "upstream 500" });
    await sample(id, "12:45", [[OURS, [1, 2]]], { memberX: null, memberY: null });
    await sample(id, "13:00", [[OURS, [2]]]);
    const why = async (time: string) => {
      const { map } = await view(LATER, { event: id, reading: slot(time) });
      return map?.absent.map((m) => [m.uid, m.why]);
    };
    const noRow = [
      [1, "noRow"],
      [2, "noRow"],
    ];
    expect([await why("12:15"), await why("12:30")]).toEqual([noRow, noRow]);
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
    expect(map?.clusters).toEqual([{ unionId: THEIRS, tag: "RIV", members: 5, x: 200, y: 300 }]);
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
    expect((await mapClusters(db, { not: OURS }, DAY)).clusters).toEqual([
      { unionId: 900_004, tag: "TRI", members: 3, x: 300, y: 400 },
    ]);
  });
});

describe("the list an open map checks", () => {
  it("has the same KvK, readings and next check as the map, and no member", async () => {
    const id = await started();
    await sample(id, "12:15", [[OURS, [1, 2]]]);
    await sample(id, "12:30", [[THEIRS, [7]]]);
    for (const asked of [
      { event: null, reading: null },
      { event: id, reading: "start" },
      { event: id, reading: slot("09:00") },
    ]) {
      const now = at("12:35");
      const list = await kvkMapList(db, access(), now, CFG, asked);
      const { events, map, missing } = await view(now, asked);
      const { event: kvk, readings, chosen, found, refresh } = map ?? missing ?? {};
      expect(list).toEqual({ events, event: kvk, readings, chosen, found, refresh });
      expect(JSON.stringify(list)).not.toMatch(/Invented|50[12]/);
    }
    const none = { event: 999_999, reading: null };
    expect(await kvkMapList(db, access(), at("12:35"), CFG, none)).toBeNull();
  });
});

describe("one member's last known places (issue 972)", () => {
  /** A player read of `unionId` made at `readAt`, with `uid`'s history rows. */
  const read = (
    unionId: number,
    uid: number,
    readAt: Date,
    rows: { t: string; x: number | null; y: number; sid?: number }[],
    homeSid: number | null = 325,
  ) =>
    db.insert(playerReads).values({
      unionId,
      uid,
      readAt,
      homeSid,
      rawJson: {
        uid,
        history: rows.map((r) => ({
          observed_at: at(r.t).getTime() / 1000,
          union_id: unionId,
          ...r,
          t: undefined,
        })),
      },
    });
  const words = { t: WORKSPACE_DICTIONARIES.en, language: "en" as const, zone: CFG.zone };
  const placesOf = async (id: number, uid: number) => {
    const got = await kvkTimeline(db, access(), LATER, CFG, await timeline(id, uid));
    return typeof got === "object" && got ? placeItems(got.steps, got.history, words) : got;
  };

  it("names each place's server and the time the tracker saw it, never our read's, once per scan", async () => {
    const id = await started();
    await sample(id, "12:15", [[OURS, [1, 2]]]);
    // The nightly read, and a later one, with no home server, that repeats the same old scan.
    await read(OURS, 1, at("21:30"), [
      { t: "12:05", x: 509, y: 509, sid: 328 },
      { t: "12:20", x: 300, y: 300, sid: 325 },
      { t: "12:40", x: 310, y: 310 },
    ]);
    await read(
      OURS,
      1,
      at("21:30", "2026-11-22"),
      [{ t: "12:05", x: 509, y: 509, sid: 328 }],
      null,
    );
    // Each place also carries itself with the tracker's time, for a tap on the map (issue 1044).
    const p = (x: number, y: number, time: string) => ({ x, y, time });
    expect(await placesOf(id, 1)).toEqual([
      [
        "X 401, Y 601",
        "Alliance reading, Start 10:00 ST",
        "Server not known",
        p(401, 601, "10:00"),
      ],
      [
        "X 509, Y 509",
        "Player history, seen by the tracker at 12:05 ST",
        "Server 328",
        p(509, 509, "12:05"),
      ],
      ["X 501, Y 701", "Alliance reading, 12:15 ST", "Server not known", p(501, 701, "12:15")],
      [
        "X 300, Y 300",
        "Player history, seen by the tracker at 12:20 ST",
        "Server 325",
        p(300, 300, "12:20"),
      ],
      [
        "X 310, Y 310",
        "Player history, seen by the tracker at 12:40 ST",
        "Server not known",
        p(310, 310, "12:40"),
      ],
    ]);
  });

  it("says not seen for a reading with no place, and skips a history row with none", async () => {
    const id = await started();
    await sample(id, "12:15", [[OURS, [1, 2]]], { memberX: null, memberY: null });
    await read(OURS, 1, at("21:30"), [{ t: "12:20", x: null, y: 300, sid: 325 }]);
    expect(await placesOf(id, 1)).toEqual([
      [
        "X 401, Y 601",
        "Alliance reading, Start 10:00 ST",
        "Server not known",
        { x: 401, y: 601, time: "10:00" },
      ],
      [
        "Not seen · no place stored at this reading",
        "Alliance reading, 12:15 ST",
        "Server not known",
        null,
      ],
    ]);
  });

  it("says why when a reading failed or the member was not in it, never only not seen for a failed one", async () => {
    const id = await started();
    await sample(id, "12:15", [[OURS, [1, 2]]], { error: "upstream 500" });
    await sample(id, "12:30", [[OURS, [2]]]);
    const places = await placesOf(id, 1);
    expect(Array.isArray(places) && places.map(([place]) => place)).toEqual([
      "X 401, Y 601",
      "Not seen · no usable reading",
      "Not seen",
    ]);
  });

  it("shows nothing for another alliance's member, and never another alliance's read of ours", async () => {
    const id = await started();
    await sample(id, "12:15", [
      [OURS, [1, 2]],
      [THEIRS, [7]],
    ]);
    await read(THEIRS, 7, at("21:30"), [{ t: "12:05", x: 777, y: 777, sid: 325 }]);
    await read(THEIRS, 1, at("21:30"), [{ t: "12:05", x: 412, y: 412, sid: 325 }]);
    expect(await placesOf(id, 7)).toBeNull();
    expect(JSON.stringify(await placesOf(id, 1))).not.toMatch(/412|777/);
  });
});
