// D181: the read-only seat an allowlist entry gives, and issue 1004's Block. The seat passes the doors for a
// page's render and the listed reads only; a leadership role gives the officer's desk whatever the entry
// says; a changed seat ends the person's sessions; a blocked account is refused even with the role.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { T0 } from "../collector.test-helpers";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { endAllowlistEntry } from "../repo/allowlist-end";
import { allowUser, findWorkspaceBySlug, saveWorkspace } from "../repo/workspaces";
import { pageReader, requireBoard, requireWorkspace } from "./access";
import { jar, location, MEMBER_ID, MEMBER_ROLE, R4, signInWith } from "./sign-in.test-helpers";

let db: Db;
const signIn = (...args: Parameters<typeof signInWith> extends [Db, ...infer R] ? R : never) =>
  signInWith(db, ...args);
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  await saveWorkspace(db, {
    unionId: 67111155,
    slug: "ogs",
    discordGuildId: "400000000000000001",
    leaderRoleIds: [R4],
    memberRoleIds: [MEMBER_ROLE],
  });
});

const workspaceId = async (slug: string) => (await findWorkspaceBySlug(db, slug))?.id ?? 0;

describe("the read-only seat (D181)", () => {
  it("gives a read-only entry the read-only seat: pages and reads, no write; a leadership role wins (D181)", async () => {
    const until = new Date(T0.getTime() + 86_400_000);
    await allowUser(db, await workspaceId("ogs"), MEMBER_ID, until, "admin", "read_only");
    const { step, token } = await signIn("ogs", "member");
    expect(location(step)).toBe("/w/ogs");
    const asking = (asks: { method: string; path: string }) => ({ ...jar(token), asks });
    expect(await requireWorkspace(db, "ogs", pageReader(jar(token)), T0)).toMatchObject({
      ok: true,
      readOnly: true,
    });
    const read = asking({ method: "GET", path: "/api/w/ogs/activity" });
    expect(await requireWorkspace(db, "ogs", read, T0)).toMatchObject({ ok: true });
    const refused = { status: 403, code: "read_only" };
    const write = asking({ method: "POST", path: "/api/w/ogs/calendar" });
    await expect(requireWorkspace(db, "ogs", write, T0)).rejects.toMatchObject(refused);
    // An export is refused although it is a GET (owner, 2026-11-29); a reader that says nothing is a write.
    const card = asking({ method: "GET", path: "/api/w/ogs/insights/debrief/card" });
    await expect(requireWorkspace(db, "ogs", card, T0)).rejects.toMatchObject(refused);
    await expect(requireWorkspace(db, "ogs", jar(token), T0)).rejects.toMatchObject(refused);
    await expect(requireBoard(db, "ogs", jar(token), T0)).rejects.toMatchObject(refused);
    const promoted = await signIn("ogs", "promoted", T0, {}, { session: token ?? "" });
    expect(await requireWorkspace(db, "ogs", jar(promoted.token), T0)).toMatchObject({
      ok: true,
      readOnly: false,
    });
  });

  it("ends the person's sessions when /admin changes the seat; a date moved alone keeps it (D181)", async () => {
    const id = await workspaceId("ogs");
    const until = new Date(T0.getTime() + 86_400_000);
    await allowUser(db, id, MEMBER_ID, until, "admin", "read_only");
    const { token } = await signIn("ogs", "member");
    // Moving the date with no seat keeps the read-only seat and its session (security review, 2026-12-03).
    await allowUser(db, id, MEMBER_ID, new Date(T0.getTime() + 2 * 86_400_000), "admin");
    expect(await requireWorkspace(db, "ogs", pageReader(jar(token)), T0)).toMatchObject({
      ok: true,
      readOnly: true,
    });
    await allowUser(db, id, MEMBER_ID, until, "admin", "officer");
    expect(await requireWorkspace(db, "ogs", pageReader(jar(token)), T0)).toEqual({
      ok: false,
      reason: "signed_out",
    });
  });

  it("refuses a blocked account even with a leadership role (issue 1004)", async () => {
    const id = await workspaceId("ogs");
    await allowUser(db, id, MEMBER_ID, new Date(T0.getTime() + 86_400_000), "admin");
    await endAllowlistEntry(db, id, MEMBER_ID, true);
    const { step, token } = await signIn("ogs", "promoted");
    expect(location(step)).toBe("/w/ogs/no-access?why=blocked");
    expect(token).toBeUndefined();
  });
});
