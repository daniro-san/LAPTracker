// `/events` (issue 899) lists only public events (`publicEvent`: no rehearsal, no admin-only round), newest
// first, each typed as a manual round, a KvK or an Origin of the Curse, and a future event with no reading marked
// upcoming. A KvK says where it was fought, as the owner set it (issue 941, D174).
import { beforeAll, describe, expect, it } from "vitest";

import { copy } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb } from "@/lib/db.test-helpers";
import { listEvents } from "@/lib/queries";
import { events } from "@/lib/schema";

import { eventIndexPage, kvkFought } from "./event-index";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});

const add = (name: string, iso: string, more: Partial<typeof events.$inferInsert> = {}) => {
  const at = new Date(iso);
  return db
    .insert(events)
    .values({ name, eventAtUtc: at, allianceIds: [1], beforeAt: at, afterAt: at, ...more });
};

describe("eventIndexPage over listEvents", () => {
  it("keeps the public events newest first, with their types, and leaves out rehearsals and admin-only rounds", async () => {
    await add("Saturday Event 2026-11-21", "2026-11-21T16:00:00Z");
    await add("Origin of the Curse 2026-12-05", "2026-12-05T02:10:00Z");
    await add("Saturday Event 2026-12-12", "2026-12-12T16:00:00Z");
    await add("Rehearsal", "2026-12-01T10:00:00Z", { isTest: true });
    await add("Dry run", "2026-11-25T10:00:00Z", { manual: true, visibility: "admin" });
    await add("Recount", "2026-11-23T10:00:00Z", { manual: true, visibility: "standalone" });

    // Now is Dec 6: only the Dec 12 KvK is still ahead, with no reading, so it alone is upcoming.
    const now = new Date("2026-12-06T12:00:00Z");
    const { rows, page, pages } = eventIndexPage(
      await listEvents(db),
      1,
      { SERVER_TZ: "Etc/GMT+2" },
      now,
    );

    expect(rows.map((e) => [e.name, e.kind, e.upcoming])).toEqual([
      ["Saturday Event 2026-12-12", "kvk", true],
      ["Origin of the Curse 2026-12-05", "originOfChaos", false],
      ["Recount", "manual", false],
      ["Saturday Event 2026-11-21", "kvk", false],
    ]);
    expect([page, pages]).toEqual([1, 1]);
  });

  it("says where each KvK was fought as the owner set it, never inferred, and nothing for an Origin of the Curse", async () => {
    // Invented servers: 324 and 326 beside ours.
    await add("Attack", "2026-11-28T16:00:00Z", { side: "attack", foughtOnServer: 324 });
    await add("Defence", "2026-11-14T16:00:00Z", { side: "defence" });
    await add("Blank", "2026-11-07T16:00:00Z");
    await add("Server only", "2026-10-31T16:00:00Z", { foughtOnServer: 326 });
    await add("Origin", "2027-01-02T02:10:00Z", { foughtOnServer: 326 });

    const cfg = { SERVER_TZ: "Etc/GMT+2" };
    const said = (await listEvents(db))
      .filter((e) => ["Attack", "Defence", "Blank", "Server only", "Origin"].includes(e.name))
      .map((e) => [e.name, kvkFought(e, cfg, copy)]);

    expect(said).toEqual([
      ["Origin", null],
      ["Attack", "KvK · Attack on server 324"],
      ["Defence", "KvK · Defence at home"],
      ["Blank", "KvK · Side not set"],
      ["Server only", "KvK · Side not set, server 326"],
    ]);
  });
});
