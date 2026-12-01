// /admin's "Where we fought" (issue 941, D174): PIN only; a KvK's side and server, blank by default; an Origin
// of the Curse has the server only. Invented servers 324 and 326 beside ours (config/alliances SERVER).
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { SERVER } from "@/config/alliances";
import type { AppContext } from "@/lib/app-context";
import { TEST_PIN, testContext } from "@/lib/app-context.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { events } from "@/lib/schema";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));

const { POST } = await import("./route");

const save = (body: unknown, pin: string | null = TEST_PIN) =>
  POST(
    new Request("https://laptracker.test/api/admin/event-fought", {
      method: "POST",
      headers: { "x-real-ip": "198.51.100.1", ...(pin && { "x-edit-pin": pin }) },
      body: JSON.stringify(body),
    }),
  );

let db: Db;
const ids = { kvk: 0, ooc: 0, manual: 0 };
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.ctx = testContext(db).ctx;
  const row = (at: string, manual = false) => ({
    name: "Saturday Event",
    eventAtUtc: new Date(at),
    allianceIds: [],
    beforeAt: new Date(at),
    afterAt: new Date(at),
    manual,
  });
  const rows = await db
    .insert(events)
    .values([
      row("2026-11-28T14:00:00Z"), // a KvK
      row("2026-12-05T14:00:00Z"), // an Origin of the Curse
      row("2026-11-30T14:00:00Z", true),
    ])
    .returning({ id: events.id });
  [ids.kvk, ids.ooc, ids.manual] = rows.map((r) => r.id) as [number, number, number];
});

const stored = async (id: number) =>
  (
    await db
      .select({ side: events.side, server: events.foughtOnServer })
      .from(events)
      .where(eq(events.id, id))
  )[0];
const code = async (res: Response) => [res.status, ((await res.json()) as { code?: string }).code];

describe("POST /api/admin/event-fought (D174)", () => {
  it("starts blank, then saves a KvK's side and server as typed, and clears them", async () => {
    expect(await stored(ids.kvk)).toEqual({ side: null, server: null });
    expect((await save({ event_id: ids.kvk, side: "attack", server: 324 })).status).toBe(200);
    expect(await stored(ids.kvk)).toEqual({ side: "attack", server: 324 });
    expect((await save({ event_id: ids.kvk, side: "defence", server: null })).status).toBe(200);
    expect(await stored(ids.kvk)).toEqual({ side: "defence", server: null });
    expect((await save({ event_id: ids.kvk, side: null, server: null })).status).toBe(200);
    expect(await stored(ids.kvk)).toEqual({ side: null, server: null });
  });

  it("gives an Origin of the Curse the server only", async () => {
    expect(await code(await save({ event_id: ids.ooc, side: "attack", server: 326 }))).toEqual([
      409,
      "no_side",
    ]);
    expect((await save({ event_id: ids.ooc, side: null, server: 326 })).status).toBe(200);
    expect(await stored(ids.ooc)).toEqual({ side: null, server: 326 });
  });

  it("refuses a side that contradicts its server, a manual round, a bad body and no PIN", async () => {
    const refused = [
      [{ event_id: ids.kvk, side: "attack", server: null }, 409, "attack_needs_server"],
      [{ event_id: ids.kvk, side: "attack", server: SERVER }, 409, "attack_needs_server"],
      [{ event_id: ids.kvk, side: "defence", server: 324 }, 409, "defence_at_home"],
      [{ event_id: ids.manual, side: null, server: 324 }, 404, "not_found"],
      [{ event_id: ids.kvk, side: "attack", server: 10_000 }, 400, "bad_request"],
    ] as const;
    for (const [body, status, why] of refused)
      expect([JSON.stringify(body), ...(await code(await save(body)))]).toEqual([
        JSON.stringify(body),
        status,
        why,
      ]);
    expect((await save({ event_id: ids.kvk, side: null, server: 324 }, null)).status).toBe(401);
    expect(await stored(ids.kvk)).toEqual({ side: null, server: null });
  });
});
