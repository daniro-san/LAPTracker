// A map plan's reads (issue 1029, D176) against a real Postgres (PGlite): the editor's view names the own
// alliance's members by public name and leaves a spot free once its member left the roster; it holds none of
// the roster's private fields; another workspace reads no plan of this one, in the view or the list.
// Invented names only.
import { randomUUID } from "node:crypto";

import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { mapPlans } from "../schema";
import { PRIVATE_MARKERS, seedRoster, seedWorkspace } from "../workspace-data.test-helpers";
import { requireWorkspace } from "./access";
import { createMapPlan, mapPlanList, mapPlanView } from "./map-plan";
import { createSession } from "./session";

const NOW = new Date("2026-11-30T12:00:00Z");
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
    const input = { action: "create", requestId: randomUUID(), kind: "kvk", name: "War" } as const;
    const id = await createMapPlan(db, ana, input, NOW);
    const items = [
      { x: 500, y: 470, uid: 101 },
      { x: 503, y: 470, uid: 777 },
    ];
    await db.update(mapPlans).set({ items });
    const view = await mapPlanView(db, ana, id);
    expect(view?.spots).toEqual([items[0], { ...items[1], uid: null }]);
    expect(view?.members).toEqual([{ uid: 101, name: "Ana Example" }]);
    const sent = JSON.stringify(view);
    for (const marker of PRIVATE_MARKERS) expect(sent).not.toContain(marker);
  });

  it("gives another workspace's officer neither the plan nor a line in their list", async () => {
    const ana = await officerOf("nse", 67109944);
    const zed = await officerOf("zed", 67100001, false);
    const input = { action: "create", requestId: randomUUID(), kind: "day", name: "Home" } as const;
    const id = await createMapPlan(db, ana, input, NOW);
    expect(await mapPlanView(db, zed, id)).toBeNull();
    expect(await mapPlanList(db, zed)).toEqual([]);
    expect((await mapPlanList(db, ana)).map((p) => p.name)).toEqual(["Home"]);
  });
});
