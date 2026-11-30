// The independent SQL of kills gained against the real reader (D173), and proof that comparing them finds every
// kind of difference. Invented data on PGlite.
import fc from "fast-check";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import type { KillsResult } from "./kills";
import { bothSides, READINGS } from "./kills-check.test-helpers";
import { compareAnswers, compareReadings, type SqlAnswer, type SqlScope } from "./kills-compare";
import { world } from "./kills-worlds.test-helpers";
import { BLUE, GREEN, reading, RED, row } from "./kills.test-helpers";
import type { KillsReadings, KillsTotals } from "./queries/kills";
import { storeEvent } from "./queries/kills.test-helpers";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

describe("the independent SQL", () => {
  it(
    "agrees with the reader on every planned range of 100 generated events",
    { timeout: 240_000 },
    async () => {
      const worlds = fc.sample(world, { seed: 3141, numRuns: 100 });
      for (const [day, { expected, readings }] of worlds.entries()) {
        const keyed = readings.map((r, i) => {
          const key = i === 0 ? "start" : i === 3 ? "end" : `2026-01-01T1${3 + i}:00Z`;
          const once = (members: (typeof r.rows)[number]["members"]) =>
            key.includes("T") ? members : [...new Map(members.map((m) => [m.uid, m])).values()];
          return { ...r, key, rows: r.rows.map((x) => ({ ...x, members: once(x.members) })) };
        });
        const { eventId } = await storeEvent(db, { day, expected, readings: keyed });
        const count = keyed.reduce(
          (n, r) => n + r.rows.reduce((s, x) => s + x.members.length, 0),
          0,
        );
        if (count === 0) continue;
        for (const n of [1, 2, 3, 4, 5, 6, 7]) {
          const sides = await bothSides(db, eventId, n).catch((e: Error) => {
            if (e.message === `no range ${n}`) return null;
            throw e;
          });
          if (!sides) continue;
          const found = compareAnswers(sides.answer, sides.result, sides.totals);
          expect(found, `event ${day}, range ${n}`).toEqual({});
        }
      }
    },
  );

  it.each([
    ["the first alliance's row", RED, BLUE],
    ["the second alliance's row", BLUE, RED],
  ])("finds a double listing in a To row with no newer data: %s", async (_name, stale, fresh) => {
    const rows = (at: number, withNine: boolean) => [
      row(stale, 10, { [stale]: 5, ...(withNine && { 9: 40 }) }),
      row(fresh, at, { [100 + fresh]: 1, 9: at }),
    ];
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: [RED, BLUE],
      readings: [reading("start", rows(10, false)), reading("end", rows(25, true))],
    });
    const { answer, result, totals } = await bothSides(db, eventId, 1);
    expect(compareAnswers(answer, result, totals)).toEqual({});
    const nine = answer.members.find((m) => m[0] === 9);
    expect(nine?.slice(0, 5)).toEqual([9, [fresh], [RED, BLUE], "two_lists", null]);
  });

  it("limits a gain from before a removed row's time, when only that row is so early", async () => {
    // BLUE's To row, at minute 8, has no newer data; it also lists member 9, at 4 kills.
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: [RED, BLUE],
      readings: [
        reading("start", [row(RED, 10, { 9: 5 }), row(BLUE, 10, { 2: 1 })]),
        reading("end", [row(RED, 25, { 9: 9 }), row(BLUE, 8, { 2: 1, 9: 4 })]),
      ],
    });
    const { answer, result, totals } = await bothSides(db, eventId, 1);
    expect(compareAnswers(answer, result, totals)).toEqual({});
    // 9 − 4, not 9 − 5.
    const nine = answer.members.find((m) => m[0] === 9);
    expect(nine?.slice(3, 6)).toEqual(["two_lists", null, 5]);
  });

  it("agrees on every reason, and ranks no switcher in an own list of another range", async () => {
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: [RED, BLUE],
      readings: [
        reading("start", [row(RED, 0, { 1: 1000, 3: 0 }), row(BLUE, 120, { 2: 0 })]),
        reading("end", [row(RED, 110, { 3: 1 }), row(BLUE, 240, { 1: 5000, 2: 2000 })]),
      ],
    });
    const { answer, result, totals } = await bothSides(db, eventId, 1);
    expect(compareAnswers(answer, result, totals)).toEqual({});
    expect(answer.state[0]).toEqual(["times_apart", "overlap"]);
    // Everyone in a list at either reading; only these have a place.
    const placed = answer.own.filter((r) => r[1] !== null).map((r) => r.slice(0, 3));
    expect(placed.toSorted((a, b) => String(a[0]).localeCompare(String(b[0])))).toEqual([
      [`${RED}:3`, 1, 1],
      [`${BLUE}:2`, 1, 1],
    ]);
  });

  it("agrees that overlapping readings don't compare, and that a switcher's data isn't later", async () => {
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: [RED, BLUE],
      readings: [
        reading("start", [row(RED, 12, { 1: 100, 3: 0 }), row(BLUE, 8, { 2: 0 })]),
        reading("end", [row(RED, 14, { 3: 5 }), row(BLUE, 11, { 1: 90, 2: 3 })]),
      ],
    });
    const { answer, result, totals } = await bothSides(db, eventId, 1);
    expect(compareAnswers(answer, result, totals)).toEqual({});
    expect(answer.state[0]).toEqual(["overlap"]);
    expect(answer.members.find((m) => m[0] === 1)).toEqual([
      ...[1, [RED], [BLUE], "not_newer", null, 10],
      ...[null, null],
    ]);
  });
});

describe("the comparison finds every kind of difference", () => {
  type Sides = { answer: SqlAnswer; result: KillsResult; totals: KillsTotals };
  const swapped = <T>(xs: readonly T[]): T[] => [...xs.slice(1), ...xs.slice(0, 1)];
  type Change = (s: Sides) => Partial<Sides>;
  const firstMember = (s: Sides, change: object) => ({
    result: {
      ...s.result,
      members: s.result.members.map((m, i) => (i === 0 ? { ...m, ...change } : m)),
    },
  });
  const firstAlliance = (s: Sides, change: object) => ({
    result: {
      ...s.result,
      alliances: s.result.alliances.map((a, i) => (i === 0 ? { ...a, ...change } : a)),
    },
  });
  const cases: [code: string, change: Change][] = [
    ["member_gain", (s) => firstMember(s, { gain: 987_654 })],
    ["member_limit", (s) => firstMember(s, { most: 987_654 })],
    ["member_status", (s) => firstMember(s, { status: "fell" })],
    ["member_alliance", (s) => firstMember(s, { from: [GREEN, 987_654] })],
    ["member_place", (s) => firstMember(s, { place: [7, 987_654] })],
    ["member_missing", (s) => firstMember(s, { uid: 987_654 })],
    ["member_extra", (s) => firstMember(s, { uid: 987_654 })],
    ["member_missing", (s) => ({ result: { ...s.result, members: s.result.members.slice(1) } })],
    [
      "member_repeated",
      (s) => ({
        result: { ...s.result, members: [...s.result.members, ...s.result.members.slice(0, 1)] },
      }),
    ],
    ["member_extra", (s) => ({ answer: { ...s.answer, members: s.answer.members.slice(1) } })],
    ["alliance_total", (s) => firstAlliance(s, { gain: 987_654 })],
    ["alliance_limit", (s) => firstAlliance(s, { most: 987_654 })],
    ["alliance_time", (s) => firstAlliance(s, { toAt: 987_654 })],
    ["alliance_count", (s) => firstAlliance(s, { unresolved: 987_654 })],
    ["alliance_top5", (s) => firstAlliance(s, { top5: 987_654 })],
    ["alliance_place", (s) => firstAlliance(s, { place: [7, 987_654] })],
    ["split", (s) => firstAlliance(s, { split: null })],
    ["nearby", (s) => firstAlliance(s, { nearby: { inside: null, around: { gain: 987_654 } } })],
    ["alliance_missing", (s) => firstAlliance(s, { unionId: 987_654 })],
    [
      "alliance_missing",
      (s) => ({ result: { ...s.result, alliances: s.result.alliances.slice(1) } }),
    ],
    ["why", (s) => ({ result: { ...s.result, why: ["no_alliances"] } })],
    ["why", (s) => ({ result: { ...s.result, comparable: !s.result.comparable } })],
    ["state_time", (s) => ({ result: { ...s.result, fromAt: [0, 987_654] } })],
    ["absent", (s) => ({ result: { ...s.result, missing: { from: [987_654], to: [] } } })],
    [
      "server_total",
      (s) => ({ result: { ...s.result, server: { ...s.result.server, gain: 987_654 } } }),
    ],
    [
      "link",
      (s) => ({ result: { ...s.result, compare: { inside: ["Member 1", "end"], around: null } } }),
    ],
    [
      "totals_gain",
      (s) => ({
        totals: {
          ...s.totals,
          alliances: s.totals.alliances.map((a) => ({ ...a, gain: 987_654 })),
        },
      }),
    ],
    ["totals_missing", (s) => ({ totals: { ...s.totals, alliances: [] } })],
    [
      "own_place",
      (s) => ({ answer: { ...s.answer, own: s.answer.own.map((r) => [r[0], 1, 987_654]) } }),
    ],
    ["own_extra", (s) => ({ answer: { ...s.answer, own: [] } })],
    [
      "own_missing",
      (s) => ({ answer: { ...s.answer, own: [...s.answer.own, ["987654:1", 1, 1]] } }),
    ],
    ["member_order", (s) => ({ result: { ...s.result, members: swapped(s.result.members) } })],
    [
      "alliance_order",
      (s) => ({ result: { ...s.result, alliances: s.result.alliances.toReversed() } }),
    ],
    ["bad_gain", (s) => firstMember(s, { gain: -987_654 })],
    [
      "member_gain",
      (s) => ({
        result: {
          ...s.result,
          members: s.result.members.map((m) => ({ ...m, gain: m.gain ?? 0 })),
        },
      }),
    ],
    [
      "own_order",
      (s) => ({
        answer: {
          ...s.answer,
          own: s.answer.own.map((r) => [...r.slice(0, 3), ...r.slice(3).map((x) => -Number(x))]),
        },
      }),
    ],
    ["totals_reason", (s) => ({ totals: { ...s.totals, why: ["overlap"] } })],
    [
      "totals_server",
      (s) => ({ totals: { ...s.totals, server: { ...s.totals.server, gain: 987_654 } } }),
    ],
  ];

  it.each(cases)("%s", async (code, change) => {
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: [RED, BLUE, GREEN],
      readings: READINGS,
    });
    const sides = await bothSides(db, eventId, 1);
    expect(compareAnswers(sides.answer, sides.result, sides.totals)).toEqual({});
    const { answer, result, totals } = { ...sides, ...change(sides) };
    const found = compareAnswers(answer, result, totals);
    expect(found[code] ?? 0).toBeGreaterThan(0);
    // Codes and counts only: the changed value, and any name, stays out.
    expect(JSON.stringify(found)).not.toMatch(/987654|Member/);
  });
});

describe("the comparison of readings", () => {
  const scope: SqlScope = {
    ...{ kinds: [], plan: [], off_list: 0, snapshots: [], newest: true, matchup: false },
    ...{ end: "end", end_failed: false, after: [3, "end"] },
    readings: [
      ["start", [RED], 5, 5, true, "before", null],
      ["2026-01-01T14:00Z", [RED], 60, 60, true, "sample", 7_200],
      ["end", [RED], 90, 90, true, "after", null],
    ],
  };
  const info: KillsReadings = {
    ...{ expected: [RED], complete: ["start", "2026-01-01T14:00Z", "end"], end: "end" },
    ...{ endFailed: false, unfinished: [], windows: [] },
    readings: [
      { key: "start", kind: "before", window: 1, slotAt: null, at: [5, 5], usable: [RED] },
      ...[
        { key: "2026-01-01T14:00Z", kind: "sample" as const, window: 1, slotAt: 7_200 },
        { key: "end", kind: "after" as const, window: 1, slotAt: null },
      ].map((r, i) => ({ ...r, at: [60 + 30 * i, 60 + 30 * i] as const, usable: [RED] })),
    ],
  };
  const sample = (change: object) => ({
    readings: info.readings.map((r) => (r.kind === "sample" ? { ...r, ...change } : r)),
  });
  const cases: [code: string, change: Partial<KillsReadings>][] = [
    ["reading_rows", sample({ usable: [BLUE] })],
    ["reading_time", sample({ at: [60, 61] })],
    ["reading_kind", sample({ kind: "after" })],
    ["reading_slot", sample({ slotAt: 8_100 })],
    ["reading_slot", sample({ slotAt: null })],
    ["reading_order", { readings: info.readings.toReversed() }],
    ["reading_missing", { readings: info.readings.slice(1) }],
    ["reading_extra", sample({ key: "2026-01-01T15:00Z" })],
    ["complete", { complete: [] }],
    ["end", { end: "2026-01-01T14:00Z" }],
    ["end_failed", { endFailed: true }],
  ];

  it.each(cases)("finds %s", (code, change) => {
    expect(compareReadings(scope, info, 1)).toEqual({});
    const found = compareReadings(scope, { ...info, ...change }, 1);
    expect(found[code] ?? 0).toBeGreaterThan(0);
  });
});
