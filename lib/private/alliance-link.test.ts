// The alliance link (D177): only the current secret of the workspace's own link opens its page, a wrong
// link counts under the IP until it is refused, only a hash is stored, and the page reads the allow-list.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { findWorkspaceBySlug, recordSignIn, saveWorkspace } from "../repo/workspaces";
import { allianceLinks } from "../schema-board";
import { requireWorkspace, type WorkspaceAccess } from "./access";
import { changeAllianceLink, requireLink } from "./alliance-link";
import { linkView } from "./board";
import { boardWorkspace } from "./board.test-helpers";
import { createSession } from "./session";

const NOW = new Date("2026-11-16T12:00:00Z");
const IP = "203.0.113.9";

let db: Db;
let officer: WorkspaceAccess;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  ({ officer } = await boardWorkspace(db, NOW));
});

/** A new link for the officer's workspace: its secret, from the path the route answers. */
async function make(by = officer) {
  const done = await changeAllianceLink(db, by, { action: "make" }, NOW);
  if (!done.ok || !done.path) throw new Error("no link");
  return new URL(done.path, "https://x").searchParams.get("k") ?? "";
}

/** A second workspace's officer, for the cross-workspace check. */
async function rivalsOfficer() {
  await saveWorkspace(db, {
    unionId: 67111156,
    slug: "rivals",
    discordGuildId: "9",
    leaderRoleIds: ["8"],
    memberRoleIds: ["7"],
  });
  const ws = await findWorkspaceBySlug(db, "rivals");
  const userId = await recordSignIn(db, ws?.id ?? 0, "id-Kai", "Kai", NOW);
  const { token } = await createSession(db, ws?.id ?? 0, userId, NOW, null, "officer");
  const access = await requireWorkspace(db, "rivals", { get: () => ({ value: token }) }, NOW);
  if (!access.ok) throw new Error("no access");
  return access;
}

const opens = async (slug: string, secret: string, ip = IP) =>
  (await requireLink(db, slug, secret, ip, NOW)).ok;

describe("the alliance link", () => {
  it("opens with its secret and stores only a hash of it", async () => {
    const secret = await make();
    expect(await opens("ogs", secret)).toBe(true);
    const rows = JSON.stringify(await db.select().from(allianceLinks));
    expect(rows).not.toContain(secret);
  });

  it("stops at once when replaced or turned off", async () => {
    const old = await make();
    const current = await make();
    expect(await opens("ogs", old)).toBe(false);
    expect(await opens("ogs", current)).toBe(true);
    await changeAllianceLink(db, officer, { action: "off" }, NOW);
    expect(await opens("ogs", current)).toBe(false);
  });

  it("never opens another workspace with its secret", async () => {
    const ours = await make();
    const theirs = await make(await rivalsOfficer());
    expect(await opens("rivals", ours)).toBe(false);
    expect(await opens("ogs", theirs)).toBe(false);
    expect(await opens("rivals", theirs)).toBe(true);
  });

  it("refuses an IP after 5 wrong links, the right one too, for 15 minutes", async () => {
    const secret = await make();
    for (let i = 0; i < 5; i++) expect(await opens("ogs", "x".repeat(43))).toBe(false);
    expect(await requireLink(db, "ogs", secret, IP, NOW)).toEqual({
      ok: false,
      code: "rate_limited",
    });
    expect(await opens("ogs", secret, "198.51.100.1")).toBe(true);
    const later = new Date(NOW.getTime() + 15 * 60_000 + 1);
    expect((await requireLink(db, "ogs", secret, IP, later)).ok).toBe(true);
  });

  it("reads only the allow-list: the week's events and the notices, with no picture", async () => {
    const access = await requireLink(db, "ogs", await make(), IP, NOW);
    if (!access.ok) throw new Error("no access");
    const view = await linkView(db, access, "2026-11-16");
    expect(Object.keys(view).sort()).toEqual(["entries", "notices"]);
  });
});
