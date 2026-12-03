import { createHash } from "node:crypto";

import { beforeAll, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { memoryImageCache, request, testContext } from "@/lib/app-context.test-helpers";
import { T0 } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import { AVATAR_CACHE } from "@/lib/images";
import { createRepo } from "@/lib/repo";
import { findOrCreateEvent } from "@/lib/repo/events";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));

const { GET } = await import("./route");

const STORED = {
  1: "https://phs-image.globallap.com/ASTC6_1.jpg",
  2: "https://evil.example/ASTC6_2.jpg",
  3: "https://phs-image.globallap.com.evil.example/ASTC6_3.jpg",
  4: "http://phs-image.globallap.com/ASTC6_4.jpg",
  5: "https://phs-image.globallap.com:8443/ASTC6_5.jpg",
} as const;

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
  const repo = createRepo(db);
  const { id: eventId } = await findOrCreateEvent(db, {
    name: "Saturday Event 2026-11-07",
    eventAtUtc: T0,
    beforeAt: T0,
    afterAt: T0,
  });
  const snapshotId = (await repo.startSnapshot(eventId, "before", T0, null)) ?? 0;
  const members = Object.entries(STORED).map(([uid, avatarUrl]) => ({
    uid: Number(uid),
    name: `p${uid}`,
    power: 1,
    kills: 1,
    lv: 1,
    avatarUrl,
  }));
  await repo.insertAllianceRow(
    { id: snapshotId, startedAt: T0 },
    {
      unionId: 67111155,
      tag: "OGs",
      name: "OldGrandmas",
      memberCount: members.length,
      totalPower: 5,
      totalKills: 5,
      serverRank: 2,
      level: 8,
      badgeId: 110,
      sourceUpdatedAt: T0,
      cached: false,
      powerBoard: null,
      killsBoard: null,
      source: "v1",
      isFresh: true,
      error: null,
      raw: null,
    },
    members,
  );
});

const get = (uid: number) =>
  GET(request(`/img/avatar/${uid}`, { method: "GET" }), {
    params: Promise.resolve({ uid: String(uid) }),
  });

describe("GET /img/avatar/[uid]", () => {
  it("fetches a stored photo only from phs-image.globallap.com over plain https", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } }),
    );
    holder.ctx = { ...testContext(db).ctx, fetch };
    const ok = await get(1);
    expect(ok.status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toBe(STORED[1]);

    for (const uid of [2, 3, 4, 5]) {
      const res = await get(uid);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/svg+xml");
    }
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("serves the drawn placeholder for a player with no photo, and 404 for a malformed uid", async () => {
    holder.ctx = testContext(db).ctx;
    const get = (uid: string) =>
      GET(request(`/img/avatar/${uid}`, { method: "GET" }), {
        params: Promise.resolve({ uid }),
      });

    const missing = await get("999");
    expect(missing.status).toBe(200);
    expect(await missing.text()).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"[^>]*>/);
    expect((await get("12x")).status).toBe(404);
  });

  it("keeps the drawn photo under a hash of its URL, never the URL, and keeps no failure (D182)", async () => {
    let up = false;
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      up
        ? new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } })
        : new Response(null, { status: 503 }),
    );
    const { ctx } = testContext(db);
    const cache = memoryImageCache();
    holder.ctx = { ...ctx, fetch, imageCache: cache };

    expect((await get(1)).headers.get("content-type")).toBe("image/svg+xml");
    expect(cache.keys()).toEqual([]);

    up = true;
    for (let i = 0; i < 2; i++) {
      const res = await get(1);
      expect(res.headers.get("cache-control")).toBe(AVATAR_CACHE);
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    }
    expect(fetch).toHaveBeenCalledTimes(2);
    const hash = createHash("sha256").update(STORED[1]).digest("hex");
    expect(cache.keys()).toEqual([`avatar:${hash}`]);
  });
});
