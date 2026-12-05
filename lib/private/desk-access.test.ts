// Alliance settings' "Who can open the desk" (issue 621's list, D181): who holds a desk session or an
// allowlist entry that still runs, each marked Officer or Read-only; members, blocked accounts, ended entries
// and another workspace's people are not listed.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { T0 } from "../collector.test-helpers";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { workspaces, workspaceUsers } from "../schema";
import { requireWorkspace } from "./access";
import { whoCanOpen } from "./desk-access";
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
