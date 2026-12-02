// Issue 218: every /admin page checks the session before it reads the database.
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { prerender } from "react-dom/static";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminShell } from "@/app/_ui/admin/AdminShell";
import { adminToken } from "@/lib/admin-session";
import type { AppContext } from "@/lib/app-context";
import { TEST_ENV, testContext } from "@/lib/app-context.test-helpers";
import { T0 } from "@/lib/collector.test-helpers";
import { adminCopy } from "@/lib/copy-admin";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import type { Env } from "@/lib/env";
import { textOf } from "@/lib/html.test-helpers";
import { ownerTodo } from "@/lib/patch-notes";
import { appErrors, workspaces } from "@/lib/schema";
import { feedback } from "@/lib/schema-feedback";
import { accessRequests } from "@/lib/schema-invites";

const holder = vi.hoisted(() => ({
  ctx: null as AppContext | null,
  env: null as Env | null,
  cookie: undefined as string | undefined,
}));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  getEnv: () => holder.env,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "lap_admin" && holder.cookie !== undefined ? { value: holder.cookie } : undefined,
  }),
  headers: async () => new Headers(),
}));
// withPageDb closes the request's connection in `after` (D141, 2026-11-21), which needs a Next request.
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  // The PIN card's router, for its refresh after a sign-in.
  useRouter: () => ({ refresh: () => undefined }),
}));

const { default: AdminPage } = await import("./page");
const { default: RunsPage } = await import("./runs/page");
const { default: ErrorsPage } = await import("./errors/page");
const { default: FeedbackPage } = await import("./feedback/page");
const { default: RunPage } = await import("./runs/[id]/page");
const { default: DailyRunPage } = await import("./runs/daily/[day]/page");
const { default: ChangesPage } = await import("./changes/page");

const run = (id: string) => RunPage({ params: Promise.resolve({ id }) });
/** The page as the browser gets it. */
async function html(page: ReactNode): Promise<string> {
  const { prelude } = await prerender(page);
  return new Response(prelude).text();
}
const openDb = vi.fn(() => {
  throw new Error("database opened");
});

beforeEach(() => {
  vi.clearAllMocks();
  holder.env = TEST_ENV;
  holder.cookie = undefined;
  holder.ctx = { ...testContext(null as never).ctx, openDb };
});

describe("/admin pages, locked", () => {
  it.each([
    ["/admin", () => AdminPage()],
    ["/admin/runs", () => RunsPage({ searchParams: Promise.resolve({}) })],
    ["/admin/errors", () => ErrorsPage({ searchParams: Promise.resolve({}) })],
    ["/admin/feedback", () => FeedbackPage({ searchParams: Promise.resolve({}) })],
    ["/admin/runs/1", () => run("1")],
    [
      "/admin/runs/daily/2026-11-12",
      () => DailyRunPage({ params: Promise.resolve({ day: "2026-11-12" }) }),
    ],
  ])("%s shows the PIN card, not the page, and opens no database connection", async (_, page) => {
    holder.cookie = "not-the-token";
    const shown = await html(await page());
    for (const part of [adminCopy.pin.label, adminCopy.pin.unlock]) expect(shown).toContain(part);
    // The nav and its Log out belong to the unlocked page.
    expect(shown).not.toContain(adminCopy.nav.logout);
    expect(openDb).not.toHaveBeenCalled();
  });

  it("/admin/runs/<unknown id> does not call notFound", async () => {
    await expect(run("999999")).resolves.toMatchObject({ type: AdminShell });
    expect(notFound).not.toHaveBeenCalled();
  });
});

describe("/admin pages, unlocked", () => {
  // Opening PGlite and migrating takes seconds and more under load: do it in a hook (hookTimeout),
  // not inside the test (testTimeout 10 s), as the route tests do (08zk).
  let db: Db;
  beforeAll(async () => {
    db = await openTestDb();
  });

  // The session check reads the clock itself: it runs at T0, the context's clock.
  afterEach(() => vi.useRealTimers());

  /** Signed in at T0, with amber: no member role yet, made a week before. */
  async function signedInWithAmber() {
    vi.useFakeTimers({ toFake: ["Date"], now: T0 });
    await truncateAll(db);
    holder.ctx = testContext(db).ctx;
    holder.cookie = adminToken(TEST_ENV, T0);
    await db.insert(workspaces).values({
      unionId: 101,
      slug: "amber",
      discordGuildId: "700000000000000101",
      leaderRoleIds: ["700000000000000201"],
      createdAt: new Date(T0.getTime() - 7 * 86_400_000),
    });
  }

  it("/admin's Activity shows each workspace's setup steps when PostHog has no totals (F12)", async () => {
    await signedInWithAmber();
    const shown = await html(await AdminPage());
    const activity = shown.slice(shown.indexOf(">Activity</h2>"));
    expect(shown).toContain(">Activity</h2>");
    expect(activity).toContain("No totals from PostHog right now: setup steps only.");
    for (const step of ['href="#w-amber"', "Created", "Member role", "First read", "not yet"])
      expect(activity).toContain(step);
  });

  it("/admin opens with what needs the owner, before Status, and the nav counts the last day's app errors (issue 585)", async () => {
    await signedInWithAmber();
    // Page errors under amber's address 23 h and 25 h ago (only the first is in the nav's 24 h); one
    // request waiting.
    const error = {
      route: "/w/[slug]/roll-call",
      message: "roll_call_conflict",
      workspaceSlug: "amber",
    };
    await db.insert(appErrors).values([
      { ...error, at: new Date(T0.getTime() - 23 * 3_600_000), digest: "d1a2" },
      { ...error, at: new Date(T0.getTime() - 25 * 3_600_000), digest: "e9f1" },
    ]);
    await db.insert(accessRequests).values({
      unionId: 910103,
      playerName: "Juniper Vale",
      claimedRole: "r4",
      rosterMatch: "found",
      statusHash: "hash-1",
      createdAt: T0,
    });

    const shown = await html(await AdminPage());
    const needs = shown.indexOf(">Needs you</h2>");
    expect(needs).toBeGreaterThan(0);
    expect(shown.indexOf(">Status</h2>")).toBeGreaterThan(needs);
    const section = shown.slice(needs, shown.indexOf(">Status</h2>"));
    for (const row of ["Access requests", "1 waiting", "1 in the last 24 h", "1 to set up"])
      expect(section).toContain(row);
    expect(section).toContain('href="/admin/errors"');
    // The nav's App errors count, read out in words.
    expect(shown).toContain(", 1 in the last 24 h");
    // The Alliances row's page errors open that workspace's errors, not its settings (F34).
    expect(shown).toContain('href="/admin/errors?w=amber"');
  });

  it("/admin's page index, under Needs you, links every section below it in page order (issue 915)", async () => {
    await signedInWithAmber();
    const shown = await html(await AdminPage());
    const head = shown.indexOf(">On this page</h2>");
    expect(head).toBeGreaterThan(shown.indexOf(">Needs you</h2>"));
    const index = shown.slice(head, shown.indexOf("</ol>", head));
    const ids = [...index.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(12);
    const at = ids.map((id) => shown.indexOf(`<h2 id="${id}"`));
    expect(at.every((i) => i > 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it("/admin/changes keeps the open to-dos in view and the done ones in a closed Done (n) fold (issue 915)", async () => {
    await signedInWithAmber();
    const shown = await html(await ChangesPage());
    const open = ownerTodo.find((x) => !x.done);
    const done = ownerTodo.filter((x) => x.done);
    const todo = shown.slice(shown.indexOf(">Your to-do</h2>"), shown.indexOf(">Releases</h2>"));
    const at = todo.indexOf("<details");
    const fold = todo.slice(at, todo.indexOf("</details>"));
    expect(fold).not.toMatch(/^<details[^>]* open/);
    expect(textOf(fold)).toContain(`Done (${done.length})`);
    for (const x of done) expect(textOf(fold)).toContain(x.text);
    if (open) expect(textOf(todo.slice(0, at))).toContain(open.text);
  });

  it("/admin/feedback lists what was sent, newest first, and a kind filter keeps only that kind (D157)", async () => {
    await signedInWithAmber();
    const sent = (kind: "idea" | "problem", text: string, hoursAgo: number) => ({
      area: "desk" as const,
      kind,
      text,
      path: "/w/amber/roll-call",
      language: "pt-BR",
      workspaceId: 1,
      tier: "member" as const,
      createdAt: new Date(T0.getTime() - hoursAgo * 3_600_000),
    });
    await db
      .insert(feedback)
      .values([sent("idea", "A month view, please", 2), sent("problem", "Send stays grey", 1)]);
    const all = await html(await FeedbackPage({ searchParams: Promise.resolve({}) }));
    expect(all).toContain(">Feedback</h1>");
    // Both are listed before their order is compared (indexOf is -1 for a missing one).
    expect(all).toContain("Send stays grey");
    expect(all).toContain("A month view, please");
    expect(all.indexOf("Send stays grey")).toBeLessThan(all.indexOf("A month view, please"));
    expect(all).toContain("/w/amber · desk · member · pt-BR");
    // Each kind filter keeps its own item and leaves out the other.
    const of = async (kind: string) =>
      html(await FeedbackPage({ searchParams: Promise.resolve({ kind }) }));
    const ideas = await of("idea");
    expect(ideas).toContain("A month view, please");
    expect(ideas).not.toContain("Send stays grey");
    const problems = await of("problem");
    expect(problems).toContain("Send stays grey");
    expect(problems).not.toContain("A month view, please");
  });

  it("/admin/runs/<unknown id> still calls notFound", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: T0 });
    holder.ctx = testContext(db).ctx;
    holder.cookie = adminToken(TEST_ENV, T0);
    await expect(run("999999")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalledOnce();
  });
});
