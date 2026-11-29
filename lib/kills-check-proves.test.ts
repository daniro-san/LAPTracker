// What a run of the one-off kills check (D173) compares, counts and stores. lib/kills-check.test.ts has how it
// fails and when it runs. Invented data on PGlite.
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { TEST_ENV } from "./app-context.test-helpers";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { KILLS_CHECK_VERSION, killsCheck } from "./kills-check";
import { KILLS_PLAN_SQL } from "./kills-check-sql";
import { READINGS, SECRET_KILLS } from "./kills-check.test-helpers";
import { BLUE, BOTH, GREEN, reading, RED, row } from "./kills.test-helpers";
import { storeEvent } from "./queries/kills.test-helpers";
import { events, runLogs, snapshots } from "./schema";
import { kvkOpponents } from "./schema-kvk";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
});

// Tue 2026-12-08 10:00 ST, with no event near; the stored events are in January.
const NOW = new Date("2026-12-08T12:00:00Z");
const DEPS = { now: () => NOW, env: TEST_ENV, ends: 9 };

const store = (day = 0, readings = READINGS) =>
  storeEvent(db, { day, expected: [RED, BLUE, GREEN], readings });

const rowsOf = async () =>
  (await db.select().from(runLogs)).map((r) => ({
    snapshotId: r.snapshotId,
    code: r.code,
    level: r.level,
    data: r.data as Record<string, unknown>,
  }));
const onlyRow = async () => {
  const [first, ...rest] = await rowsOf();
  expect(rest).toEqual([]);
  if (!first) throw new Error("no row");
  return first;
};

describe("a run that proves the reader", () => {
  it("compares every planned range and stores counts and codes only", async () => {
    const { eventId, ids } = await store();
    expect(await killsCheck(db, DEPS)).toBe("pass");
    const { snapshotId, code, level, data } = await onlyRow();
    expect([snapshotId, code, level]).toEqual([ids.get("end"), "kills.check", "info"]);
    expect(data).toMatchObject({ result: "pass", reason: null, mismatches: {} });
    expect(data).toMatchObject({ version: KILLS_CHECK_VERSION, readings: READINGS.length });
    expect(data.off_list).toBe(0);
    expect(data.ranges).toBe(data.ranges_planned);
    expect(data.alliances).toBe(3 * Number(data.ranges));
    expect(data.totals).toBe(data.alliances);
    expect(Object.keys(data.statuses as object).sort()).toEqual([
      "counted",
      "fell",
      "never",
      "not_read",
      "only_earlier",
      "only_later",
      "switched",
      "two_lists",
      "unknown",
    ]);
    // Nothing but these fields, and every value a number, a fixed code or a map of counts.
    expect(Object.keys(data).sort()).toEqual([
      ...["alliances", "code_version", "duration_ms", "end_finished_at", "hidden", "members"],
      ...["mismatches", "nothing_usable", "off_list", "range_types", "ranges", "ranges_planned"],
      ...["readings", "reason"],
      ...["reasons", "result", "result_bytes", "snapshots", "statements", "statuses", "steps"],
      ...["timelines", "timelines_read", "totals", "values", "version"],
    ]);
    const text = JSON.stringify(data);
    for (const secret of ["Member", "Alliance", String(SECRET_KILLS), '"T1"', "start"])
      expect(text).not.toContain(secret);
    expect(eventId).toBeGreaterThan(0);
  });

  it("says for each type of range that it was compared, or why it doesn't exist", async () => {
    await store();
    expect(await killsCheck(db, DEPS)).toBe("pass");
    const compared = { state: "compared", reason: null };
    const names = ["whole", "before_noon", "noon_to_two", "after_noon", "incomplete", "one_step"];
    expect((await onlyRow()).data.range_types).toEqual(
      Object.fromEntries([...names, "other"].map((name) => [name, compared])),
    );
    await truncateAll(db);
    // A Start and an End with every alliance read: only Start → End exists.
    await storeEvent(db, {
      day: 0,
      expected: BOTH,
      readings: [
        reading("start", [row(RED, 0, { 1: 1 }), row(BLUE, 1, { 2: 1 })]),
        reading("end", [row(RED, 60, { 1: 4 }), row(BLUE, 61, { 2: 9 })]),
      ],
    });
    expect(await killsCheck(db, DEPS)).toBe("pass");
    const none = (reason: string) => ({ state: "does_not_exist", reason });
    expect((await onlyRow()).data.range_types).toEqual({
      whole: compared,
      before_noon: none("no_noon_sample"),
      noon_to_two: none("no_noon_sample"),
      after_noon: none("no_noon_sample"),
      incomplete: none("none_incomplete"),
      one_step: none("no_two_samples"),
      other: none("no_other_reading"),
    });
  });

  it("saves the code version, and the id, state and finish time of each reading it used", async () => {
    const { ids } = await storeEvent(db, {
      day: 0,
      expected: [RED, BLUE, GREEN],
      readings: [...READINGS, reading("2026-01-01T17:00Z", [row(RED, 200, { 1: 1 })])],
      status: { "2026-01-01T17:00Z": "running", "2026-01-01T15:00Z": "partial" },
    });
    const env = { ...TEST_ENV, VERCEL_GIT_COMMIT_SHA: "abc1234" };
    expect(await killsCheck(db, { ...DEPS, env })).toBe("pass");
    const { data } = await onlyRow();
    const finished = Date.UTC(2026, 0, 1, 12);
    expect(data.code_version).toBe("abc1234");
    expect(data.snapshots).toEqual(
      READINGS.map(({ key }) => [
        ids.get(key),
        key === "2026-01-01T15:00Z" ? "partial" : "complete",
        finished,
      ]),
    );
  });

  it("compares every player's timeline on every range, some through the real reader", async () => {
    await store();
    expect(await killsCheck(db, DEPS)).toBe("pass");
    const { data } = await onlyRow();
    const uids = READINGS.flatMap((r) => r.rows.flatMap((x) => x.members.map((m) => m.uid)));
    expect(data.timelines).toBe(new Set(uids).size * Number(data.ranges));
    expect(data.timelines_read).toBeGreaterThan(0);
    expect(data.steps).toBeGreaterThan(0);
  });

  it("counts the reasons, and the figures that they hide", async () => {
    // Start → End and both adjacent pairs: each reading is within 5 minutes, but 10 minutes apart from the
    // next, so too little time is shared. Over Start → End enough is.
    await storeEvent(db, {
      day: 0,
      expected: BOTH,
      readings: [
        reading("start", [row(RED, 0, { 1: 1 }), row(BLUE, 4, { 2: 1 })]),
        reading("2026-01-01T15:00Z", [row(RED, 10, { 1: 4 }), row(BLUE, 14, { 2: 9 })]),
        reading("2026-01-01T15:15Z", [row(RED, 60, { 1: 4 }), row(BLUE, 64, { 2: 9 })]),
        reading("2026-01-01T15:30Z", [row(RED, 90, { 1: 5 })]),
        reading("end", [row(RED, 200, { 1: 6 }), row(BLUE, 214, { 2: 9 })]),
      ],
    });
    expect(await killsCheck(db, DEPS)).toBe("pass");
    const { data } = await onlyRow();
    expect(data.reasons).toEqual({
      // Start → End and 15:30 → End end more than 5 minutes apart; 15:00 → 15:15 is fine.
      ...{ no_alliances: 0, not_read: 1, times_apart: 2, overlap: 0, overlap_only: 0 },
    });
    // The four pairs in a row: Start → 15:00 (overlap only), 15:00 → 15:15 (fine), 15:15 → 15:30 (not read,
    // so the known sum still shows) and 15:30 → End (times apart).
    expect(data.hidden).toEqual({
      ...{ server: 2, server_overlap_only: 0, pulse: 2, pulse_overlap_only: 1, pulse_all: 4 },
      ...{ matchup: 0, matchup_overlap_only: 0 },
    });
  });

  it("proves an incomplete End when both sides agree on it", async () => {
    const readings = [
      reading("start", [row(RED, 0, { 1: 1 }), row(BLUE, 1, { 2: 1 })]),
      reading("end", [row(RED, 60, { 1: 4 })]),
    ];
    await storeEvent(db, { day: 0, expected: BOTH, readings });
    expect(await killsCheck(db, DEPS)).toBe("pass");
    expect((await onlyRow()).data).toMatchObject({ result: "pass", reasons: { not_read: 1 } });
    // Without a Start, Start → End doesn't exist, and the ranges that do are compared.
    await truncateAll(db);
    await store(0, READINGS.slice(1));
    expect(await killsCheck(db, DEPS)).toBe("pass");
    expect((await onlyRow()).data.range_types).toMatchObject({
      whole: { state: "does_not_exist", reason: "no_start" },
      after_noon: { state: "compared", reason: null },
    });
  });

  it("proves an End with nothing usable in any sample or End, and says so", async () => {
    const start = READINGS.slice(0, 1);
    const failed = { ...row(RED, 240, { 1: 1 }), error: "HTTP 503" };
    const ends = [[], [failed], [{ ...row(RED, 240, { 1: 1 }), isFresh: false }]];
    for (const rows of ends)
      for (const readings of [start, []]) {
        await truncateAll(db);
        await store(0, [...readings, reading("2026-01-01T15:00Z", []), reading("end", rows)]);
        expect(await killsCheck(db, DEPS)).toBe("pass");
        const { data } = await onlyRow();
        expect(data).toMatchObject({
          ...{ nothing_usable: true, readings: readings.length + 2, ranges: 0, mismatches: {} },
        });
        const types = Object.values(data.range_types as Record<string, object>);
        expect(types).toHaveLength(7);
        for (const type of types)
          expect(type).toEqual({ state: "does_not_exist", reason: expect.any(String) });
      }
  });

  it("counts our side's hidden total of a matchup, on Start → End only", async () => {
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: BOTH,
      readings: [
        reading("start", [row(RED, 0, { 1: 1 }), row(BLUE, 4, { 2: 1 })]),
        reading("2026-01-01T15:00Z", [row(RED, 10, { 1: 4 }), row(BLUE, 14, { 2: 9 })]),
        reading("2026-01-01T15:15Z", [row(RED, 12, { 1: 4 }), row(BLUE, 16, { 2: 9 })]),
        reading("end", [row(RED, 14, { 1: 6 }), row(BLUE, 18, { 2: 9 })]),
      ],
    });
    const [event] = await db.select().from(events);
    if (event?.id !== eventId) throw new Error("no event");
    await db.insert(kvkOpponents).values({ eventAt: event.eventAtUtc, server: 1 });
    expect(await killsCheck(db, DEPS)).toBe("pass");
    // 10 of 18 minutes are shared. The step between the two samples is hidden too, but isn't Start → End.
    expect((await onlyRow()).data.hidden).toMatchObject({
      ...{ server: 2, matchup: 1, matchup_overlap_only: 1 },
    });
  });

  it("plans a second reading with another missing alliance, with no null anywhere", async () => {
    const all = (at: number) => [row(RED, at, { 1: at }), row(BLUE, at, { 2: at })];
    const { eventId } = await storeEvent(db, {
      day: 0,
      expected: BOTH,
      readings: [
        reading("start", all(0)),
        reading("2026-01-01T15:00Z", all(60).slice(1)),
        reading("2026-01-01T15:15Z", all(75).slice(0, 1)),
        reading("end", all(120)),
      ],
    });
    const plan = await db.execute<{ kind: string; from_key: string }>(
      sql.raw(
        `with picked(event_id, window_n) as (values (${eventId}, 1)), ${KILLS_PLAN_SQL} select * from plan order by n`,
      ),
    );
    expect(plan.rows.map((r) => [r.kind, r.from_key])).toContainEqual([
      "other",
      "2026-01-01T15:15Z",
    ]);
  });

  it("plans Start → End, the noon ranges, two different missing readings and one step", async () => {
    const { eventId } = await store();
    const plan = await db.execute<{ kind: string; from_key: string; to_key: string }>(
      sql.raw(
        `with picked(event_id, window_n) as (values (${eventId}, 1)), ${KILLS_PLAN_SQL} select * from plan order by n`,
      ),
    );
    expect(plan.rows.map((r) => [r.kind, r.from_key, r.to_key])).toEqual([
      ["whole", "start", "end"],
      ["before_noon", "start", "2026-01-01T14:00Z"],
      ["noon_to_two", "2026-01-01T14:00Z", "2026-01-01T16:00Z"],
      ["after_noon", "2026-01-01T14:00Z", "end"],
      ["incomplete", "2026-01-01T15:00Z", "end"],
      ["one_step", "2026-01-01T14:00Z", "2026-01-01T15:00Z"],
      ["other", "2026-01-01T16:00Z", "end"],
    ]);
  });

  it("takes one End per tick, each once, and an End whose finished time changed again", async () => {
    const first = await store(0);
    const second = await store(1);
    expect([await killsCheck(db, DEPS), await killsCheck(db, DEPS)]).toEqual(["pass", "pass"]);
    expect(await killsCheck(db, DEPS)).toBe("none");
    expect((await rowsOf()).map((r) => r.snapshotId)).toEqual([
      first.ids.get("end"),
      second.ids.get("end"),
    ]);
    await db.update(snapshots).set({ finishedAt: new Date("2026-02-01T00:00:00Z") });
    expect(await killsCheck(db, DEPS)).toBe("pass");
  });

  it("checks each window of an event on its own End", async () => {
    const two = [
      reading("w2-start", [row(RED, 700, { 1: SECRET_KILLS + 900 })], 2),
      reading("end", [row(RED, 715, { 1: SECRET_KILLS + 950 })], 2),
    ];
    const one = READINGS.map((r) => (r.key === "end" ? { ...r, key: "w1-end" } : r));
    const { ids } = await store(0, [...one, ...two]);
    expect([await killsCheck(db, DEPS), await killsCheck(db, DEPS)]).toEqual(["pass", "pass"]);
    expect((await rowsOf()).map((r) => r.snapshotId)).toEqual([ids.get("w1-end"), ids.get("end")]);
  });
});
