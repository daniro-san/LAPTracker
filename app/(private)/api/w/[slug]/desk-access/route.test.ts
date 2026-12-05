// POST /api/w/[slug]/desk-access (issue 621): only the R5 removes a person's allowlist entry, never their own,
// which ends that person's sessions; the R5's Undo puts the entry back; a replayed remove changes nothing.
import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import { T0 } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { createSession, SESSION_COOKIE } from "@/lib/private/session";
import {
  dailyReads,
  dailyRosters,
  workspaces,
  workspaceSessions,
  workspaceUsers,
} from "@/lib/schema";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));

const route = await import("./route");

const UNION = 67111155;
const UNTIL = new Date(T0.getTime() + 7 * 86_400_000);
let db: Db;
const ids: Record<string, number> = {};
const tokens: Record<string, string> = {};

beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.ctx = testContext(db).ctx;
  const [ws] = await db
    .insert(workspaces)
    .values({ unionId: UNION, slug: "ogs", discordGuildId: "1", leaderRoleIds: ["2"] })
    .returning({ id: workspaces.id });
  const workspaceId = ws?.id ?? 0;
  const people = {
    // The R5 linked to player 101, an R4 linked to player 102, and one person the owner let in.
    Ana: { playerUid: 101, playerLink: "approved" as const },
    Rio: { playerUid: 102, playerLink: "approved" as const },
    Wren: { allowlisted: true, allowlistSeat: "read_only" as const, allowlistExpiresAt: UNTIL },
  };
  for (const [name, row] of Object.entries(people)) {
    const [user] = await db
      .insert(workspaceUsers)
      .values({ workspaceId, discordUserId: `id-${name}`, displayName: name, ...row })
      .returning({ id: workspaceUsers.id });
    ids[name] = user?.id ?? 0;
    const tier = name === "Wren" ? "read_only" : "officer";
    tokens[name] = (await createSession(db, workspaceId, ids[name], T0, null, tier)).token;
  }
  // Issue 621: the R5's link counts once another officer approved it.
  await db
    .update(workspaceUsers)
    .set({ playerLinkBy: ids.Rio })
    .where(eq(workspaceUsers.id, ids.Ana ?? 0));
  await db.insert(dailyReads).values({ day: "2026-11-06", startedAt: T0, status: "complete" });
  await db.insert(dailyRosters).values({
    readDay: "2026-11-06",
    unionId: UNION,
    memberCount: 2,
    isFresh: true,
    sourceUpdatedAt: T0,
    memberUids: [101, 102],
    memberNames: ["Corvin", "Moss"],
    memberPower: [1000, 900],
    memberKills: [0, 0],
    rawJson: {
      members: [
        { uid: 101, rank_code: 105, rank_label: "R5" },
        { uid: 102, rank_code: 104, rank_label: "R4" },
      ],
    },
  });
});

const post = (body: unknown, as = "Ana") =>
  route.POST(
    new Request("https://laptracker.test/api/w/ogs/desk-access", {
      method: "POST",
      headers: {
        origin: "https://laptracker.test",
        "content-type": "application/json",
        cookie: `${SESSION_COOKIE}=${tokens[as]}`,
      },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug: "ogs" }) },
  );

const answer = async (res: Response) => [res.status, await res.json()];

const wren = async () => {
  const [row] = await db
    .select()
    .from(workspaceUsers)
    .where(eq(workspaceUsers.id, ids.Wren ?? 0));
  const sessions = await db
    .select()
    .from(workspaceSessions)
    .where(eq(workspaceSessions.workspaceUserId, ids.Wren ?? 0));
  return {
    entry: row?.allowlisted,
    seat: row?.allowlistSeat,
    until: row?.allowlistExpiresAt,
    sessions: sessions.length,
  };
};

describe("POST /api/w/[slug]/desk-access (issue 621)", () => {
  it("lets the R5 remove a person's entry, which ends their sessions", async () => {
    expect(await answer(await post({ user: ids.Wren, requestId: randomUUID() }))).toEqual([
      200,
      { ok: true },
    ]);
    expect(await wren()).toMatchObject({ entry: false, sessions: 0 });
  });

  it("refuses an officer who is not the R5, on the server", async () => {
    const res = await post({ user: ids.Wren, requestId: randomUUID() }, "Rio");
    expect(await answer(res)).toEqual([403, { code: "not_r5" }]);
    expect(await wren()).toMatchObject({ entry: true, sessions: 1 });
  });

  it("refuses the R5's own access", async () => {
    expect(await answer(await post({ user: ids.Ana, requestId: randomUUID() }))).toEqual([
      400,
      { code: "self" },
    ]);
  });

  it("puts the entry back on the R5's Undo, and a replayed remove changes nothing", async () => {
    const requestId = randomUUID();
    await post({ user: ids.Wren, requestId });
    expect((await post({ user: ids.Wren, requestId, undo: true })).status).toBe(200);
    expect(await wren()).toMatchObject({ entry: true, seat: "read_only", until: UNTIL });
    // The person signs in again; a late replay of the same remove leaves that session alone.
    await createSession(
      db,
      (await db.select().from(workspaces))[0]?.id ?? 0,
      ids.Wren ?? 0,
      T0,
      null,
      "read_only",
    );
    expect((await post({ user: ids.Wren, requestId })).status).toBe(200);
    expect(await wren()).toMatchObject({ entry: true, sessions: 1 });
  });
});
