// The kills reader (D173) against lib/kills.ts, through stored rows. "The pure answer" is `killsBetween` on
// the same invented readings, with the history worked out in JavaScript (lib/kills.test-helpers.ts).
import fc from "fast-check";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { memoryPublicCache } from "../app-context.test-helpers";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { gainsWithin, playerSteps, serverGain, type KillsReading } from "../kills";
import { packKills } from "../kills-pack";
import { world } from "../kills-worlds.test-helpers";
import {
  between,
  BLUE,
  BOTH,
  completeOf,
  GREEN,
  member,
  MIN,
  of,
  reading,
  RED,
  row,
  slot,
} from "../kills.test-helpers";
import { encode } from "../public-cache";
import { findBlockedKeys } from "./blocked-keys";
import {
  cachedEventKills,
  eventKills,
  killsReadings,
  killsTotals,
  playerEventKills,
} from "./kills";
import { asStored, storeEvent, watched, type StoredRow } from "./kills.test-helpers";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const found = <T>(x: T | null | undefined): T => {
  if (x === null || x === undefined) throw new Error("nothing found");
  return x;
};

/** Every From/To pair of these readings, in order. */
const pairsOf = (readings: readonly KillsReading[]) =>
  readings.flatMap((a, i) => readings.slice(i + 1).map((b) => ({ from: a.key, to: b.key })));

/** A Before's or After's list holds a uid once: the database refuses it twice. */
const once = (r: KillsReading): KillsReading => ({
  ...r,
  rows: r.rows.map((x) => {
    const members = [...new Map(x.members.map((m) => [m.uid, m])).values()];
    const totalKills = members.reduce((sum, m) => sum + (m.kills ?? 0), 0);
    return { ...x, members, totalKills };
  }),
});

const WRONG = 1_000_000_000;
/** Rows no figure may use: they hold the same uids with values that would change every answer. */
function poison(unused: number, at: number, extra: Partial<StoredRow>): StoredRow {
  const members = [0, 1, 2, 3, 4, 5, 6].map((uid) => ({ uid, name: "Wrong", kills: WRONG }));
  return { ...row(unused, at, {}), members, ...extra };
}

describe("the reader and the pure module", () => {
  it(
    "give the same result, totals, timeline and readings for every pair of 100 generated events",
    { timeout: 120_000 },
    async () => {
      const worlds = fc.sample(world, { seed: 2718, numRuns: 100 });
      const statuses = new Set<string>();
      for (const [day, { expected, readings: plain }] of worlds.entries()) {
        const keys = ["start", slot(1), slot(2), "w1-end"];
        const readings = plain.map((r, i) => {
          const keyed = { ...r, key: keys[i] ?? "" };
          return i === 0 || i === 3 ? once(keyed) : keyed;
        });
        // A second window, a running sample, and failed, stale and unexpected rows, all with wrong values.
        const stored = readings.map((r, i) => {
          const read = new Set(r.rows.map((x) => x.unionId));
          const unread = expected.filter((id) => !read.has(id));
          const bad = unread.map((id) =>
            poison(id, i * 10, id % 2 ? { error: "HTTP 503" } : { isFresh: false }),
          );
          return { ...r, rows: [...r.rows, ...bad, poison(9, i * 10, {})] };
        });
        const { eventId } = await storeEvent(db, {
          day,
          expected,
          readings: [
            ...stored,
            reading(slot(7), [poison(1, 20, {})]),
            reading("w2-start", [poison(1, 900, {})], 2),
            reading("end", [row(1, 915, { 0: 1, 1: 2 })], 2),
          ],
          status: { [slot(7)]: "running", [slot(2)]: "failed" },
        });
        const pairs = pairsOf(readings);
        const totals = found(await killsTotals(db, eventId, pairs));
        // Issue 1124: each range counting only the members the whole window's counts.
        const whole = between(asStored(readings), expected, "start", "w1-end");
        const kept = found(await killsTotals(db, eventId, pairs, { from: "start", to: "w1-end" }));
        // The whole range under itself is the whole range: its total is `totals`' and `eventKills`' own.
        const self = pairs.findIndex((p) => p.from === "start" && p.to === "w1-end");
        expect(gainsWithin(whole, whole).map((a) => a.gain)).toEqual(
          whole.alliances.map((a) => a.gain),
        );
        expect(found(kept[self]).server.gain).toBe(found(totals[self]).server.gain);
        expect(found(kept[self]).server.gain).toBe(
          found(await eventKills(db, eventId, "start", "w1-end")).server.gain,
        );
        const info = found(await killsReadings(db, eventId));
        expect(info.complete.filter((k) => keys.includes(k))).toEqual(
          completeOf(readings, expected),
        );
        for (const [i, { from, to }] of pairs.entries()) {
          const pure = between(asStored(readings), expected, from, to);
          const result = found(await eventKills(db, eventId, from, to));
          expect(result).toEqual({ ...pure, alliances: result.alliances });
          // A label comes from the event's newest row there; the pure input gives each alliance the same one.
          expect(result.alliances).toEqual(pure.alliances);
          expect(found(totals[i]).alliances).toEqual(
            pure.alliances
              .map(({ unionId, fromAt, toAt, gain, counted, unresolved }) => ({
                unionId,
                fromAt,
                toAt,
                gain,
                counted,
                unresolved,
              }))
              .toSorted((a, b) => a.unionId - b.unionId),
          );
          expect(found(totals[i])).toMatchObject({ why: pure.why, server: pure.server });
          const within = gainsWithin(pure, whole).toSorted((a, b) => a.unionId - b.unionId);
          expect(found(kept[i]).alliances).toEqual(within);
          expect(found(kept[i]).server).toEqual(
            serverGain(
              pure.why,
              within.map((a) => a.gain),
            ),
          );
          for (const m of pure.members) statuses.add(m.status);
        }
        // Every player, each on two ranges, and all ranges in turn.
        for (const uid of [0, 1, 2, 3, 4, 5, 6])
          for (const range of [pairs[uid % pairs.length], pairs[(day + uid + 3) % pairs.length]]) {
            const { from, to } = found(range);
            const shown = keys.slice(keys.indexOf(from), keys.indexOf(to) + 1);
            const player = found(await playerEventKills(db, eventId, uid, { from, to }));
            expect(player.steps).toEqual(playerSteps({ uid, expected, readings, shown }));
            const pure = between(asStored(readings), expected, from, to);
            expect(player.member).toEqual(pure.members.find((m) => m.uid === uid) ?? null);
          }
      }
      expect([...statuses].sort()).toEqual([
        "counted",
        "never",
        "not_newer",
        "not_read",
        "only_earlier",
        "only_later",
        "switched",
        "two_lists",
        "unknown",
      ]);
    },
  );

  it("agree on a fall that later looks normal, also in the totals", async () => {
    const readings = [1, 9, 2, 10].map((kills, i) =>
      reading(i === 0 ? "start" : i === 3 ? "end" : slot(i), [
        row(RED, i * 15, { 1: kills, 2: i }),
      ]),
    );
    const { eventId } = await storeEvent(db, { day: 0, expected: [RED], readings });
    const pairs = pairsOf(readings);
    const totals = found(await killsTotals(db, eventId, pairs));
    for (const [i, { from, to }] of pairs.entries()) {
      const result = found(await eventKills(db, eventId, from, to));
      expect(result).toEqual(between(asStored(readings), [RED], from, to));
      expect(totals[i]?.alliances[0]?.gain).toBe(result.server.gain);
    }
    const toNine = found(await eventKills(db, eventId, "start", slot(1)));
    expect(member(toNine, 1).status).toBe("fell");
    expect(member(found(await eventKills(db, eventId, "start", "end")), 1).gain).toBe(9);
  });

  it("hold the stored total for the split, and hide it when that total is wrong or missing", async () => {
    const split = async (day: number, totalKills: number | null) => {
      const readings = [
        reading("start", [row(RED, 0, { 1: 5, 2: 3 })]),
        reading("end", [{ ...row(RED, 15, { 1: 9, 3: 4 }), totalKills }]),
      ];
      const { eventId } = await storeEvent(db, { day, expected: [RED], readings });
      return of(found(await eventKills(db, eventId, "start", "end")), RED).split;
    };
    expect(await split(0, 13)).toMatchObject({ gained: 4, joinedKills: 4, leftKills: 3 });
    expect([await split(1, 14), await split(2, null)]).toEqual([null, null]);
  });

  it("show an expected alliance with no row at all, by its label", async () => {
    const readings = [
      reading("start", [row(RED, 0, { 1: 0 })]),
      reading("end", [row(RED, 15, { 1: 3 })]),
    ];
    // 67111155 is on the ranks board every test database starts with.
    const expected = [RED, 67111155];
    const { eventId } = await storeEvent(db, { day: 0, expected, readings });
    const result = found(await eventKills(db, eventId, "start", "end"));
    expect(result).toMatchObject({ comparable: false, why: ["not_read"] });
    const missing = of(result, 67111155);
    expect(missing).toMatchObject({ gain: null, nearby: { inside: null, around: null } });
    expect(missing.tag).toEqual(expect.any(String));
  });
});

describe("keys and windows", () => {
  const windows = [
    reading("start", [row(RED, 0, { 1: 100 })]),
    reading(slot(1), [row(RED, 15, { 1: 150 })]),
    reading("w1-end", [row(RED, 30, { 1: 180 })]),
  ];

  it("make End window 1's After between windows, and window 2's newest sample when its End failed", async () => {
    const one = await storeEvent(db, { day: 0, expected: [RED], readings: windows });
    const readings = found(await killsReadings(db, one.eventId));
    expect(readings).toMatchObject({ end: "w1-end", endFailed: false });
    expect(readings.readings.map((r) => [r.key, r.window, r.at, r.usable])).toEqual([
      ["start", 1, [0, 0], [RED]],
      [slot(1), 1, [15 * MIN, 15 * MIN], [RED]],
      ["w1-end", 1, [30 * MIN, 30 * MIN], [RED]],
    ]);
    const first = found(await eventKills(db, one.eventId, "start", "end"));
    expect([first.to, first.server.gain]).toEqual(["w1-end", 80]);

    const failed: StoredRow = { ...row(RED, 730, { 1: 999 }), error: "HTTP 503" };
    const two = await storeEvent(db, {
      day: 1,
      expected: [RED],
      readings: [
        ...windows,
        reading("w2-start", [row(RED, 700, { 1: 300 })], 2),
        reading(slot(40), [row(RED, 715, { 1: 350 })], 2),
        reading("end", [failed], 2),
      ],
    });
    expect(await killsReadings(db, two.eventId)).toMatchObject({ end: slot(40), endFailed: true });
    const second = found(await eventKills(db, two.eventId, "w2-start", "end"));
    expect([second.to, second.window, second.server.gain]).toEqual([slot(40), 2, 50]);
    expect(await eventKills(db, two.eventId, "start", "end")).toBeNull();
    expect(await killsTotals(db, two.eventId, [{ from: "start", to: slot(40) }])).toEqual([null]);
  });

  it("have no End before the window has a finished sample or After", async () => {
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: [RED],
      readings: windows.slice(0, 2),
      status: { [slot(1)]: "running" },
    });
    expect(await killsReadings(db, eventId)).toMatchObject({
      end: null,
      endFailed: false,
      unfinished: [slot(1)],
    });
    expect(await eventKills(db, eventId, "start", "end")).toBeNull();
    expect(await eventKills(db, eventId, "start", slot(1))).toBeNull();
  });

  it("use an early End as the End, and never a running or an abandoned reading", async () => {
    const { eventId, ids } = await storeEvent(db, {
      day: 0,
      expected: [RED],
      readings: [
        reading("start", [row(RED, 0, { 1: 100 })]),
        reading(slot(1), [row(RED, 10, { 1: 1 })]),
        reading("end", [row(RED, 14, { 1: 130 })]),
      ],
      status: { [slot(1)]: "running" },
    });
    expect(ids.size).toBe(3);
    const result = found(await eventKills(db, eventId, "start", "end"));
    expect(result).toMatchObject({ to: "end", comparable: true, server: { gain: 30 } });
  });

  it("answer nothing for a wrong order, an unknown key, or an event that is not public", async () => {
    const { eventId } = await storeEvent(db, { day: 0, expected: [RED], readings: windows });
    for (const [from, to] of [
      ["end", "start"],
      ["start", "start"],
      ["start", slot(9)],
    ] as const)
      expect(await eventKills(db, eventId, from, to)).toBeNull();
    for (const [day, values] of [
      { isTest: true },
      { manual: true, visibility: "admin" as const },
    ].entries()) {
      const hidden = { day: day + 1, expected: [RED], readings: windows, values };
      const { eventId: id } = await storeEvent(db, hidden);
      expect(await killsReadings(db, id)).toBeNull();
      expect(await eventKills(db, id, "start", "end")).toBeNull();
      expect(await killsTotals(db, id, [])).toBeNull();
      expect(await playerEventKills(db, id, 1, { from: "start", to: "end" })).toBeNull();
    }
  });
});

describe("cost, cache and privacy", () => {
  const readings = [
    reading("start", [row(RED, 0, { 1: 0, 5: null }), row(BLUE, 1, { 2: 0 })]),
    reading(slot(1), [row(RED, 15, { 1: 3, 5: 1 }), row(BLUE, 16, { 2: 4 })]),
    reading("end", [row(BLUE, 31, { 2: 9 })]),
  ];

  it("takes at most 4 selects cold and none warm, and keeps one entry per stored range", async () => {
    const { eventId } = await storeEvent(db, { day: 0, expected: BOTH, readings });
    const cache = memoryPublicCache();
    const { db: counted, seen } = watched(db);
    const load = <T>(read: (d: Db) => Promise<T>) => read(counted);
    const ask = (from: string, to: string) => cachedEventKills(cache, load, eventId, from, to);
    const cold = found(await ask("start", "end"));
    expect(seen.selects).toBeLessThanOrEqual(4);
    const spent = seen.selects;
    expect(await ask("start", "end")).toEqual(cold);
    expect(seen.selects).toBe(spent);
    expect(cold).toEqual(between(asStored(readings), BOTH, "start", "end"));
    // Bad keys ask nothing more and leave no entry.
    for (const [from, to] of [
      ["end", "start"],
      ["start", slot(9)],
    ] as const)
      expect(await ask(from, to)).toBeNull();
    expect(seen.selects).toBe(spent);
    seen.selects = 0;
    await playerEventKills(counted, eventId, 1, { from: "start", to: "end" });
    expect(seen.selects).toBeLessThanOrEqual(4);
  });

  it("reads every answer in one read-only, repeatable-read state of the database", async () => {
    const { eventId } = await storeEvent(db, { day: 0, expected: BOTH, readings });
    const range = { from: "start", to: "end" };
    for (const read of [
      (d: Db) => killsReadings(d, eventId),
      (d: Db) => eventKills(d, eventId, "start", "end"),
      (d: Db) => killsTotals(d, eventId, [range]),
      (d: Db) => playerEventKills(d, eventId, 1, range),
    ]) {
      const transactions = vi.spyOn(db, "transaction");
      const { db: own, seen } = watched(db);
      expect(await read(own)).not.toBeNull();
      expect([...seen.states]).toEqual(["repeatable read, read only on"]);
      expect(transactions).toHaveBeenCalledOnce();
      transactions.mockRestore();
    }
  });

  it("stores the compact copy, and answers with the whole result", async () => {
    const { eventId } = await storeEvent(db, { day: 0, expected: BOTH, readings });
    const cache = memoryPublicCache();
    const stored: string[] = [];
    const seen: typeof cache = {
      ...cache,
      read: (name, key, load) =>
        cache.read(name, key, async () => {
          const value = await load();
          if (name === "kills") stored.push(encode(value));
          return value;
        }),
    };
    const load = <T>(read: (d: Db) => Promise<T>) => read(db);
    const plain = found(await eventKills(db, eventId, "start", "end"));
    for (const ask of ["cold", "warm"])
      expect(await cachedEventKills(seen, load, eventId, "start", "end"), ask).toEqual(plain);
    expect(stored).toEqual([encode(packKills(plain))]);
  });

  it("gives `end` and the sample it means one entry while the event runs", async () => {
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: BOTH,
      readings: readings.slice(0, 2),
    });
    const { db: counted, seen } = watched(db);
    const cache = memoryPublicCache();
    const load = <T>(read: (d: Db) => Promise<T>) => read(counted);
    const live = await cachedEventKills(cache, load, eventId, "start", "end");
    const spent = seen.selects;
    expect(await cachedEventKills(cache, load, eventId, "start", slot(1))).toEqual(live);
    expect([live?.to, seen.selects]).toEqual([slot(1), spent]);
  });

  it("returns only public fields: no stored answer, photo or place", async () => {
    const { eventId } = await storeEvent(db, { day: 0, expected: [RED, BLUE, GREEN], readings });
    const range = { from: "start", to: "end" };
    const answers = [
      await eventKills(db, eventId, "start", "end"),
      await killsTotals(db, eventId, [range]),
      await killsReadings(db, eventId),
      await playerEventKills(db, eventId, 5, range),
    ];
    expect(findBlockedKeys(answers)).toEqual([]);
    const text = JSON.stringify(answers);
    expect(text).toContain("Member 2");
    for (const secret of ["77777", "88888", "photos.test", "raw"])
      expect(text).not.toContain(secret);
  });
});
