// POST /api/w/[slug]/war-room (issue 1029, D187) against a real Postgres (PGlite): one alliance's officer
// starts a room with another invited and that alliance's officer accepts it on its own desk; an alliance not
// in the room gets 404 for it, as a room that does not exist; with the flag off the route is not there.
// A member's session, another workspace's session and a read-only seat are refused by member-session.test.ts.
// Invented alliances only.
import { randomUUID } from "node:crypto";

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import { T0 } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { createSession, SESSION_COOKIE } from "@/lib/private/session";
import { trackedSets } from "@/lib/schema-alliances";
import { warRoomAlliances } from "@/lib/schema-war-room";
import { seedWorkspace } from "@/lib/workspace-data.test-helpers";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null, flag: true }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
vi.mock("@/lib/flags", () => ({ isOn: async () => holder.flag }));

const route = await import("./route");

const ORIGIN = "https://laptracker.test";
const ANA = 70000001;
const BEA = 70000002;
const CID = 70000003;
let db: Db;
const tokens: Record<string, string> = {};

beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.ctx = testContext(db).ctx;
  holder.flag = true;
  for (const [slug, unionId] of [
    ["ana", ANA],
    ["bea", BEA],
    ["cid", CID],
  ] as const) {
    const ws = await seedWorkspace(db, slug, unionId);
    tokens[slug] = (await createSession(db, ws.workspaceId, ws.officer, T0, null, "officer")).token;
  }
  await db
    .insert(trackedSets)
    .values({ day: "2026-12-05", allianceIds: [ANA, BEA, CID], source: "board", createdAt: T0 });
});

const post = (slug: string, body: unknown) =>
  route.POST(
    new Request(`${ORIGIN}/api/w/${slug}/war-room`, {
      method: "POST",
      headers: {
        origin: ORIGIN,
        "content-type": "application/json",
        cookie: `${SESSION_COOKIE}=${tokens[slug] ?? ""}`,
      },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug }) },
  );

const answer = async (res: Response) => [res.status, await res.json()] as const;

describe("POST /api/w/[slug]/war-room (issue 1029)", () => {
  it("starts a room with an alliance invited, which joins when its own officers accept", async () => {
    const started = await post("ana", { action: "start", target: BEA, requestId: randomUUID() });
    const [status, body] = await answer(started);
    expect(status).toBe(200);
    const room = (body as { room: number }).room;
    expect(await answer(await post("bea", { action: "accept", room }))).toEqual([
      200,
      { ok: true },
    ]);
    const rows = await db.select().from(warRoomAlliances);
    expect(rows.map((r) => [r.unionId, r.state])).toEqual([
      [ANA, "accepted"],
      [BEA, "accepted"],
    ]);
  });

  it("answers 404 to an alliance not in the room, as for a room that does not exist", async () => {
    const started = await post("ana", { action: "start", target: BEA, requestId: randomUUID() });
    const { room } = (await started.json()) as { room: number };
    for (const body of [
      { action: "accept", room },
      { action: "leave", room },
      { action: "invite", room, target: BEA },
      { action: "vote", room, target: ANA },
    ])
      expect(await answer(await post("cid", body))).toEqual([404, { code: "not_found" }]);
  });

  it("is not there while the war-room flag is off", async () => {
    holder.flag = false;
    const off = await post("ana", { action: "start", target: BEA, requestId: randomUUID() });
    expect(await answer(off)).toEqual([404, { code: "not_found" }]);
    expect(await db.select().from(warRoomAlliances)).toEqual([]);
  });
});
