// A map plan's reads (issue 1029, D176) against a real Postgres (PGlite): the editor's view names the own
// alliance's members by public name and leaves a spot free once its member left the roster; it holds none of
// the roster's private fields; another workspace reads no plan of this one, in the view or the list; other
// alliances reach the view only as centres and sizes (issue 1093). A plan saved before the spot counter
// (issue 1135) reads its highest spot as the counter; a stored counter above its spots is kept.
// Invented names only.
import { randomUUID } from "node:crypto";

import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { TEST_ENV } from "../app-context.test-helpers";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { dailyRosters, mapPlans } from "../schema";
import { PRIVATE_MARKERS, seedRoster, seedWorkspace } from "../workspace-data.test-helpers";
import { requireWorkspace } from "./access";
import { createMapPlan, mapPlanList, mapPlanView } from "./map-plan";
import { createSession } from "./session";

const NOW = new Date("2026-11-30T12:00:00Z");
const DAY = "2026-11-30";
let db: Db;

beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
});

/** A workspace, with the day's roster (uid 101, "Ana Example") when `roster`, and its officer's access. */
async function officerOf(slug: string, unionId: number, roster = true) {
  const ws = await seedWorkspace(db, slug, unionId);
  if (roster) await seedRoster(db, unionId);
  const { token } = await createSession(db, ws.workspaceId, ws.officer, NOW, null, "officer");
  const access = await requireWorkspace(db, slug, { get: () => ({ value: token }) }, NOW);
  if (!access.ok) throw new Error("no access");
  return access;
}

describe("map plan reads (issue 1029)", () => {
  it("names a kept spot's member, frees the spot of one who left, and holds no private field", async () => {
    const ana = await officerOf("nse", 67109944);
    const input = {
      action: "create",
      requestId: randomUUID(),
      kind: "kvk",
      name: "War",
      from: "empty",
    } as const;
    const { id } = (await createMapPlan(db, ana, input, NOW, TEST_ENV)) as { id: number };
    const items = [
      { x: 500, y: 470, uid: 101, n: 1 },
      { x: 503, y: 470, uid: 777, n: 2 },
    ];
    await db.update(mapPlans).set({ items });
    const view = await mapPlanView(db, ana, id, DAY);
    expect(view?.spots).toEqual([items[0], { ...items[1], uid: null }]);
    expect(view?.members).toEqual([{ uid: 101, name: "Ana Example" }]);
    const sent = JSON.stringify(view);
    for (const marker of PRIVATE_MARKERS) expect(sent).not.toContain(marker);
  });

  it("numbers a plan stored without numbers in reading order, as it showed before (issue 1118)", async () => {
    const ana = await officerOf("nse", 67109944);
    const input = {
      action: "create",
      requestId: randomUUID(),
      kind: "day",
      name: "Old",
      from: "empty",
    } as const;
    const { id } = (await createMapPlan(db, ana, input, NOW, TEST_ENV)) as { id: number };
    const items = [
      { x: 506, y: 497, uid: null },
      { x: 300, y: 520, uid: null },
      { x: 503, y: 500, uid: null },
    ];
    await db.update(mapPlans).set({ items: items as never });
    const view = await mapPlanView(db, ana, id, DAY);
    expect(view?.spots.map((s) => s.n)).toEqual([3, 1, 2]);
  });

  it("reads a plan saved before the counter as its highest spot, and keeps a higher stored one (issue 1135)", async () => {
    const ana = await officerOf("nse", 67109944);
    const input = {
      action: "create",
      requestId: randomUUID(),
      kind: "day",
      name: "Old",
      from: "empty",
    } as const;
    const { id } = (await createMapPlan(db, ana, input, NOW, TEST_ENV)) as { id: number };
    const items = [
      { x: 300, y: 520, uid: null, n: 1 },
      { x: 506, y: 470, uid: null, n: 4 },
    ];
    await db.update(mapPlans).set({ items, topNumber: null });
    expect((await mapPlanView(db, ana, id, DAY))?.top).toBe(4);
    await db.update(mapPlans).set({ topNumber: 7 });
    expect((await mapPlanView(db, ana, id, DAY))?.top).toBe(7);
  });

  it("gives another workspace's officer neither the plan nor a line in their list", async () => {
    const ana = await officerOf("nse", 67109944);
    const zed = await officerOf("zed", 67100001, false);
    const input = {
      action: "create",
      requestId: randomUUID(),
      kind: "day",
      name: "Home",
      from: "empty",
    } as const;
    const { id } = (await createMapPlan(db, ana, input, NOW, TEST_ENV)) as { id: number };
    expect(await mapPlanView(db, zed, id, DAY)).toBeNull();
    expect(await mapPlanList(db, zed)).toEqual([]);
    expect((await mapPlanList(db, ana)).map((p) => p.name)).toEqual(["Home"]);
  });

  it("gives other alliances only as centre and size, never one of their members (issue 1093)", async () => {
    const ana = await officerOf("nse", 67109944);
    const at = (uid: number, x: number, y: number) => ({ uid, nick_name: `Rival ${uid}`, x, y });
    await db.insert(dailyRosters).values({
      readDay: "2026-11-18",
      unionId: 67100002,
      tag: "TRI",
      memberCount: 3,
      sourceUpdatedAt: NOW,
      isFresh: true,
      memberUids: [301, 302, 303],
      memberNames: ["Rival 301", "Rival 302", "Rival 303"],
      memberPower: [1, 1, 1],
      memberKills: [1, 1, 1],
      rawJson: { members: [at(301, 611, 222), at(302, 633, 244), at(303, 655, 266)] },
    });
    const input = {
      action: "create",
      requestId: randomUUID(),
      kind: "day",
      name: "Home",
      from: "empty",
    } as const;
    const { id } = (await createMapPlan(db, ana, input, NOW, TEST_ENV)) as { id: number };
    const view = await mapPlanView(db, ana, id, DAY);
    expect(view?.clusters).toEqual([{ unionId: 67100002, tag: "TRI", members: 3, x: 633, y: 244 }]);
    expect(view?.clustersAt).toEqual(NOW);
    const sent = JSON.stringify(view);
    for (const leak of ["611", "655", "222", "266", "Rival", "301"])
      expect(sent).not.toContain(leak);
  });
});
