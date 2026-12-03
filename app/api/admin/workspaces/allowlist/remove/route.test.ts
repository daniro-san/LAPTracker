// /admin's Remove and Block on an allowlist entry (issue 1004): PIN only; the entry goes and the person's
// sessions in that workspace end, nobody else's; Block marks the account blocked (which refuses it even with a
// leadership role, lib/private/sign-in.test.ts), and Remove lifts a block.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { TEST_PIN, testContext } from "@/lib/app-context.test-helpers";
import { T0 } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { workspaces, workspaceSessions, workspaceUsers } from "@/lib/schema";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));

const route = await import("./route");

const GUEST = "200000000000000042";
const DAY = 86_400_000;

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.ctx = testContext(db).ctx;
});

const post = (pin: string, body: unknown) =>
  route.POST(
    new Request("https://laptracker.test/api/admin/workspaces/allowlist/remove", {
      method: "POST",
      headers: { "x-real-ip": "198.51.100.1", "x-edit-pin": pin },
      body: JSON.stringify(body),
    }),
  );

/** The guest on both workspaces' allowlists, each with an open session; returns the workspace ids. */
async function seed() {
  const ids: number[] = [];
  for (const [unionId, slug] of [
    [1, "ogs"],
    [2, "nse"],
  ] as const) {
    const [w] = await db
      .insert(workspaces)
      .values({ unionId, slug, discordGuildId: String(unionId), leaderRoleIds: ["2"] })
      .returning({ id: workspaces.id });
    const id = w?.id ?? 0;
    const [user] = await db
      .insert(workspaceUsers)
      .values({
        workspaceId: id,
        discordUserId: GUEST,
        displayName: "Guest",
        allowlisted: true,
        allowlistAddedBy: "admin",
        allowlistExpiresAt: new Date(T0.getTime() + DAY),
        allowlistSeat: "read_only",
      })
      .returning({ id: workspaceUsers.id });
    await db.insert(workspaceSessions).values({
      tokenHash: `${slug}-hash`,
      workspaceId: id,
      workspaceUserId: user?.id ?? 0,
      createdAt: T0,
      expiresAt: new Date(T0.getTime() + DAY),
      tier: "read_only",
    });
    ids.push(id);
  }
  return ids as [number, number];
}

const userOf = async (workspaceId: number) =>
  (await db.select().from(workspaceUsers).where(eq(workspaceUsers.workspaceId, workspaceId)))[0];
const sessionsOf = async (workspaceId: number) =>
  db.select().from(workspaceSessions).where(eq(workspaceSessions.workspaceId, workspaceId));

describe("POST /api/admin/workspaces/allowlist/remove (issue 1004)", () => {
  it("refuses a wrong PIN and changes nothing", async () => {
    const [ogs] = await seed();
    const res = await post("0000", { workspace_id: ogs, discord_user_id: GUEST, block: false });
    expect(res.status).toBe(401);
    expect((await userOf(ogs))?.allowlisted).toBe(true);
    expect(await sessionsOf(ogs)).toHaveLength(1);
  });

  it("removes the entry and ends the person's sessions in that workspace only", async () => {
    const [ogs, nse] = await seed();
    const res = await post(TEST_PIN, { workspace_id: ogs, discord_user_id: GUEST, block: false });
    expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
    expect(await userOf(ogs)).toMatchObject({
      allowlisted: false,
      allowlistExpiresAt: null,
      blocked: false,
    });
    expect(await sessionsOf(ogs)).toEqual([]);
    expect((await userOf(nse))?.allowlisted).toBe(true);
    expect(await sessionsOf(nse)).toHaveLength(1);
    const again = await post(TEST_PIN, { workspace_id: ogs, discord_user_id: GUEST, block: false });
    expect([again.status, await again.json()]).toEqual([404, { code: "entry_not_found" }]);
  });

  it("blocks the account and ends its sessions, and Remove lifts the block", async () => {
    const [ogs] = await seed();
    await post(TEST_PIN, { workspace_id: ogs, discord_user_id: GUEST, block: true });
    const blocked = await userOf(ogs);
    expect(blocked).toMatchObject({ allowlisted: false, blocked: true });
    expect(await sessionsOf(ogs)).toEqual([]);
    await post(TEST_PIN, { workspace_id: ogs, discord_user_id: GUEST, block: false });
    expect((await userOf(ogs))?.blocked).toBe(false);
  });
});
