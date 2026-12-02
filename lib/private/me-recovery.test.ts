// A member's own page (D142): "Back to …% of your might before KvK" and "Your last KvK" count from the newest
// KvK, never from an Origin of the Curse (#806); "Your last KvK" is D173's gain for their own uid only, with
// its tracker times, and not known while the gains are paused (issue 1035). The head (issue 914) shows only
// the link's own uid, its photo and figures. PGlite, invented values only.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import {
  allianceSnapshots,
  dailyReads,
  dailyRosters,
  events,
  memberSnapshots,
  snapshots,
} from "../schema";
import type { MeAccess } from "./access";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { meView, ownPhoto } from "./me";

const OURS = 67111177;
const WREN = 101;
const FINCH = 102;
// Sunday 2026-12-06, 12:00 ST: the day after Origin of the Curse.
const NOW = new Date("2026-12-06T14:00:00Z");
const t = WORKSPACE_DICTIONARIES.en;

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => truncateAll(db));

/** A scheduled event at `at` whose Start read Wren with `power` and 1M kills, and its End `kills`; Finch, in
 * the same alliance, gained 5,555,000 and lost 444,000 might. Tracker times: a minute before and after `at`. */
async function event(name: string, at: string, power: number, kills: number) {
  const [row] = await db
    .insert(events)
    .values({
      name,
      eventAtUtc: new Date(at),
      allianceIds: [OURS],
      beforeAt: new Date(at),
      afterAt: new Date(at),
    })
    .returning({ id: events.id });
  for (const [phase, wren, finch, tracked] of [
    ["before", { power, kills: 1_000_000 }, { power: 3_000_000, kills: 1_000_000 }, -60_000],
    ["after", { power, kills }, { power: 2_556_000, kills: 6_555_000 }, 60_000],
  ] as const) {
    const [snap] = await db
      .insert(snapshots)
      .values({ eventId: row?.id ?? 0, phase, startedAt: NOW, status: "complete" })
      .returning({ id: snapshots.id });
    const [alliance] = await db
      .insert(allianceSnapshots)
      .values({
        snapshotId: snap?.id ?? 0,
        unionId: OURS,
        source: "v1",
        isFresh: true,
        sourceUpdatedAt: new Date(Date.parse(at) + tracked),
      })
      .returning({ id: allianceSnapshots.id });
    await db.insert(memberSnapshots).values([
      { allianceSnapshotId: alliance?.id ?? 0, uid: WREN, name: "Wren", ...wren },
      { allianceSnapshotId: alliance?.id ?? 0, uid: FINCH, name: "Finch", ...finch },
    ]);
  }
}

const ME = { workspaceId: 1, unionId: OURS, uid: WREN } as unknown as MeAccess;

/** Wren's page at NOW, with one daily read on Sunday (might 900K) whose data is from 11:30 ST. */
async function ownView(paused = false) {
  await db.insert(dailyReads).values({ day: "2026-12-06", startedAt: NOW, status: "complete" });
  await db.insert(dailyRosters).values({
    readDay: "2026-12-06",
    unionId: OURS,
    memberCount: 2,
    isFresh: true,
    memberUids: [WREN, FINCH],
    memberNames: ["Wren", "Finch"],
    memberPower: [900_000, 2_556_000],
    memberKills: [0, 0],
    rawJson: {
      members: [
        { uid: WREN, active: 120 },
        { uid: FINCH, active: 777 },
      ],
    },
    sourceUpdatedAt: new Date("2026-12-06T13:30:00Z"),
  });
  return meView(db, ME, {
    now: NOW,
    zone: "Etc/GMT+2",
    endRead: "14:00",
    language: "en",
    t,
    paused,
    range: 30,
  });
}

/** Wren's "Your progress". */
async function progress(paused = false) {
  const view = await ownView(paused);
  return view.left ? null : view.progress;
}

describe("a member's KvK lines skip Origin of the Curse (#806)", () => {
  it("measures recovery against the KvK before an Origin of the Curse, not the Origin of the Curse", async () => {
    await event("Saturday Event 2026-11-28", "2026-11-28T14:00:00Z", 1_000_000, 1_000_000);
    await event("Origin of the Curse 2026-12-05", "2026-12-05T02:10:00Z", 2_000_000, 1_000_000);

    expect((await progress())?.kvk).toMatch(/^Back to 90% of your might before KvK \(.*28.*\)\.$/);
  });

  it("thanks for the KvK's kills when a newer Origin of the Curse also gained kills", async () => {
    await event("Saturday Event 2026-11-28", "2026-11-28T14:00:00Z", 1_000_000, 1_700_000);
    await event("Origin of the Curse 2026-12-05", "2026-12-05T02:10:00Z", 1_000_000, 1_300_000);

    const last = (await progress())?.last;
    expect(last?.thanks).toBe("Thanks for the kills you gained.");
    expect(last?.line).toMatch(/^Your last KvK \(.*28.*\): kills gained 700K, might change 0\.$/);
    // The rows' own tracker times, in server time (UTC−2 here).
    expect(last?.tracker).toBe("Tracker data: 11:59 to 12:01 ST");
  });

  it("shows only the member's own figures, never another member's (D142, D75)", async () => {
    await event("Saturday Event 2026-11-28", "2026-11-28T14:00:00Z", 1_000_000, 1_700_000);

    const text = JSON.stringify((await progress())?.last);
    // Finch's gain (5.6M) and might change (−444K), and their name, never reach Wren's page.
    expect(text).not.toMatch(/5\.6M|5,555|444|Finch/);
  });

  it("says the kills are not known while D173's gains are paused, and keeps the might", async () => {
    await event("Saturday Event 2026-11-28", "2026-11-28T14:00:00Z", 1_000_000, 1_700_000);

    const last = (await progress(true))?.last;
    expect(last?.thanks).toBeNull();
    expect(last?.line).toMatch(/: kills gained not known, might change 0\.$/);
  });
});

describe("a member's own head (issue 914, D142)", () => {
  it("shows only the link's own uid, with its own photo, figures and tracker time", async () => {
    // Finch has a photo and the larger figures; Wren, the link's player, has no photo.
    await event("Saturday Event 2026-11-28", "2026-11-28T14:00:00Z", 1_000_000, 1_700_000);
    await db
      .update(memberSnapshots)
      .set({ avatarUrl: "https://avatar.invalid/finch.png" })
      .where(eq(memberSnapshots.uid, FINCH));

    const view = await ownView();
    expect(view.left ? null : view.head).toEqual({
      uid: WREN,
      might: "900K",
      kills: "0",
      quests: "120",
      // Server time (UTC−2 here); the date's space is a no-break one.
      asOf: expect.stringMatching(/^As of Dec\s6, 11:30 ST$/u),
    });
    expect(await ownPhoto(db, ME)).toEqual({ hasAvatar: false, frameId: null });
    expect(JSON.stringify(view)).not.toMatch(/2\.56M|777|Finch|102/);
  });
});
