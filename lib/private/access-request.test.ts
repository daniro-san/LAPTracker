// "Request a Desk" (D130, issue 453): the name is matched against the alliance's newest roster for the owner
// (rank and date kept, nothing else), never blocking; a few a day per address; an alliance with a workspace is
// told so; once approved, the request's own status secret opens the invite; at most 30 a day for the whole site,
// and one never answered is deleted after 30 days (issue 500); one request per alliance at a time, and a link
// can pick the alliance (issue 1244). Invented names only.
import { isNull } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { T0 } from "../collector.test-helpers";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { createInvite, decideRequest, KEEP_MS, purgeOldInvites } from "../repo/alliance-invites";
import { currentCount } from "../repo/auth-attempts";
import { dailyReads, dailyRosters, workspaces } from "../schema";
import { accessRequests } from "../schema-invites";
import {
  continueRequest,
  PER_IP_DAY,
  pickedAlliance,
  requestView,
  SITE_DAY,
  SITE_KEY,
  submitRequest,
} from "./access-request";
import { inviteFrom } from "./invite";
import { WACK } from "./invite.test-helpers";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
});

/** WACK's daily roster: one R4 with a title; x, y and online present, as the tracker sends them. */
async function seedWackRoster() {
  await db.insert(dailyReads).values({ day: "2026-11-19", startedAt: T0, status: "complete" });
  await db.insert(dailyRosters).values({
    readDay: "2026-11-19",
    unionId: WACK,
    memberCount: 1,
    sourceUpdatedAt: new Date("2026-11-19T21:30:00Z"),
    isFresh: true,
    memberUids: [501],
    memberNames: ["Vellamo Rook"],
    memberPower: [5_000_000],
    memberKills: [100],
    rawJson: {
      members: [
        {
          uid: 501,
          rank_code: 104,
          rank_label: "R4 · Recruiter",
          x: 98765,
          y: 54321,
          online: true,
        },
      ],
    },
  });
}

const ask = (name: string, ip = "203.0.113.20", now = T0) =>
  submitRequest(db, { union_id: WACK, name, role: "r4" }, ip, now);

/** Every waiting request approved, so the alliance may ask again (issue 1244): for the tests that count. */
const approveAll = () =>
  db
    .update(accessRequests)
    .set({ decision: "approved", decidedAt: T0 })
    .where(isNull(accessRequests.decision));

/** `ask`, then the request approved, so the next one for the same alliance is not held back. */
const askAndApprove = async (name: string, ip?: string) => {
  const sent = await ask(name, ip);
  await approveAll();
  return sent;
};

describe("Request a Desk (D130)", () => {
  it("keeps what the roster says of the name, and only that; an unknown name still goes through", async () => {
    await seedWackRoster();
    const found = await askAndApprove("vellamo rook");
    expect(found).toMatchObject({ ok: true, match: "found" });
    const missing = await ask("Nobody Here");
    expect(missing).toMatchObject({ ok: true, match: "not_found" });
    const rows = await db.select().from(accessRequests);
    expect(
      rows.map((r) => [r.rosterMatch, r.rosterRank, r.rosterSeenAt?.toISOString() ?? null]),
    ).toEqual([
      ["found", "R4 · Recruiter", "2026-11-19T21:30:00.000Z"],
      ["not_found", null, null],
    ]);
    expect(JSON.stringify(rows)).not.toMatch(/98765|54321|online/);
  });

  it("takes a few a day from one address, and none for an alliance that has a workspace", async () => {
    for (let i = 0; i < PER_IP_DAY; i++) expect((await askAndApprove(`Name ${i}`)).ok).toBe(true);
    expect(await ask("One more")).toEqual({ ok: false, code: "rate_limited" });
    expect((await askAndApprove("Other address", "203.0.113.21")).ok).toBe(true);
    await createInvite(db, WACK, T0);
    await db.insert(workspaces).values({
      unionId: WACK,
      slug: "wack",
      discordGuildId: "700000000000000101",
      leaderRoleIds: [],
    });
    expect(await ask("Late", "203.0.113.22")).toEqual({ ok: false, code: "has_desk" });
  });

  it("refuses an alliance neither the board nor a daily roster knows, and stores nothing (D133)", async () => {
    const sent = await submitRequest(
      db,
      { union_id: 67199999, name: "Ilsa Marr", role: "r5" },
      "203.0.113.20",
      T0,
    );
    expect(sent).toEqual({ ok: false, code: "unknown_alliance" });
    expect(await db.select().from(accessRequests)).toEqual([]);
  });

  it("does not count an address's refused requests toward the site's daily limit", async () => {
    for (let i = 0; i < PER_IP_DAY + 3; i++) await askAndApprove(`Name ${i}`);
    expect(await currentCount(db, SITE_KEY, 24 * 60 * 60_000, T0)).toBe(PER_IP_DAY);
  });

  it("shows the requester its answer, and once approved its status secret opens the invite", async () => {
    const sent = await ask("Vellamo Rook");
    if (!sent.ok) throw new Error("refused");
    expect(await requestView(db, sent.credential)).toMatchObject({ state: "waiting" });
    expect(await continueRequest(db, sent.credential, T0)).toBeNull();
    const [row] = await db.select().from(accessRequests);
    const invite = await createInvite(db, WACK, T0);
    await decideRequest(db, row?.id ?? 0, { decision: "approved", inviteId: invite.id }, T0);
    expect(await requestView(db, sent.credential)).toMatchObject({ state: "approved" });
    const cookie = await continueRequest(db, sent.credential, T0);
    const value = cookie?.split(";")[0]?.split("=")[1];
    expect((await inviteFrom(db, value))?.id).toBe(invite.id);
  });

  it("takes at most 30 requests a day for the whole site", async () => {
    for (let i = 0; i < SITE_DAY; i++) {
      const sent = await askAndApprove(
        `Name ${i}`,
        `203.0.113.${100 + Math.floor(i / PER_IP_DAY)}`,
      );
      expect(sent.ok).toBe(true);
    }
    expect(await ask("One more", "198.51.100.1")).toEqual({ ok: false, code: "rate_limited" });
    expect(await db.select().from(accessRequests)).toHaveLength(SITE_DAY);
  });

  it("deletes a request never answered 30 days after it was sent", async () => {
    await ask("Vellamo Rook");
    await purgeOldInvites(db, new Date(T0.getTime() + KEEP_MS - 1));
    expect(await db.select().from(accessRequests)).toHaveLength(1);
    await purgeOldInvites(db, new Date(T0.getTime() + KEEP_MS + 1));
    expect(await db.select().from(accessRequests)).toEqual([]);
  });
  it("holds a new request for an alliance while one waits or was declined in the last 30 days (issue 1244)", async () => {
    await ask("Vellamo Rook");
    expect(await ask("Ilsa Marr", "203.0.113.21")).toEqual({ ok: false, code: "pending" });
    const [row] = await db.select().from(accessRequests);
    await decideRequest(db, row?.id ?? 0, { decision: "declined", reason: null }, T0);
    expect(await ask("Ilsa Marr", "203.0.113.22")).toEqual({ ok: false, code: "pending" });
    expect(await currentCount(db, SITE_KEY, 24 * 60 * 60_000, T0)).toBe(1);
    const later = new Date(T0.getTime() + KEEP_MS + 1);
    expect((await ask("Ilsa Marr", "203.0.113.23", later)).ok).toBe(true);
  });

  it("lets an alliance ask again once its request was approved (issue 1244)", async () => {
    expect((await askAndApprove("Vellamo Rook")).ok).toBe(true);
    expect((await ask("Ilsa Marr", "203.0.113.21")).ok).toBe(true);
  });

  it("picks the alliance a link names only when the form lists it (issue 1244)", () => {
    const choices = [{ unionId: 7 }, { unionId: WACK }];
    expect(pickedAlliance(String(WACK), choices)).toBe(WACK);
    expect(pickedAlliance([String(WACK), "7"], choices)).toBe(WACK);
    expect(pickedAlliance("67199999", choices)).toBeUndefined();
    expect(pickedAlliance("7abc", choices)).toBeUndefined();
    expect(pickedAlliance(undefined, choices)).toBeUndefined();
  });
});
