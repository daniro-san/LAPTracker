// The page render's door (issue 1188): one access check per request, keyed by the slug and the session.
// React's `cache` is replaced by what it does in a server render: one memo per request, keyed by the
// arguments; `request()` starts the next request. The door, the sessions and the database are real (PGlite).
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { createSession, sessionCookieName } from "@/lib/private/session";
import { workspaces, workspaceUsers } from "@/lib/schema";

const held = vi.hoisted(() => ({
  memo: new Map<string, unknown>(),
  cookies: new Map<string, string>(),
  db: null as unknown,
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache:
    <A extends unknown[], R>(fn: (...args: A) => R) =>
    (...args: A) => {
      const key = JSON.stringify(args);
      if (!held.memo.has(key)) held.memo.set(key, fn(...args));
      return held.memo.get(key) as R;
    },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = held.cookies.get(name);
      return value === undefined ? undefined : { value };
    },
  }),
}));
vi.mock("@/lib/page", () => ({ withPageDb: async (fn: (db: unknown) => unknown) => fn(held.db) }));
const door = vi.hoisted(() => ({ calls: 0 }));
vi.mock("@/lib/private/access", async (original) => {
  const real = await original<typeof import("@/lib/private/access")>();
  return {
    ...real,
    requireWorkspace: (...args: Parameters<typeof real.requireWorkspace>) => {
      door.calls += 1;
      return real.requireWorkspace(...args);
    },
  };
});

const { requireWorkspace } = await import("@/lib/private/access");
const { deskAccess } = await import("./desk-door");

let db: Db;
const request = (cookies: Record<string, string> = {}) => {
  held.memo = new Map();
  held.cookies = new Map(Object.entries(cookies));
};

/** A workspace and one session of it per tier asked; the tokens, by tier. */
async function workspace(slug: string, unionId: number, tiers: ("officer" | "read_only")[]) {
  const [ws] = await db
    .insert(workspaces)
    .values({ slug, unionId, discordGuildId: String(unionId), leaderRoleIds: ["1"] })
    .returning({ id: workspaces.id });
  const id = ws?.id ?? 0;
  const tokens: Partial<Record<"officer" | "read_only", string>> = {};
  for (const tier of tiers) {
    const [user] = await db
      .insert(workspaceUsers)
      .values({ workspaceId: id, discordUserId: `${slug}-${tier}`, displayName: tier })
      .returning({ id: workspaceUsers.id });
    tokens[tier] = (await createSession(db, id, user?.id ?? 0, new Date(), null, tier)).token;
  }
  return tokens;
}

let a: Awaited<ReturnType<typeof workspace>>;
let b: Awaited<ReturnType<typeof workspace>>;
beforeAll(async () => {
  db = await openTestDb();
  held.db = db;
});
beforeEach(async () => {
  await truncateAll(db);
  a = await workspace("aaa", 11, ["officer", "read_only"]);
  b = await workspace("bbb", 22, ["officer"]);
  door.calls = 0;
});

describe("the page render's door (issue 1188)", () => {
  it("checks access once per request for the page and the desk's not-found, and again on the next request", async () => {
    request({ [sessionCookieName("aaa")]: a.officer ?? "" });
    const [page, notFound] = await Promise.all([deskAccess("aaa"), deskAccess("aaa")]);
    expect(page).toMatchObject({ ok: true, slug: "aaa", readOnly: false });
    expect(notFound).toBe(page);
    expect(door.calls).toBe(1);
    request({ [sessionCookieName("aaa")]: a.officer ?? "" });
    await deskAccess("aaa");
    expect(door.calls).toBe(2);
  });

  it("never serves one workspace's session to another, nor a cached officer to another or no session", async () => {
    // One memo across every case below, wider than a request: only the key keeps them apart.
    request({ [sessionCookieName("aaa")]: a.officer ?? "" });
    expect(await deskAccess("aaa")).toMatchObject({ ok: true, slug: "aaa" });
    expect(await deskAccess("bbb")).toEqual({ ok: false, reason: "signed_out" });
    // A's token under B's cookie name: the session is A's, so B refuses it.
    held.cookies = new Map([[sessionCookieName("bbb"), a.officer ?? ""]]);
    expect(await deskAccess("bbb")).toEqual({ ok: false, reason: "other_workspace" });
    held.cookies = new Map([[sessionCookieName("bbb"), b.officer ?? ""]]);
    expect(await deskAccess("bbb")).toMatchObject({ ok: true, slug: "bbb" });
    // Signed out, and B's officer, at A: never A's cached officer.
    held.cookies = new Map();
    expect(await deskAccess("aaa")).toEqual({ ok: false, reason: "signed_out" });
    held.cookies = new Map([[sessionCookieName("aaa"), b.officer ?? ""]]);
    expect(await deskAccess("aaa")).toEqual({ ok: false, reason: "other_workspace" });
  });

  it("serves a read-only seat the page only: a write in the same request is still refused (D181)", async () => {
    const cookie = sessionCookieName("aaa");
    request({ [cookie]: a.read_only ?? "" });
    expect(await deskAccess("aaa")).toMatchObject({ ok: true, readOnly: true });
    const write = {
      get: (name: string) => (name === cookie ? { value: a.read_only ?? "" } : undefined),
      asks: { method: "POST", path: "/api/w/aaa/calendar" },
    };
    await expect(requireWorkspace(db, "aaa", write, new Date())).rejects.toMatchObject({
      status: 403,
      code: "read_only",
    });
    expect(await deskAccess("aaa")).toMatchObject({ ok: true, readOnly: true });
  });
});
