import { beforeAll, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { request, testContext } from "@/lib/app-context.test-helpers";
import { minutes, T0 } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import { createRepo } from "@/lib/repo";
import { findOrCreateEvent } from "@/lib/repo/events";
import { snapshots } from "@/lib/schema";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));

const { GET } = await import("./route");

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});

const get = (id: string) =>
  GET(request(`/api/events/${id}/latest`, { method: "GET" }), {
    params: Promise.resolve({ id }),
  });

describe("GET /api/events/[id]/latest", () => {
  it("names the newest finished reading after each run's invalidation, and is never kept", async () => {
    const { ctx } = testContext(db);
    holder.ctx = ctx;
    const { id } = await findOrCreateEvent(db, {
      name: "Saturday Event 2026-11-07",
      eventAtUtc: T0,
      beforeAt: T0,
      afterAt: new Date(T0.getTime() + minutes(240)),
    });
    await createRepo(db).startSnapshot(id, "before", T0, null);
    await db.update(snapshots).set({ status: "complete", finishedAt: T0 });
    const slotAt = new Date("2026-11-07T12:15:00Z");
    const startedAt = slotAt;
    const read = async () =>
      ((await (await get(String(id))).json()) as { reading: string }).reading;

    const start = await read();
    await db
      .insert(snapshots)
      .values({ eventId: id, phase: "sample", slotAt, startedAt, status: "complete" });
    // The answer comes from the shared cache: what a run stores shows once the run has invalidated it.
    expect(await read()).toBe(start);
    ctx.publicCache.invalidate();
    expect(await read()).not.toBe(start);

    expect((await get(String(id))).headers.get("Cache-Control")).toBe("no-store");
    expect((await get("999999")).status).toBe(404);
    expect((await get("nope")).status).toBe(400);
  });

  it("keeps the answer that there is no reading yet, and reads nothing for an unknown event", async () => {
    const { ctx } = testContext(db);
    holder.ctx = ctx;
    const { id } = await findOrCreateEvent(db, {
      name: "Saturday Event 2026-11-14",
      eventAtUtc: new Date(T0.getTime() + minutes(7 * 24 * 60)),
      beforeAt: new Date(T0.getTime() + minutes(7 * 24 * 60)),
      afterAt: new Date(T0.getTime() + minutes(7 * 24 * 60 + 240)),
    });
    expect((await get(String(id))).status).toBe(404);
    const selects = vi.spyOn(db, "select");
    expect((await get(String(id))).status).toBe(404);
    expect((await get("999999")).status).toBe(404);
    expect(selects).not.toHaveBeenCalled();
    selects.mockRestore();
  });

  it("reports an outage once in 10 minutes, not once per poll, and reports the next one", async () => {
    const { ctx, clock } = testContext(db);
    holder.ctx = {
      ...ctx,
      publicCache: { ...ctx.publicCache, read: () => Promise.reject(new Error("down")) },
    };
    const poll = async () => (await get("1")).status;
    expect([await poll(), await poll(), await poll()]).toEqual([500, 503, 503]);
    clock.now = new Date(clock.now.getTime() + minutes(10));
    expect([await poll(), await poll()]).toEqual([500, 503]);
  });
});
