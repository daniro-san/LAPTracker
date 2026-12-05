// Alliance settings' "Who can open the desk" (issue 621's list, D181): who holds a desk session or an
// allowlist entry that still runs, each marked Officer or Read-only; members, blocked accounts, ended entries
// and another workspace's people are not listed.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { T0 } from "../collector.test-helpers";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { endAllowlistEntry } from "../repo/allowlist-end";
import { ownLink } from "../repo/player-links";
import { allowUser } from "../repo/workspaces";
import { dailyReads, dailyRosters, workspaces, workspaceUsers } from "../schema";
import { requireBoard, requireWorkspace } from "./access";
import { changeDeskEntry, isR5, r5Standing, whoCanOpen } from "./desk-access";
import { claimPlayer, decideLink, linkReviews } from "./me-link";
import { linkPlayer } from "./profile";
import { createSession, SESSION_COOKIE } from "./session";

const DAY = 86_400_000;

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
});

type Person = Partial<typeof workspaceUsers.$inferInsert> & {
  session?: "officer" | "read_only" | "member";
};

async function seed(workspaceId: number, people: Record<string, Person>) {
  const tokens: Record<string, string> = {};
  for (const [name, { session, ...row }] of Object.entries(people)) {
    const [user] = await db
      .insert(workspaceUsers)
      .values({
        workspaceId,
        discordUserId: `id-${workspaceId}-${name}`,
        displayName: name,
        ...row,
      })
      .returning({ id: workspaceUsers.id });
    if (session)
      tokens[name] = (await createSession(db, workspaceId, user?.id ?? 0, T0, null, session)).token;
  }
  return tokens;
}

/** A workspace whose newest roster ranks player 101 R5, with two officers; `as` opens one's desk, `board` the board. */
async function r5Desk() {
  const [ws] = await db
    .insert(workspaces)
    .values({ unionId: 1, slug: "ogs", discordGuildId: "1", leaderRoleIds: ["2"] })
    .returning({ id: workspaces.id });
  const tokens = await seed(ws?.id ?? 0, {
    Ana: { session: "officer" },
    Rio: { session: "officer" },
  });
  await db.insert(dailyReads).values({ day: "2026-11-06", startedAt: T0, status: "complete" });
  await db.insert(dailyRosters).values({
    readDay: "2026-11-06",
    unionId: 1,
    memberCount: 1,
    isFresh: true,
    sourceUpdatedAt: T0,
    memberUids: [101],
    memberNames: ["Corvin"],
    memberPower: [1000],
    memberKills: [0],
    rawJson: { members: [{ uid: 101, rank_code: 105, rank_label: "R5" }] },
  });
  const as = async (name: string) => {
    const access = await requireWorkspace(
      db,
      "ogs",
      { get: (n) => (n === SESSION_COOKIE ? { value: tokens[name] ?? "" } : undefined) },
      T0,
    );
    if (!access.ok) throw new Error("no access");
    return access;
  };
  const board = async (name: string) => {
    const access = await requireBoard(
      db,
      "ogs",
      { get: (n) => (n === SESSION_COOKIE ? { value: tokens[name] ?? "" } : undefined) },
      T0,
    );
    if (!access.ok) throw new Error("no board");
    return access;
  };
  return { as, board };
}

describe("who can open the desk (D181)", () => {
  it("lists desk sessions and running entries with their seat, and no one else", async () => {
    const [ogs, other] = await db
      .insert(workspaces)
      .values([
        { unionId: 1, slug: "ogs", discordGuildId: "1", leaderRoleIds: ["2"] },
        { unionId: 2, slug: "nse", discordGuildId: "3", leaderRoleIds: ["4"] },
      ])
      .returning({ id: workspaces.id });
    const until = new Date(T0.getTime() + DAY);
    const entry = { allowlisted: true, allowlistExpiresAt: until };
    const tokens = await seed(ogs?.id ?? 0, {
      Ana: { session: "officer" },
      Wren: { ...entry, allowlistSeat: "read_only", session: "read_only" },
      Ivo: { ...entry, allowlistSeat: "read_only" },
      Lia: { ...entry, allowlistExpiresAt: null },
      Rio: { session: "member" },
      Bea: { ...entry, blocked: true },
      Old: { ...entry, allowlistExpiresAt: new Date(T0.getTime() - 1) },
    });
    await seed(other?.id ?? 0, { Zed: { session: "officer" } });
    const access = await requireWorkspace(
      db,
      "ogs",
      { get: (n) => (n === SESSION_COOKIE ? { value: tokens.Ana ?? "" } : undefined) },
      T0,
    );
    if (!access.ok) throw new Error("no access");
    const people = await whoCanOpen(db, access, T0);
    expect(people.map(({ id: _, ...p }) => p)).toEqual([
      { name: "Ana", officer: true, until: null, entry: false },
      { name: "Lia", officer: true, until: null, entry: true },
      { name: "Wren", officer: false, until, entry: true },
      { name: "Ivo", officer: false, until, entry: true },
    ]);
  });
});

describe("the R5's own link (issue 621)", () => {
  it("an officer's own link to the roster's R5 waits until another officer approves it", async () => {
    const { as } = await r5Desk();
    const ana = await as("Ana");
    expect(await linkPlayer(db, ana, 101, T0)).toMatchObject({
      player: { uid: 101, pending: true },
    });
    // To review: another officer sees the claim; its own officer does not (they cannot approve it).
    expect(await linkReviews(db, ana)).toEqual([]);
    expect((await linkReviews(db, await as("Rio"))).map((l) => l.userId)).toEqual([ana.user.id]);
    expect(await isR5(db, ana)).toBe(false);
    const claim = { userId: ana.user.id, uid: 101 };
    expect(await decideLink(db, ana, claim, "approve")).toBe("none");
    expect(await isR5(db, ana)).toBe(false);
    expect(await decideLink(db, await as("Rio"), claim, "approve")).toBe("ok");
    expect(await isR5(db, ana)).toBe(true);
  });

  it("counts an R5 link only when another officer approved it", async () => {
    const { as } = await r5Desk();
    const [ana, rio] = [await as("Ana"), await as("Rio")];
    const link = (by: number | null) =>
      db
        .update(workspaceUsers)
        .set({ playerUid: 101, playerLink: "approved", playerLinkBy: by })
        .where(eq(workspaceUsers.id, ana.user.id));
    // A link approved before the approver was recorded, then one the officer approved themself.
    await link(null);
    expect(await r5Standing(db, ana)).toBe("unconfirmed");
    await link(ana.user.id);
    expect(await isR5(db, ana)).toBe(false);
    await link(rio.user.id);
    expect(await isR5(db, ana)).toBe(true);
  });

  it("keeps an officer's board claim on the roster's R5 pending, with no approver", async () => {
    const { board } = await r5Desk();
    const ana = await board("Ana");
    expect(await claimPlayer(db, ana, 101, T0)).toEqual({ state: "pending" });
    expect(await ownLink(db, ana.workspaceId, ana.userId)).toEqual({
      uid: 101,
      state: "pending",
      by: null,
    });
  });

  it("restores nothing on an Undo after /admin added the person again and removed them", async () => {
    const { as } = await r5Desk();
    const ana = await as("Ana");
    const until = new Date(T0.getTime() + 7 * DAY);
    await seed(ana.workspaceId, { Wren: { allowlisted: true, allowlistExpiresAt: until } });
    const [wren] = await db
      .select()
      .from(workspaceUsers)
      .where(eq(workspaceUsers.displayName, "Wren"));
    const input = { user: wren?.id ?? 0, requestId: "remove-wren" };
    expect(await changeDeskEntry(db, ana, input, T0)).toBe(true);
    await allowUser(db, ana.workspaceId, wren?.discordUserId ?? "", until, "admin");
    await endAllowlistEntry(db, ana.workspaceId, wren?.discordUserId ?? "", false);
    expect(await changeDeskEntry(db, ana, { ...input, undo: true }, T0)).toBe(false);
    const [after] = await db.select().from(workspaceUsers).where(eq(workspaceUsers.id, input.user));
    expect(after?.allowlisted).toBe(false);
  });
});
