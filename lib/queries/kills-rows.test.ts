// The rows the kills reader (D173) uses, where using a wrong one could hide a wrong value. Invented data, PGlite.
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { memoryPublicCache } from "../app-context.test-helpers";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { between, BLUE, BOTH, member, reading, RED, row, slot } from "../kills.test-helpers";
import { allianceSnapshots, eventWindows, snapshots } from "../schema";
import {
  cachedEventKills,
  eventKills,
  killsReadings,
  killsTotals,
  playerEventKills,
} from "./kills";
import { asStored, storeEvent } from "./kills.test-helpers";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const found = <T>(x: T | null | undefined): T => {
  if (x === null || x === undefined) throw new Error("nothing found");
  return x;
};

describe("what can't hide a wrong value", () => {
  it("finds a fall inside one window even when another window's value comes between in time", async () => {
    // Window 1 has 10, then 5, then 12; window 2's tracker time lies between the first two, with a lower
    // value. Only the history has the 5: the range's own two readings show no fall. Totals of both windows
    // in one call read both histories at once.
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: [RED],
      readings: [
        reading("start", [row(RED, 0, { 1: 10 })]),
        reading(slot(1), [row(RED, 20, { 1: 5 })]),
        reading("w1-end", [row(RED, 30, { 1: 12 })]),
        reading("w2-start", [row(RED, 15, { 1: 3 })], 2),
        reading("end", [row(RED, 45, { 1: 20 })], 2),
      ],
    });
    const result = found(await eventKills(db, eventId, "start", "w1-end"));
    expect(member(result, 1)).toMatchObject({ status: "fell", gain: null });
    const pairs = [
      { from: "start", to: "w1-end" },
      { from: "w2-start", to: "end" },
    ];
    const totals = found(await killsTotals(db, eventId, pairs));
    expect(totals[1]?.alliances[0]).toMatchObject({ gain: 17, counted: 1, unresolved: 0 });
    expect(totals[0]?.alliances[0]).toMatchObject({ gain: null, counted: 0, unresolved: 1 });
  });

  it("leaves a running sample out of every window figure and every key", async () => {
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: [RED],
      readings: [
        reading("start", [row(RED, 0, { 1: 1 })]),
        reading(slot(1), [row(RED, 15, { 1: 900 })]),
        reading("end", [row(RED, 30, { 1: 8 })]),
      ],
      status: { [slot(1)]: "running" },
    });
    const info = found(await killsReadings(db, eventId));
    expect(info.readings.map((r) => r.key)).toEqual(["start", "end"]);
    expect(info.unfinished).toEqual([slot(1)]);
  });

  it("gives no usable row to an alliance outside the event's list", async () => {
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: [RED],
      readings: [
        reading("start", [row(RED, 0, { 1: 1 }), row(BLUE, 500, { 1: 70 })]),
        reading("end", [row(RED, 30, { 1: 8 })]),
      ],
    });
    const info = found(await killsReadings(db, eventId));
    expect(info.readings[0]).toMatchObject({ usable: [RED], at: [0, 0] });
  });

  it.each([
    ["the first alliance's row", RED, BLUE],
    ["the second alliance's row", BLUE, RED],
  ])("finds a double listing in a To row with no newer data: %s", async (_name, stale, fresh) => {
    const rows = (at: number, withNine: boolean) => [
      row(stale, 10, { [stale]: 5, ...(withNine && { 9: 40 }) }),
      row(fresh, at, { [100 + fresh]: 1, 9: at }),
    ];
    const readings = [reading("start", rows(10, false)), reading("end", rows(25, true))];
    const { eventId } = await storeEvent(db, { day: 0, expected: BOTH, readings });
    const result = found(await eventKills(db, eventId, "start", "end"));
    expect(result).toEqual(between(asStored(readings), BOTH, "start", "end"));
    expect(member(result, 9).status).toBe("two_lists");
    const totals = found(await killsTotals(db, eventId, [{ from: "start", to: "end" }]));
    const own = totals[0]?.alliances.find((a) => a.unionId === fresh);
    expect([own?.counted, own?.unresolved]).toEqual([1, 1]);
  });
});

describe("the newest window", () => {
  it("never uses another window's reading, even before its own first usable row", async () => {
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: [RED],
      readings: [
        reading("start", [row(RED, 0, { 1: 1 })]),
        reading(slot(1), [row(RED, 15, { 1: 4 })]),
        reading("w1-end", [row(RED, 30, { 1: 8 })]),
        reading("w2-start", [], 2),
      ],
    });
    expect(await killsReadings(db, eventId)).toMatchObject({ end: null, endFailed: false });
    expect(await eventKills(db, eventId, "start", "end")).toBeNull();
  });
});

describe("what the reader says about time", () => {
  const readings = [
    reading("start", [row(RED, 0, { 1: 1 }), row(BLUE, 4, { 2: 0 })]),
    reading("end", [row(RED, 10, { 1: 8 }), row(BLUE, 14, { 2: 5 })]),
  ];

  it("gives each window's planned After, and none for a manual round", async () => {
    const at = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00Z`);
    const values = { afterAt: at("15:15") };
    const scheduled = await storeEvent(db, { day: 0, expected: BOTH, readings, values });
    const planned = async (id: number) => found(await killsReadings(db, id)).windows;
    expect(await planned(scheduled.eventId)).toEqual([{ window: 1, afterAt: +at("15:15") }]);
    await db.insert(eventWindows).values(
      [
        { n: 1, beforeAt: at("02:00"), afterAt: at("02:45") },
        { n: 2, beforeAt: at("14:15"), afterAt: at("15:15") },
      ].map((w) => ({ eventId: scheduled.eventId, ...w })),
    );
    expect(await planned(scheduled.eventId)).toEqual([
      { window: 1, afterAt: +at("02:45") },
      { window: 2, afterAt: +at("15:15") },
    ]);
    // A manual round's stored After time is when it was created.
    const round = { ...values, manual: true, visibility: "history" as const };
    const manual = await storeEvent(db, { day: 1, expected: BOTH, readings, values: round });
    expect(await planned(manual.eventId)).toEqual([{ window: 1, afterAt: null }]);
  });

  it("depends on no run time: a changed start or finish changes nothing it returns", async () => {
    const { eventId } = await storeEvent(db, { day: 0, expected: BOTH, readings });
    const range = { from: "start", to: "end" };
    const all = async () => [
      await killsReadings(db, eventId),
      await eventKills(db, eventId, "start", "end"),
      await killsTotals(db, eventId, [range]),
      await playerEventKills(db, eventId, 1, range),
    ];
    const before = await all();
    await db.update(snapshots).set({
      startedAt: new Date("2027-05-05T05:05:05Z"),
      finishedAt: new Date("2025-05-05T05:05:05Z"),
    });
    expect(await all()).toEqual(before);
  });

  it("gives totals the reasons and the server figure that can be shown", async () => {
    const { eventId } = await storeEvent(db, { day: 0, expected: BOTH, readings });
    const [totals] = found(await killsTotals(db, eventId, [{ from: "start", to: "end" }]));
    const result = found(await eventKills(db, eventId, "start", "end"));
    // 6 of 14 minutes are shared.
    expect(result.why).toEqual(["overlap"]);
    expect(totals).toMatchObject({ why: result.why, server: result.server });
    expect(result.server).toEqual({ gain: null, alliances: 2, expected: 2 });
    expect(found(totals).alliances.map((a) => a.gain)).toEqual([7, 5]);
  });
});

describe("the cache", () => {
  const readings = [
    reading("start", [row(RED, 0, { 1: 0 }), row(BLUE, 0, { 2: 0 })]),
    reading(slot(1), [row(RED, 60, { 1: 5 }), row(BLUE, 60, { 2: 5 })]),
    reading("end", [row(RED, 120, { 1: 90 }), row(BLUE, 120, { 2: 9 })]),
  ];

  it.each(["is being read again", "has no usable row any more"])(
    "keeps no sample as the End when its readings are older and the End %s",
    async (change) => {
      const { eventId, ids } = await storeEvent(db, { day: 0, expected: BOTH, readings });
      const cache = memoryPublicCache();
      const ask = (to: string) => cachedEventKills(cache, (read) => read(db), eventId, "start", to);
      const id = ids.get("end") ?? -1;
      const set = (off: boolean) =>
        change === "is being read again"
          ? db
              .update(snapshots)
              .set({ status: off ? "running" : "complete" })
              .where(eq(snapshots.id, id))
          : db
              .update(allianceSnapshots)
              .set({ isFresh: !off })
              .where(eq(allianceSnapshots.snapshotId, id));
      // The cache has the readings, and the End isn't a reading when its figures are asked for.
      expect((await ask(slot(1)))?.server.gain).toBe(10);
      await set(true);
      expect((await eventKills(db, eventId, "start", "end"))?.to).toBe(slot(1));
      expect(await ask("end")).toBeNull();
      await set(false);
      expect(await ask("end")).toMatchObject({ to: "end", server: { gain: 99 } });
    },
  );

  it("keeps a range with another From apart", async () => {
    const { eventId } = await storeEvent(db, { day: 0, expected: BOTH, readings });
    const cache = memoryPublicCache();
    const gains = [];
    for (const from of ["start", slot(1)])
      gains.push(
        (await cachedEventKills(cache, (read) => read(db), eventId, from, "end"))?.server.gain,
      );
    expect(gains).toEqual([99, 89]);
  });
});
