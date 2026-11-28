// POST /api/admin/discord-command (D96, D129): "Register the Discord command" on /admin. Discord is a stub;
// invented ids only.
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { request, TEST_ENV, TEST_PIN, testContext } from "@/lib/app-context.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { saveWorkspace } from "@/lib/repo/workspaces";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));

const { POST } = await import("./route");

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

it("registers OGs' commands, every one of them on, without /kills and /player (issue 922)", async () => {
  // OGs has every feature on (D126), so nothing but the list itself can keep a command out.
  const ogs = { unionId: 67111155, slug: "ogs", discordGuildId: "1", leaderRoleIds: ["9"] };
  await saveWorkspace(db, ogs);
  const { ctx } = testContext(db, {
    ...TEST_ENV,
    DISCORD_CLIENT_ID: "900000000000000505",
    DISCORD_CLIENT_SECRET: "client-secret-for-tests",
  });
  const puts: { name: string }[][] = [];
  ctx.fetch = async (input, init) => {
    if (String(input).endsWith("/oauth2/token")) return Response.json({ access_token: "b" });
    puts.push(JSON.parse(String(init?.body)) as { name: string }[]);
    return Response.json([]);
  };
  holder.ctx = ctx;

  const headers = { "x-edit-pin": TEST_PIN };
  expect((await POST(request("/api/admin/discord-command", { headers }))).status).toBe(200);

  expect(puts.map((put) => put.map((c) => c.name))).toEqual([
    ["Send to LAPTracker", "Translate for me", "Translate for everyone", "join"],
  ]);
});
