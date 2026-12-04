// Every view reachable on a phone, and the desk's 404 (issue 908): the view switch wraps instead of scrolling,
// the Members tab says how many /join requests wait, and a wrong link under /w/[slug] lands inside the desk
// frame. Invented names.
import { createElement, isValidElement, type ReactNode, Suspense } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import type { WorkspaceAccess } from "@/lib/private/access";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { NO_WAITING, requestsCount } from "@/lib/private/import-view";
import { workspaces } from "@/lib/schema";
import { joinRequests } from "@/lib/schema-discord";
import type { Feature } from "@/lib/workspace-features";

import { Tabs } from "./DeskNav";
import { SignedInFrame } from "./Frame";
import { ViewSwitch } from "./MembersHead";

const t = WORKSPACE_DICTIONARIES.en;
const on = new Set<Feature>(["insights", "recruit_check", "discord_join"]);

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "x-pathname": held.path }),
}));
vi.mock("../../not-found", () => ({ default: () => "public-404" }));
vi.mock("@/lib/env", () => ({ getEnv: () => ({ CRON_SECRET: "x" }) }));
vi.mock("@/lib/page", () => ({
  withPageDb: async (fn: (db: Db) => unknown) => fn(null as unknown as Db),
}));
vi.mock("./desk-workspace", async (original) => ({
  ...(await original<typeof import("./desk-workspace")>()),
  deskDefaultLanguage: async () => null,
}));
const held = vi.hoisted(() => ({ ok: false, path: "/w/ogs/nowhere", asked: 0 }));
const OFFICER = {
  ok: true,
  slug: "ogs",
  user: { id: 1, displayName: "Wren" },
  features: { on: new Set() },
  alliance: null,
  purgeAfter: null,
  readOnly: false,
};
vi.mock("@/lib/private/access", async (original) => ({
  ...(await original<typeof import("@/lib/private/access")>()),
  requireWorkspace: async () => {
    held.asked += 1;
    return held.ok ? OFFICER : { ok: false };
  },
}));

describe("ViewSwitch", () => {
  it("wraps to a second row and keeps Requests in it, with no sideways scroll", () => {
    const html = renderToStaticMarkup(
      createElement(ViewSwitch, { slug: "ogs", open: "current", on, t }),
    );
    expect(html).toContain("flex-wrap");
    expect(html).not.toContain("overflow-x-auto");
    expect(html).toContain('href="/w/ogs/requests"');
  });
});

describe("Tabs", () => {
  const tabs = (requests: number) =>
    renderToStaticMarkup(
      createElement(Tabs, {
        t,
        slug: "ogs",
        current: "members",
        waiting: { ...NO_WAITING, requests },
        on,
      }),
    );

  it("shows the pending requests on the Members tab, and nothing when there are none", () => {
    expect(tabs(3)).toContain("3 requests waiting");
    expect(tabs(0)).not.toContain("requests waiting");
  });
});

describe("requestsCount", () => {
  let db: Db;
  beforeAll(async () => {
    db = await openTestDb();
  });
  beforeEach(async () => {
    await truncateAll(db);
  });
  const NOW = new Date("2026-11-28T12:00:00Z");

  it("counts the workspace's requests younger than 7 days, and none while the switch is off", async () => {
    const made = await db
      .insert(workspaces)
      .values([
        { unionId: 1, slug: "ogs", discordGuildId: "1", leaderRoleIds: ["2"] },
        { unionId: 2, slug: "other", discordGuildId: "3", leaderRoleIds: ["4"] },
      ])
      .returning({ id: workspaces.id });
    const [ogs = 0, other = 0] = made.map((w) => w.id);
    const ask = (workspaceId: number, user: string, at: Date) =>
      db.insert(joinRequests).values({
        workspaceId,
        discordUserId: user,
        discordName: user,
        typed: "Wren",
        createdAt: at,
      });
    await ask(ogs, "a", new Date("2026-11-27T12:00:00Z"));
    await ask(ogs, "b", new Date("2026-11-10T12:00:00Z"));
    await ask(other, "c", new Date("2026-11-27T12:00:00Z"));
    const access = (workspaceId: number, features: Feature[]) =>
      ({ workspaceId, features: { on: new Set(features) } }) as unknown as WorkspaceAccess;
    expect(await requestsCount(db, access(ogs, ["discord_join"]), NOW)).toBe(1);
    expect(await requestsCount(db, access(ogs, []), NOW)).toBe(0);
  });
});

/** The read status bar's place in a frame: what its slot renders (null when left out), without rendering the rest. */
function statusBar(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(statusBar).find((n) => n !== undefined);
  if (!isValidElement<{ children?: ReactNode }>(node)) return undefined;
  if (typeof node.type === "function" && node.type.name === "ReadStatusSlot")
    return (node.type as (p: unknown) => ReactNode)(node.props);
  return statusBar(node.props.children);
}

describe("the desk's not-found page", () => {
  beforeEach(() => {
    held.path = "/w/ogs/nowhere";
    held.asked = 0;
  });

  it("reads no waiting counts and no read status (issue 1204: Next renders it with every desk page)", async () => {
    held.ok = true;
    const { default: DeskNotFound } = await import("../w/[slug]/not-found");
    const page = await DeskNotFound();
    expect(page.props.waiting).toEqual(NO_WAITING);
    expect(statusBar(SignedInFrame(page.props))).toBeNull();
    // The frame keeps the bar elsewhere: the same frame on a page streams it in its Suspense boundary.
    const onPage = { ...page.props, readStatus: undefined };
    expect((statusBar(SignedInFrame(onPage)) as { type: unknown }).type).toBe(Suspense);
  });

  it("asks no access on the board's own pages, and still does on a wrong link under the board", async () => {
    held.ok = true;
    const { default: DeskNotFound } = await import("../w/[slug]/not-found");
    for (const path of ["/w/ogs/board", "/w/ogs/board/me"]) {
      held.path = path;
      expect((await DeskNotFound()).type()).toBe("public-404");
    }
    expect(held.asked).toBe(0);
    held.path = "/w/ogs/board/nowhere";
    expect((await DeskNotFound()).type).toBe(SignedInFrame);
    expect(held.asked).toBe(1);
  });

  it("renders inside the desk frame with a link back to Home for an officer", async () => {
    held.ok = true;
    const { default: DeskNotFound } = await import("../w/[slug]/not-found");
    const page = await DeskNotFound();
    expect(page.type).toBe(SignedInFrame);
    const html = renderToStaticMarkup(page.props.children);
    expect(html).toContain('href="/w/ogs"');
    expect(html).toContain(t["desk.notFound.home"]);
  });

  it("is the public 404 for anyone without desk access", async () => {
    held.ok = false;
    const { default: DeskNotFound } = await import("../w/[slug]/not-found");
    expect((await DeskNotFound()).type()).toBe("public-404");
  });
});
