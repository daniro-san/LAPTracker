// POST /api/w/[slug]/map-plans (issue 1029, D176) against a real Postgres (PGlite): an officer makes a plan
// once per request id, saves its spots over a version (409 when stale), is refused a spot kept for someone not
// on the roster or a spot the game refuses (two that overlap, one on the castle or a city: issue 1076), deletes
// it and takes the delete back. Another workspace's officer cannot touch it, a member's session saves nothing,
// and with the flag off the route is not there. The highest spot number given is kept across saves, so a removed
// one is never given again; a page from before it (no `top`) only raises it (issue 1135). Invented names only.
import { randomUUID } from "node:crypto";

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import { T0 } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { createSession, SESSION_COOKIE } from "@/lib/private/session";
import { mapPlans } from "@/lib/schema";
import { seedRoster, seedWorkspace } from "@/lib/workspace-data.test-helpers";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null, flag: true }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
vi.mock("@/lib/flags", () => ({ isOn: async () => holder.flag }));

const route = await import("./route");

const ORIGIN = "https://laptracker.test";
let db: Db;
let officer = "";
let member = "";
let stranger = "";

beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.ctx = testContext(db).ctx;
  holder.flag = true;
  const ws = await seedWorkspace(db, "nse", 67109944);
  await seedRoster(db, ws.unionId);
  const other = await seedWorkspace(db, "zed", 67100001);
  officer = (await createSession(db, ws.workspaceId, ws.officer, T0, null, "officer")).token;
  member = (await createSession(db, ws.workspaceId, ws.officer, T0, null, "member")).token;
  stranger = (await createSession(db, other.workspaceId, other.officer, T0, null, "officer")).token;
});

const post = (body: unknown, token = officer, slug = "nse") =>
  route.POST(
    new Request(`${ORIGIN}/api/w/${slug}/map-plans`, {
      method: "POST",
      headers: {
        origin: ORIGIN,
        "content-type": "application/json",
        cookie: `${SESSION_COOKIE}=${token}`,
      },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug }) },
  );

const answer = async (res: Response) => [res.status, await res.json()] as const;

/** A new day-to-day plan; its id. */
async function created(requestId = randomUUID()) {
  const res = await post({ action: "create", requestId, kind: "day", name: "Home row" });
  return ((await res.json()) as { id: number }).id;
}

const spots = [
  { x: 120, y: 340, uid: 101, n: 1 },
  { x: 123, y: 340, uid: null, n: 2 },
];
const stored = async () =>
  (await db.select().from(mapPlans)).map((p) => ({ name: p.name, items: p.items, rev: p.rev }));

describe("POST /api/w/[slug]/map-plans (issue 1029)", () => {
  it("makes one plan per request id, even when the request is sent twice", async () => {
    const requestId = randomUUID();
    const id = await created(requestId);
    expect(await created(requestId)).toBe(id);
    expect(await stored()).toEqual([{ name: "Home row", items: [], rev: 1 }]);
  });

  it("saves the name and spots over the version it started from, and refuses a stale save", async () => {
    const id = await created();
    const saved = await post({ action: "save", id, rev: 1, name: "Rows", items: spots });
    expect(await answer(saved)).toEqual([200, { ok: true, rev: 2 }]);
    const stale = await post({ action: "save", id, rev: 1, name: "Old", items: [] });
    expect(await answer(stale)).toEqual([409, { code: "stale" }]);
    expect(await stored()).toEqual([{ name: "Rows", items: spots, rev: 2 }]);
  });

  it("refuses a spot kept for someone not on the roster, and spots the game refuses", async () => {
    const id = await created();
    const gone = [{ x: 120, y: 340, uid: 999, n: 1 }];
    const overlap = [
      { x: 120, y: 340, uid: null, n: 1 },
      { x: 122, y: 341, uid: null, n: 2 },
    ];
    expect(
      await answer(await post({ action: "save", id, rev: 1, name: "A", items: gone })),
    ).toEqual([400, { code: "invalid" }]);
    const res = await post({ action: "save", id, rev: 1, name: "A", items: overlap });
    expect(await answer(res)).toEqual([400, { code: "bad_request" }]);
    for (const at of [
      { x: 500, y: 489 },
      { x: 421, y: 478 },
    ]) {
      const items = [{ ...at, uid: null, n: 1 }];
      const refused = await post({ action: "save", id, rev: 1, name: "A", items });
      expect(await answer(refused)).toEqual([400, { code: "bad_request" }]);
    }
    expect((await stored())[0]?.items).toEqual([]);
  });

  it("refuses two spots with one number (issue 1118)", async () => {
    const id = await created();
    const twice = spots.map((s) => ({ ...s, n: 1 }));
    const res = await post({ action: "save", id, rev: 1, name: "A", items: twice });
    expect(await answer(res)).toEqual([400, { code: "bad_request" }]);
    expect((await stored())[0]?.items).toEqual([]);
  });

  it("keeps the highest number given; a page from before the counter only raises it (issue 1135)", async () => {
    const id = await created();
    const tops = async () => (await db.select().from(mapPlans)).map((p) => p.topNumber);
    const three = [...spots, { x: 126, y: 340, uid: null, n: 3 }];
    await post({ action: "save", id, rev: 1, name: "A", items: three, top: 3 });
    // The highest spot removed: the counter stays at 3, with or without `top`.
    await post({ action: "save", id, rev: 2, name: "A", items: spots, top: 3 });
    expect(await tops()).toEqual([3]);
    await post({ action: "save", id, rev: 3, name: "A", items: spots.slice(0, 1) });
    expect(await tops()).toEqual([3]);
    // An older page's new spot above the counter raises it; Renumber (a lower `top`) lowers it.
    await post({ action: "save", id, rev: 4, name: "A", items: [{ ...spots[0], n: 5 }] });
    expect(await tops()).toEqual([5]);
    await post({ action: "save", id, rev: 5, name: "A", items: [{ ...spots[0], n: 1 }], top: 1 });
    expect(await tops()).toEqual([1]);
  });

  it("deletes a plan, and the officer's Undo brings it back", async () => {
    const id = await created();
    const requestId = randomUUID();
    expect((await post({ action: "delete", id, requestId })).status).toBe(200);
    const save = { action: "save", id, rev: 1, name: "After", items: [] };
    expect((await post(save)).status).toBe(404);
    expect((await post({ action: "undo", id, requestId })).status).toBe(200);
    expect((await post(save)).status).toBe(200);
  });

  it("lets no other workspace's officer, and no member, save or delete the plan", async () => {
    const id = await created();
    const save = { action: "save", id, rev: 1, name: "Taken", items: [] };
    expect(await answer(await post(save, stranger, "zed"))).toEqual([404, { code: "not_found" }]);
    const removal = { action: "delete", id, requestId: randomUUID() };
    expect((await post(removal, stranger, "zed")).status).toBe(404);
    expect(await answer(await post(save, member))).toEqual([401, { code: "signed_out" }]);
    expect(await stored()).toEqual([{ name: "Home row", items: [], rev: 1 }]);
  });

  it("is not there while the flag is off", async () => {
    holder.flag = false;
    const res = await post({ action: "create", requestId: randomUUID(), kind: "kvk", name: "War" });
    expect(await answer(res)).toEqual([404, { code: "not_found" }]);
    expect(await stored()).toEqual([]);
  });
});
