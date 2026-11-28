// /api/w/[slug]/insights/kvk-map (D163 amendment 2026-11-28f): the Insights switch, the POST's same-origin
// and input checks, its limit, the answers' no-store header, and what each part holds. The sessions are in
// member-session.test.ts (D105). Invented names and places only.
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import { T0 } from "@/lib/collector.test-helpers";
import { db, ids, OURS, sample, started, useKvkDb } from "@/lib/private/kvk-map.test-helpers";
import { createSession, SESSION_COOKIE } from "@/lib/private/session";
import { authAttempts, workspaceUsers } from "@/lib/schema";
import { workspaceFeatures } from "@/lib/schema-features";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));

const route = await import("./route");

const ORIGIN = "https://laptracker.test";
const params = { params: Promise.resolve({ slug: "alpha" }) };
let cookie = "";
let event = 0;

useKvkDb();
beforeEach(async () => {
  holder.ctx = testContext(db).ctx;
  const [user] = await db
    .insert(workspaceUsers)
    .values({ workspaceId: ids.ours, discordUserId: "u-1", displayName: "Ana" })
    .returning({ id: workspaceUsers.id });
  const session = await createSession(db, ids.ours, user?.id ?? 0, T0, null, "officer");
  cookie = `${SESSION_COOKIE}=${session.token}`;
  event = await started();
  await sample(event, "10:15", [[OURS, [1, 2]]]);
});

const post = (body: unknown, headers: Record<string, string> = {}) =>
  route.POST(
    new Request(`${ORIGIN}/api/w/alpha/insights/kvk-map`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json", cookie, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    params,
  );
const get = (query: string) =>
  route.GET(
    new Request(`${ORIGIN}/api/w/alpha/insights/kvk-map?${query}`, { headers: { cookie } }),
    params,
  );
const said = async (res: Response) => [res.status, await res.json()];

describe("/api/w/[slug]/insights/kvk-map", () => {
  it("gives one member's timeline, the list and the card, each never stored", async () => {
    const answers = [
      await post({ event, uid: 1 }),
      await get(`part=list&mapEvent=${event}`),
      await get(`part=card&mapEvent=${event}`),
    ];
    for (const res of answers) {
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    }
    const [timeline, list, card] = await Promise.all(answers.map((res) => res.text()));
    expect(timeline).toContain("X 401, Y 601");
    expect(timeline).not.toContain("402");
    expect(list).not.toMatch(/Invented|50[12]/);
    expect(card).toContain("Invented 2");
  });

  it("is off when Insights is off", async () => {
    await db
      .insert(workspaceFeatures)
      .values({ workspaceId: ids.ours, switches: { insights: false }, updatedAt: T0 });
    for (const res of [
      await post({ event, uid: 1 }),
      await get("part=list"),
      await get("part=card"),
    ])
      expect(await said(res)).toEqual([403, { code: "turned_off" }]);
  });

  it("refuses a timeline asked from another origin, or not as JSON", async () => {
    for (const headers of [{ origin: "https://other.test" }, { "content-type": "text/plain" }])
      expect(await said(await post({ event, uid: 1 }, headers))).toEqual([
        403,
        { code: "forbidden" },
      ]);
  });

  it("refuses malformed input, and says nothing is there for another KvK or member", async () => {
    const bad = [
      "{",
      {},
      { event },
      { event: "1", uid: 1 },
      { event, uid: -1 },
      { event, uid: 1.5 },
    ];
    for (const body of [...bad, { event, uid: 1, more: 1 }])
      expect(await said(await post(body))).toEqual([400, { code: "bad_request" }]);
    for (const query of ["", "part=all", "part="])
      expect(await said(await get(query))).toEqual([400, { code: "bad_request" }]);
    const none = [
      await post({ event: event + 1, uid: 1 }),
      await post({ event, uid: 99 }),
      await get("part=list&mapEvent=x"),
      await get(`part=card&mapEvent=${event + 1}`),
    ];
    for (const res of none) expect(await said(res)).toEqual([404, { code: "not_found" }]);
  });

  it("limits a workspace's timelines", async () => {
    await post({ event, uid: 1 });
    await db.update(authAttempts).set({ count: 600 });
    expect(await said(await post({ event, uid: 1 }))).toEqual([429, { code: "rate_limited" }]);
  });
});
