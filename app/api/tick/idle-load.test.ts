// D182: an idle tick (D141) on a cold instance loads none of the tick's work. Each work module records its load.
import { beforeAll, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { request, TEST_CRON_SECRET, testContext } from "@/lib/app-context.test-helpers";
import { openTestDb } from "@/lib/db.test-helpers";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
const loaded = vi.hoisted(() => new Set<string>());
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
// Work after the answer (`after`) needs a Next request; here it is dropped.
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => {},
}));
vi.mock("@/lib/tick", async (original) => (loaded.add("tick"), original()));
vi.mock("@/lib/squads-tick", async (original) => (loaded.add("squads-tick"), original()));
vi.mock("@/lib/push-tick", async (original) => (loaded.add("push-tick"), original()));
vi.mock("@/lib/posts-tick", async (original) => (loaded.add("posts-tick"), original()));
vi.mock("@/lib/kills-check", async (original) => (loaded.add("kills-check"), original()));

const { POST } = await import("./route");

let ctx: AppContext;
let clock: { now: Date };
beforeAll(async () => {
  ({ ctx, clock } = testContext(await openTestDb()));
  holder.ctx = ctx;
});

const tick = () =>
  POST(request("/api/tick", { headers: { authorization: `Bearer ${TEST_CRON_SECRET}` } }));

describe("POST /api/tick on a cold instance (D182)", () => {
  it("loads none of the work's modules for an idle tick, and all of them once one is due", async () => {
    clock.now = new Date("2026-11-04T16:00:00Z"); // Wednesday 14:00 ST: nothing can be due
    expect((await tick()).status).toBe(204);
    expect([...loaded]).toEqual([]);

    clock.now = new Date("2026-11-04T12:00:00Z"); // the 3-hourly heartbeat slot opens the gate
    expect((await tick()).status).toBe(204);
    expect([...loaded].sort()).toEqual([
      "kills-check",
      "posts-tick",
      "push-tick",
      "squads-tick",
      "tick",
    ]);
  });
});
