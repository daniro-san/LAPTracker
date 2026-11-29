// The independent SQL of players' timelines (D173) against the module's `playerSteps` and the real reader, and
// proof that the comparison finds every kind of difference. Invented data on PGlite.
import { createHash } from "node:crypto";

import { sql } from "drizzle-orm";
import fc from "fast-check";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { playerSteps, type PlayerStep } from "./kills";
import { KILLS_PLAN_SQL } from "./kills-check-sql";
import { compareTimeline, type Mismatches } from "./kills-compare";
import { KILLS_STEPS_SQL } from "./kills-steps-sql";
import { world } from "./kills-worlds.test-helpers";
import { BLUE, BOTH, MIN, reading, RED, row, slot } from "./kills.test-helpers";
import { playerEventKills } from "./queries/kills";
import { storeEvent } from "./queries/kills.test-helpers";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

type Pair = readonly [from: string, to: string];

/** The SQL's timelines of everyone for several ranges at once: a hash by range and player. */
async function timelinesIn(eventId: number, ids: Map<string, number>, pairs: readonly Pair[]) {
  const targets = pairs.map(([a, b]) => `(${eventId}, 1::smallint, ${ids.get(a)}, ${ids.get(b)})`);
  const { rows } = await db.execute<{ steps: [string, string, number, string][] }>(
    sql.raw(`with recursive picked(event_id, window_n) as (values (${eventId}, 1)), ${KILLS_PLAN_SQL},
      targets(event_id, window_n, from_id, to_id) as (values ${targets.join(", ")}),
      ${KILLS_STEPS_SQL}`),
  );
  return new Map(
    (rows[0]?.steps ?? []).map(([from, to, uid, hash]) => [`${from} ${to} ${uid}`, hash]),
  );
}

describe("the SQL's timelines", () => {
  it("match the module's, and the real reader's, on every range of 100 generated events", async () => {
    const worlds = fc.sample(world, { seed: 1618, numRuns: 100 });
    let found = 0;
    for (const [day, { expected, readings: plain }] of worlds.entries()) {
      const readings = plain.map((r, i) => {
        const key = ["start", slot(1), slot(2), "end"][i] ?? "";
        const once = (members: (typeof r.rows)[number]["members"]) =>
          key === slot(1) || key === slot(2)
            ? members
            : [...new Map(members.map((m) => [m.uid, m])).values()];
        return { ...r, key, rows: r.rows.map((x) => ({ ...x, members: once(x.members) })) };
      });
      const { eventId, ids } = await storeEvent(db, { day, expected, readings });
      const keys = readings.map((r) => r.key);
      const pairs = keys.flatMap((from, i) => keys.slice(i + 1).map((to) => [from, to] as const));
      const hashes = await timelinesIn(eventId, ids, pairs);
      const asked = pairs.flatMap(([from, to]) =>
        [0, 1, 2, 3, 4, 5, 6].map((uid) => {
          const shown = keys.slice(keys.indexOf(from), keys.indexOf(to) + 1);
          return {
            key: `${from} ${to} ${uid}`,
            steps: playerSteps({ uid, expected, readings, shown }),
          };
        }),
      );
      for (const { key, steps } of asked)
        expect(compareTimeline(hashes.get(key), steps), `event ${day}, ${key}`).toEqual({});
      const withSteps = asked.filter((x) => x.steps.length > 0);
      expect([...hashes.keys()].sort()).toEqual(withSteps.map((x) => x.key).sort());
      found += withSteps.reduce((n, x) => n + x.steps.length, 0);
      const uid = day % 7;
      const real = await playerEventKills(db, eventId, uid, { from: "start", to: "end" });
      if (real) expect(compareTimeline(hashes.get(`start end ${uid}`), real.steps)).toEqual({});
    }
    expect(found).toBeGreaterThan(500);
  }, 240_000);

  it("keep the parts of a known whole adding up to it", async () => {
    const { eventId, ids } = await storeEvent(db, {
      day: 0,
      expected: BOTH,
      readings: [
        reading("start", [row(RED, 0, { 1: 0 }), row(BLUE, 1, {})]),
        reading(slot(1), [row(RED, 12, { 1: 4 }), row(BLUE, 2, {})]),
        reading("end", [row(RED, 13, {}), row(BLUE, 11, { 1: 3 })]),
      ],
    });
    const hashes = await timelinesIn(eventId, ids, [["start", "end"]]);
    const whole: PlayerStep = {
      ...{ window: 1, from: "start", to: "end", fromAt: 0, toAt: 11 * MIN, minutes: 11 },
      ...{ gain: 3, switched: true, largest: true },
    };
    expect(hashes.size).toBe(1);
    expect(compareTimeline(hashes.get("start end 1"), [whole])).toEqual({});
  });
});

describe("a row with no newer data", () => {
  it("gives no step to someone who switched to that alliance, in the SQL and the reader", async () => {
    // BLUE's To row is later than RED's From row, but not than BLUE's own From row.
    const { eventId, ids } = await storeEvent(db, {
      day: 0,
      expected: BOTH,
      readings: [
        reading("start", [row(RED, 0, { 1: 0 }), row(BLUE, 20, {})]),
        reading("end", [row(RED, 30, {}), row(BLUE, 12, { 1: 3 })]),
      ],
    });
    expect((await timelinesIn(eventId, ids, [["start", "end"]])).size).toBe(0);
    const real = await playerEventKills(db, eventId, 1, { from: "start", to: "end" });
    expect(real).toMatchObject({ member: { status: "not_read" }, steps: [] });
  });
});

describe("the comparison of timelines", () => {
  const step: PlayerStep = {
    ...{ window: 1, from: "start", to: "end", fromAt: 5, toAt: 60_005, minutes: 1, gain: 9 },
    ...{ switched: false, largest: true },
  };
  const second = { ...step, from: "end", to: "987654" };
  // What the SQL's `concat_ws` and `md5` give for `step`.
  const stored = createHash("md5").update("start|end|5|60005|9|0|1").digest("hex");
  const cases: [name: string, code: keyof Mismatches, steps: PlayerStep[]][] = [
    ["no steps", "timeline_missing", []],
    ["one more step", "timeline", [step, second]],
    ["another reading", "timeline", [{ ...step, to: "987654" }]],
    ["another time", "timeline", [{ ...step, toAt: 987_654 }]],
    ["another gain", "timeline", [{ ...step, gain: 987_654 }]],
    ["a switch", "timeline", [{ ...step, switched: true }]],
    ["no largest rise", "timeline", [{ ...step, largest: false }]],
    ["the same step twice", "timeline", [step, step]],
  ];

  it.each(cases)("finds %s", (_name, code, steps) => {
    expect(compareTimeline(stored, [step])).toEqual({});
    expect(compareTimeline(stored, steps)).toEqual({ [code]: 1 });
  });

  it("finds steps that only the reader has", () => {
    expect(compareTimeline(undefined, [step])).toEqual({ timeline_extra: 1 });
    expect(compareTimeline(undefined, [])).toEqual({});
  });
});
