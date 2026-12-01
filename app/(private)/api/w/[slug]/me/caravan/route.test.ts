// A member's ask for a caravan role (issue 1130, D179): only an approved link asks or withdraws, for its own
// uid; officers see only their own workspace's asks; a seat clears the ask, standby does not. Invented
// workspaces, members and days only.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import { T0 } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import { createEntry, editEntry } from "@/lib/private/calendar";
import type { FieldChange } from "@/lib/private/calendar-model";
import { caravanAskList } from "@/lib/private/caravan-asks";
import { caravanAsks, workspaces } from "@/lib/schema";

import { ID, selfReportWorld } from "../facts/self-report.test-helpers";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));

const ZONE = "Etc/GMT+2";

let db: Db;
const world = selfReportWorld();
const { caravan, rook } = world;

beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await world.setUp(db);
  holder.ctx = testContext(db).ctx;
});

const listed = async () =>
  (await caravanAskList(db, await rook(), ZONE)).map((a) => [a.uid, a.role]);

describe("a member's caravan ask (issue 1130)", () => {
  it("asks and withdraws for the member's own link's uid only, and refuses a body that names a uid", async () => {
    expect(
      (await caravan("alpha:Ana Invented", { action: "ask", role: "vip", uid: 102 })).status,
    ).toBe(400);
    expect((await caravan("alpha:Bobby", { action: "ask", role: "coach" })).status).toBe(403);
    const asked = await caravan("alpha:Ana Invented", { action: "ask", role: "vip" });
    expect([asked.status, asked.body.ask]).toEqual([200, { role: "vip", day: "2026-11-07" }]);
    expect(await listed()).toEqual([[101, "vip"]]);
    const gone = await caravan("alpha:Ana Invented", { action: "withdraw" });
    expect([gone.status, gone.body.ask]).toEqual([200, null]);
    expect(await listed()).toEqual([]);
  });

  it("never shows an ask from another workspace", async () => {
    const [bravo] = await db.select().from(workspaces).where(eq(workspaces.slug, "bravo"));
    await db
      .insert(caravanAsks)
      .values({ workspaceId: bravo?.id ?? 0, uid: 101, role: "coach", askedAt: T0 });
    expect(await listed()).toEqual([]);
  });

  it("clears the ask when an officer seats the member, and keeps it on standby", async () => {
    await caravan("alpha:Ana Invented", { action: "ask", role: "either" });
    const access = await rook();
    const base = { day: "2026-11-09", minute: 1080, notes: null, link: null, forMembers: false };
    const made = await createEntry(
      db,
      access,
      { ...base, kind: "caravan", notice: null, weekly: false },
      ID(9),
    );
    const entry = made.ok ? made.id : 0;
    const edit = (change: object) =>
      editEntry(db, access, { entry, week: "2026-11-09", changes: [change as FieldChange] }, T0);
    expect(await edit({ field: "standby", value: [{ uid: 101 }], version: 0 })).toEqual({
      ok: true,
    });
    expect(await listed()).toEqual([[101, "either"]]);
    expect(await edit({ field: "coach", value: { uid: 101 }, version: 0 })).toEqual({ ok: true });
    expect(await listed()).toEqual([]);
  });
});
