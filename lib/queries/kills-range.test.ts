import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { findBlockedKeys } from "./blocked-keys";
import { eventBetweenIds } from "./events";
import {
  killsRange,
  nearestUsable,
  pickRange,
  RANGE_PAGE,
  rangePage,
  rangeReads,
  type RangedMember,
} from "./kills-range";
import { memberMovers } from "./movers";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const at = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00Z`);

/** Members of one alliance at one reading: [uid, name, kills]. */
type Roster = [number, string, number | null][];

/** An event 12:00–14:00 with a Start, a 13:00 sample and an End; `rows` per phase and alliance (a missing
 * alliance has no row at that reading). */
async function seed(rows: Record<"before" | "sample" | "after", Record<number, Roster>>) {
  const [ev] = await db
    .insert(events)
    .values({
      name: "Saturday Event 2026-11-28",
      eventAtUtc: at("13:00"),
      allianceIds: [1, 2],
      beforeAt: at("12:00"),
      afterAt: at("14:00"),
    })
    .returning({ id: events.id });
  const eventId = (ev as { id: number }).id;
  for (const phase of ["before", "sample", "after"] as const) {
    const [snap] = await db
      .insert(snapshots)
      .values({
        eventId,
        phase,
        slotAt: phase === "sample" ? at("13:00") : null,
        startedAt: at(phase === "before" ? "12:00" : phase === "sample" ? "13:00" : "14:00"),
        status: "complete",
      })
      .returning({ id: snapshots.id });
    const snapshotId = (snap as { id: number }).id;
    for (const [union, roster] of Object.entries(rows[phase])) {
      const sample = phase === "sample";
      const [row] = await db
        .insert(allianceSnapshots)
        .values({
          snapshotId,
          unionId: Number(union),
          tag: `T${union}`,
          source: "v1",
          isFresh: true,
          ...(sample && {
            memberUids: roster.map((m) => m[0]),
            memberNames: roster.map((m) => m[1]),
            memberKills: roster.map((m) => m[2] ?? 0),
            memberX: roster.map(() => 7),
            memberY: roster.map(() => 9),
          }),
        })
        .returning({ id: allianceSnapshots.id });
      if (!sample && roster.length)
        await db.insert(memberSnapshots).values(
          roster.map(([uid, name, kills]) => ({
            allianceSnapshotId: (row as { id: number }).id,
            uid,
            name,
            kills,
          })),
        );
    }
  }
  return eventId;
}

async function readsOf(eventId: number, unionId?: number) {
  const reads = await rangeReads(db, eventId, unionId);
  if (!reads) throw new Error("not public");
  return reads;
}

const brief = (rows: RangedMember[]) => rows.map((m) => [m.place, m.name, m.unionId, m.kills]);

describe("killsRange", () => {
  it("ranks every read alliance's members by kills gained between two readings", async () => {
    const id = await seed({
      before: { 1: [[10, "Ann", 100]], 2: [[20, "Bo", 50]] },
      sample: { 1: [[10, "Ann", 130]], 2: [[20, "Bo", 90]] },
      after: { 1: [[10, "Ann", 200]], 2: [[20, "Bo", 95]] },
    });
    const [start, sample, end] = await readsOf(id);
    if (!start || !sample || !end) throw new Error("three readings");
    const r = await killsRange(db, id, sample, end);
    expect(brief(r.ranked)).toEqual([
      [1, "Ann", 1, 70],
      [2, "Bo", 2, 5],
    ]);
    expect(r.total).toBe(75);
    expect(r.alliances.map((a) => a.unionId)).toEqual([1, 2]);
    const one = await killsRange(db, id, start, sample, 2);
    expect(brief(one.ranked)).toEqual([[1, "Bo", 2, 40]]);
  });

  it("does not rank a member missing from one of the two readings", async () => {
    const id = await seed({
      before: { 1: [[10, "Ann", 100]] },
      sample: {
        1: [
          [10, "Ann", 110],
          [11, "Cy", 5],
        ],
      },
      after: { 1: [[10, "Ann", 120]] },
    });
    const [start, sample] = await readsOf(id, 1);
    if (!start || !sample) throw new Error("two readings");
    const r = await killsRange(db, id, start, sample, 1);
    expect(brief(r.ranked)).toEqual([[1, "Ann", 1, 10]]);
    expect(r.unpaired.map((m) => m.name)).toEqual(["Cy"]);
  });

  it("leaves out and lists an alliance not read at a chosen reading, and reports the slot as missing", async () => {
    const id = await seed({
      before: { 1: [[10, "Ann", 100]], 2: [[20, "Bo", 50]] },
      sample: { 1: [[10, "Ann", 130]] },
      after: { 1: [[10, "Ann", 200]], 2: [[20, "Bo", 95]] },
    });
    const [start, sample] = await readsOf(id);
    if (!start || !sample) throw new Error("two readings");
    const r = await killsRange(db, id, start, sample);
    expect(brief(r.ranked)).toEqual([[1, "Ann", 1, 30]]);
    expect(r.unread).toEqual([{ unionId: 2, tag: "T2", name: null, members: 1 }]);
    const of2 = await readsOf(id, 2);
    expect(of2.map((x) => [x.key, x.usable])).toEqual([
      ["start", true],
      ["2026-11-28T13:00Z", false],
      ["end", true],
    ]);
    const missing = of2[1];
    if (!missing) throw new Error("a sample");
    expect(nearestUsable(of2, missing)?.key).toBe("start");
  });

  it("gives no member count, never 0, to an alliance whose reads both failed", async () => {
    const id = await seed({
      before: { 1: [[10, "Ann", 100]] },
      sample: { 1: [] },
      after: { 1: [] },
    });
    await db.update(allianceSnapshots).set({ error: "v1 timeout", isFresh: false });
    const [, sample, end] = await readsOf(id);
    if (!sample || !end) throw new Error("three readings");
    const { unread } = await killsRange(db, id, sample, end);
    // Alliance 2 is on the event's list and no reading has a row for it.
    expect(unread.map((a) => [a.unionId, a.members])).toEqual([
      [1, null],
      [2, null],
    ]);
  });

  it("selects no private field: no blocked key in its result, no map place or raw_json in its source", async () => {
    const id = await seed({
      before: { 1: [[10, "Ann", 100]] },
      sample: { 1: [[10, "Ann", 130]] },
      after: { 1: [[10, "Ann", 200]] },
    });
    const [start, sample, end] = await readsOf(id);
    if (!start || !sample || !end) throw new Error("three readings");
    const r = await killsRange(db, id, start, sample);
    expect(findBlockedKeys(r)).toEqual([]);
    expect(JSON.stringify(r)).not.toMatch(/"(x|y|memberX|memberY)"/);
    const source = readFileSync(join(import.meta.dirname, "kills-range.ts"), "utf8");
    expect(source).not.toMatch(/memberX|memberY|rawJson|avatarUrl/);
  });
});

/** A two-window event (D160): window 1's Before (the Start) and After, window 2's Before and After (the
 * End), every row a full read with member rows. `rows` per phase name and alliance; a missing alliance has
 * no row there. */
async function seedTwoWindows(
  rows: Record<"start" | "w1After" | "w2Before" | "end", Record<number, Roster>>,
) {
  const [ev] = await db
    .insert(events)
    .values({
      name: "Origin of the Curse 2026-11-28",
      eventAtUtc: at("00:10"),
      allianceIds: [1, 2],
      beforeAt: at("00:00"),
      afterAt: at("13:15"),
    })
    .returning({ id: events.id });
  const eventId = (ev as { id: number }).id;
  const shape = {
    start: { phase: "before", windowN: 1, betweenWindows: false, time: "00:00" },
    w1After: { phase: "after", windowN: 1, betweenWindows: true, time: "00:45" },
    w2Before: { phase: "before", windowN: 2, betweenWindows: true, time: "12:15" },
    end: { phase: "after", windowN: 2, betweenWindows: false, time: "13:15" },
  } as const;
  const ids: Record<string, number> = {};
  for (const [key, s] of Object.entries(shape)) {
    const [snap] = await db
      .insert(snapshots)
      .values({
        eventId,
        phase: s.phase,
        windowN: s.windowN,
        betweenWindows: s.betweenWindows,
        startedAt: at(s.time),
        status: "complete",
      })
      .returning({ id: snapshots.id });
    const snapshotId = (snap as { id: number }).id;
    ids[key] = snapshotId;
    for (const [union, roster] of Object.entries(rows[key as keyof typeof shape])) {
      const [row] = await db
        .insert(allianceSnapshots)
        .values({
          snapshotId,
          unionId: Number(union),
          tag: `T${union}`,
          source: "v1",
          isFresh: true,
        })
        .returning({ id: allianceSnapshots.id });
      await db.insert(memberSnapshots).values(
        roster.map(([uid, name, kills]) => ({
          allianceSnapshotId: (row as { id: number }).id,
          uid,
          name,
          power: 1000,
          kills,
        })),
      );
    }
  }
  return { eventId, start: ids.start as number, end: ids.end as number };
}

describe("killsRange across event windows (D160)", () => {
  const both = (ann: number, bo: number) => ({
    1: [[10, "Ann", ann]] as Roster,
    2: [[20, "Bo", bo]] as Roster,
  });

  it("sums each window's change from Start to End, as the event's Movers do", async () => {
    // Ann: 50 in window 1, 20 between the windows (not counted), 90 in window 2.
    const { eventId, start, end } = await seedTwoWindows({
      start: both(100, 50),
      w1After: both(150, 60),
      w2Before: both(170, 60),
      end: both(260, 100),
    });
    const reads = await readsOf(eventId);
    const [first, last] = [reads[0], reads.at(-1)];
    if (!first || !last) throw new Error("Start and End");
    const r = await killsRange(db, eventId, first, last);
    expect(r.windows).toBe(2);
    expect(brief(r.ranked)).toEqual([
      [1, "Ann", 1, 140],
      [2, "Bo", 2, 50],
    ]);
    const movers = await memberMovers(
      db,
      [
        { id: start, phase: "before" },
        { id: end, phase: "after" },
      ],
      await eventBetweenIds(db, eventId),
    );
    expect(movers?.killsGains.map((m) => [m.row.uid, m.delta])).toEqual(
      r.ranked.map((m) => [m.uid, m.kills]),
    );
  });

  it("lists an alliance with no row between the windows as unread", async () => {
    const { eventId } = await seedTwoWindows({
      start: both(100, 50),
      w1After: both(150, 60),
      w2Before: { 1: [[10, "Ann", 170]] },
      end: both(260, 100),
    });
    const reads = await readsOf(eventId);
    const [first, last] = [reads[0], reads.at(-1)];
    if (!first || !last) throw new Error("Start and End");
    const r = await killsRange(db, eventId, first, last);
    expect(brief(r.ranked)).toEqual([[1, "Ann", 1, 140]]);
    expect(r.unread.map((a) => a.unionId)).toEqual([2]);
  });
});

describe("pickRange", () => {
  const read = (key: string, hhmm: string) => ({
    key,
    id: 1,
    kind: "sample" as const,
    at: at(hhmm),
    window: 1,
    usable: true,
  });
  const reads = [read("start", "12:00"), read("2026-11-28T13:00Z", "13:00"), read("end", "14:00")];

  it("takes two known readings in order, and falls back to Start to End otherwise", () => {
    const keys = (s: Record<string, unknown>) => {
      const r = pickRange(reads, s);
      return r && [r.from.key, r.to.key];
    };
    expect(keys({ kills_from: "2026-11-28T13:00Z", kills_to: "end" })).toEqual([
      "2026-11-28T13:00Z",
      "end",
    ]);
    for (const bad of [
      {},
      { kills_from: "end", kills_to: "start" },
      { kills_from: "start", kills_to: "start" },
      { kills_from: "2026-11-28T13:15Z", kills_to: "end" },
      { kills_from: "start'; drop", kills_to: "end" },
      { kills_from: ["start"], kills_to: "end" },
    ])
      expect(keys(bad)).toEqual(["start", "end"]);
  });
});

describe("rangePage", () => {
  it("pages 50 members at a time after a name search, keeping the whole list's places", () => {
    const ranked = Array.from({ length: 120 }, (_, i) => ({
      uid: i,
      name: i % 2 ? `Odd ${i}` : `Even ${i}`,
      unionId: 1,
      tag: "T1",
      kills: 1000 - i,
      total: 2000,
      place: i + 1,
    }));
    const third = rangePage(ranked, "", 3);
    expect([third.page, third.pages, third.rows.length, third.rows[0]?.place]).toEqual([
      3,
      3,
      120 - 2 * RANGE_PAGE,
      101,
    ]);
    expect(rangePage(ranked, "", 99).page).toBe(3);
    const odd = rangePage(ranked, "odd", 2);
    expect([odd.matches, odd.pages, odd.rows[0]?.place]).toEqual([60, 2, 102]);
  });
});
