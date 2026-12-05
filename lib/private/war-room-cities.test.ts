// The war room's city split (issue 1029, D187 decision 6, PR 3) against a real Postgres (PGlite): a pick is
// the alliance's own plan, and nobody changes another's; two alliances on one city are "contested"; the
// game's rules are flagged (more than 6 cities, no Lv1 city, a city bordering none of the others where both
// borders are measured) and never block a pick; an alliance's picks go when it leaves or its workspace is
// deleted; a pick saved or deleted is the room's last change; an alliance not in the room, or only invited,
// cannot pick, and a place that is no city is refused. Invented alliances only.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { CITIES } from "@/config/kvk-cities";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { purgeOldWarRooms } from "../repo/war-rooms";
import { askDeletion, DELETION_GRACE_MS, purgeDueWorkspaces } from "../repo/workspace-purge";
import { warRoomCityPicks, warRooms } from "../schema-war-room";
import type { WorkspaceAccess } from "./access";
import { warRoomView } from "./war-room";
import { cityFlags } from "./war-room-cities";
import { at, DAY_MS, desksIn, NOW, roomIn, writeIn } from "./war-room.test-helpers";

vi.mock("../flags", () => ({ isOn: async () => true }));

const SKY = { x: 421, y: 485 };
const NIGHTFALL = { x: 559, y: 404 };
const LIONHEART = { x: 578, y: 570 };
const CHAOS = { x: 383, y: 343 };
const LV1 = CITIES.filter((c) => c.level === 1);
const LV2 = CITIES.filter((c) => c.level === 2);

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
});

const desks = <const S extends readonly string[]>(...slugs: S) => desksIn(db, ...slugs);
const pick = (
  by: WorkspaceAccess,
  room: number,
  c: { x: number; y: number },
  on = true,
  now = NOW,
) => writeIn(db, by, { action: "pick", room, x: c.x, y: c.y, on }, now);
const view = (access: WorkspaceAccess, room: number) => warRoomView(db, access, room, NOW);
const picks = async () =>
  (await db.select().from(warRoomCityPicks)).map((p) => [p.unionId, p.x, p.y]).sort();

describe("the war room's city split (D187 decision 6)", () => {
  it("plans a city for the alliance's own tag only, and never changes another alliance's pick", async () => {
    const [ana, bea] = await desks("ana", "bea");
    const room = await roomIn(db, ana, bea);
    expect(await pick(ana, room, SKY)).toEqual({ ok: true });
    // Bea takes Sky off its own plan: Ana's pick stays.
    expect(await pick(bea, room, SKY, false)).toEqual({ ok: true });
    const [city] = (await view(bea, room))?.cities ?? [];
    expect(city).toMatchObject({ ...SKY, level: 6, contested: false, mine: false });
    expect(city?.by.map((a) => a.unionId)).toEqual([ana.unionId]);
    expect((await view(ana, room))?.cities.map((c) => c.mine)).toEqual([true]);
  });

  it("shows a city two alliances plan as contested, with both", async () => {
    const [ana, bea] = await desks("ana", "bea");
    const room = await roomIn(db, ana, bea);
    await pick(ana, room, SKY);
    await pick(ana, room, CHAOS);
    await pick(bea, room, SKY);
    const cities = (await view(ana, room))?.cities ?? [];
    expect(cities.map((c) => [c.x, c.contested, c.by.map((a) => a.unionId).sort()])).toEqual([
      [SKY.x, true, [ana.unionId, bea.unionId].sort()],
      [CHAOS.x, false, [ana.unionId]],
    ]);
  });

  it("flags more than 6 cities", () => {
    expect(cityFlags(LV1.slice(0, 7)).over).toBe(true);
    expect(cityFlags(LV1.slice(0, 6)).over).toBe(false);
  });

  it("flags a plan with no Lv1 city", () => {
    expect(cityFlags([SKY]).noFirst).toBe(true);
    expect(cityFlags([SKY, LV1[0] ?? SKY]).noFirst).toBe(false);
    expect(cityFlags([]).noFirst).toBe(false);
  });

  it("flags a city bordering none of the others only where both regions' borders are measured", () => {
    const apart = (list: { x: number; y: number }[]) => cityFlags(list).apart.map((c) => c.x);
    expect(apart([CHAOS, LIONHEART])).toEqual([CHAOS.x, LIONHEART.x]);
    expect(apart([CHAOS, NIGHTFALL, SKY])).toEqual([]);
    // A city whose region is not measured: nothing is said, either way.
    expect(apart([CHAOS, LV1[0] ?? SKY])).toEqual([]);
    expect(apart([CHAOS])).toEqual([]);
  });

  it("blocks no pick: a plan that breaks the rules is saved, and only its alliance sees its flags", async () => {
    const [ana, bea] = await desks("ana", "bea");
    const room = await roomIn(db, ana, bea);
    for (const c of LV2.slice(0, 7)) expect(await pick(ana, room, c)).toEqual({ ok: true });
    for (const c of [CHAOS, LIONHEART]) expect(await pick(bea, room, c)).toEqual({ ok: true });
    const seen = await view(ana, room);
    expect(seen?.cities).toHaveLength(9);
    expect(seen?.flags).toEqual({ over: true, noFirst: true, apart: [] });
    expect((await view(bea, room))?.flags.apart.map((c) => c.x)).toEqual([CHAOS.x, LIONHEART.x]);
  });

  it("takes an alliance's picks out when it leaves or its workspace is deleted", async () => {
    const [ana, bea, cid] = await desks("ana", "bea", "cid");
    const room = await roomIn(db, ana, bea, cid);
    for (const a of [ana, bea, cid]) await pick(a, room, SKY);
    await writeIn(db, bea, { action: "leave", room });
    expect(await picks()).toEqual(
      [
        [ana.unionId, SKY.x, SKY.y],
        [cid.unionId, SKY.x, SKY.y],
      ].sort(),
    );
    await askDeletion(db, ana.workspaceId, ana.user.id, NOW);
    expect((await purgeDueWorkspaces(db, at(DELETION_GRACE_MS / DAY_MS))).workspaces).toBe(1);
    expect(await picks()).toEqual([[cid.unionId, SKY.x, SKY.y]]);
  });

  it("counts a pick saved or deleted as the room's last change, and a repeat as none", async () => {
    const [ana, bea] = await desks("ana", "bea");
    const room = await roomIn(db, ana, bea);
    const changedAt = async () => (await db.select().from(warRooms))[0]?.changedAt;
    await pick(ana, room, SKY, true, at(10));
    expect(await changedAt()).toEqual(at(10));
    await pick(ana, room, SKY, true, at(15));
    expect(await changedAt()).toEqual(at(10));
    await pick(ana, room, SKY, false, at(20));
    expect(await changedAt()).toEqual(at(20));
    expect(await purgeOldWarRooms(db, new Date(at(50).getTime() - 1))).toBe(0);
    expect(await purgeOldWarRooms(db, at(50))).toBe(1);
  });

  it("refuses a pick from an alliance not in the room or only invited, and a place that is no city", async () => {
    const [ana, bea, cid] = await desks("ana", "bea", "cid");
    const room = await roomIn(db, ana);
    await writeIn(db, ana, { action: "invite", room, target: bea.unionId });
    expect(await pick(bea, room, SKY)).toEqual({ ok: false, code: "not_found" });
    expect(await pick(cid, room, SKY)).toEqual({ ok: false, code: "not_found" });
    expect(await pick(ana, room, { x: 500, y: 500 })).toEqual({ ok: false, code: "invalid" });
    expect(await picks()).toEqual([]);
  });
});
