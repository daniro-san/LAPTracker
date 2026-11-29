// The independent SQL of kills gained against the real reader (D173), and proof that comparing them finds every
// kind of difference. Invented data on PGlite.
import fc from "fast-check";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import type { KillsResult } from "./kills";
import { bothSides, READINGS } from "./kills-check.test-helpers";
import { compareAnswers, type SqlAnswer } from "./kills-compare";
import { world } from "./kills-worlds.test-helpers";
import { BLUE, GREEN, reading, RED, row } from "./kills.test-helpers";
import type { KillsTotals } from "./queries/kills";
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
    expect(answer.state[0]).toBe("times");
    expect(answer.members.find((m) => m[0] === 1)).toEqual([
      ...[1, [RED], [BLUE], "not_newer", null, 10],
      ...[null, null],
    ]);
  });
});

describe("the comparison finds every kind of difference", () => {
  type Sides = { answer: SqlAnswer; result: KillsResult; totals: KillsTotals };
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
    ["why", (s) => ({ result: { ...s.result, why: "no_alliances" } })],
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
    ["bad_gain", (s) => firstMember(s, { gain: -987_654 })],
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
    expect(found[code]).toBeGreaterThan(0);
    // Codes and counts only: the changed value, and any name, stays out.
    expect(JSON.stringify(found)).not.toMatch(/987654|Member/);
  });
});
