// scripts/kills-proof.sql (D173, issue 929): the read-only report on the production check's rows. It holds the
// check's two texts word for word, and says when the new figures are proven. Invented data on PGlite.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { TEST_ENV } from "./app-context.test-helpers";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import { KILLS_CALC_SQL } from "./kills-calc-sql";
import { KILLS_CHECK_VERSION, killsCheck } from "./kills-check";
import { KILLS_PLAN_SQL } from "./kills-check-sql";
import { READINGS } from "./kills-check.test-helpers";
import { BLUE, GREEN, reading, RED, row } from "./kills.test-helpers";
import { eventKills } from "./queries/kills";
import { storeEvent } from "./queries/kills.test-helpers";
import { events, runLogs, snapshots } from "./schema";

const PROOF = readFileSync(join(import.meta.dirname, "../scripts/kills-proof.sql"), "utf8");

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

type ReportRow = { part: string; item: string; detail: Record<string, unknown> };

/** The file as it is, every statement of it: its one result. */
async function proof(): Promise<ReportRow[]> {
  const client = (db as unknown as { $client: PGlite }).$client;
  return (await client.exec(PROOF)).flatMap((r) => r.rows as ReportRow[]);
}
const part = (rows: ReportRow[], name: string) => rows.filter((r) => r.part === name);
const overall = (rows: ReportRow[]) => part(rows, "proof")[0]?.detail;

const DEPS = { now: () => new Date("2026-12-08T12:00:00Z"), env: TEST_ENV, ends: 9 };
const store = (day = 0, readings = READINGS) =>
  storeEvent(db, { day, expected: [RED, BLUE, GREEN], readings });

describe("scripts/kills-proof.sql", () => {
  it("holds the check's two texts word for word, once each, and its version", () => {
    for (const text of [KILLS_PLAN_SQL, KILLS_CALC_SQL]) expect(PROOF.split(text)).toHaveLength(2);
    expect(PROOF).toContain(`settings(version) as (values (${KILLS_CHECK_VERSION}))`);
  });

  it("only reads, in one state, and no private field or stored answer", () => {
    const code = PROOF.replace(/--.*$/gm, "");
    expect(code).toContain("begin transaction isolation level repeatable read read only;");
    expect(code.split(";").filter((s) => s.trim())).toHaveLength(5);
    expect(code).not.toMatch(/\b(insert|update|delete|create|drop|truncate|alter|copy|grant)\b/i);
    expect(code).not.toMatch(
      /raw_json|avatar|member_x|member_y|last_online|last_seen|joined_at|online|daily_h|daily_t/,
    );
  });

  it("needs a full pass for every End, at this version, not only for the first", async () => {
    await store(0);
    expect(overall(await proof())).toMatchObject({ ends: 1, proven: 0 });
    expect(await killsCheck(db, DEPS)).toBe("pass");
    const rows = await proof();
    expect(overall(rows)).toMatchObject({ ends: 1, proven: 1, off_list: 0, stopped: 0 });
    expect(part(rows, "check")[0]?.detail).toMatchObject({
      result: "pass",
      same_snapshots: true,
      ranges: 7,
    });
    // A second End that wasn't checked.
    await store(1);
    expect(overall(await proof())).toMatchObject({ ends: 2, proven: 1 });
  });

  it("stops counting an End whose readings changed after its check, and only that one", async () => {
    const first = await store(0);
    expect(await killsCheck(db, DEPS)).toBe("pass");
    const second = await store(1);
    const change = (ids: Map<string, number>) =>
      db
        .update(snapshots)
        .set({ status: "partial" })
        .where(eq(snapshots.id, ids.get("start") ?? -1));
    // Another End's reading changing leaves this End proven.
    await change(second.ids);
    const other = await proof();
    expect(overall(other)).toMatchObject({ proven: 1 });
    expect(part(other, "check").map((r) => r.detail.same_snapshots)).toEqual([true, false]);
    await change(first.ids);
    const changed = await proof();
    expect(overall(changed)).toMatchObject({ proven: 0 });
    expect(part(changed, "check").map((r) => r.detail.same_snapshots)).toEqual([false, false]);
  });

  it("counts every row off the list, which stops the proof", async () => {
    const extra = { ...row(99, 0, { 77: 5 }), isFresh: false };
    await store(
      0,
      READINGS.map((r) => (r.key === "start" ? { ...r, rows: [...r.rows, extra] } : r)),
    );
    expect(await killsCheck(db, DEPS)).toBe("not_proven");
    expect(overall(await proof())).toMatchObject({ ends: 1, proven: 0, off_list: 1 });
  });

  it.each([
    ["never ran", "no reading"],
    ["is running", "running"],
  ])("isn't ready while a public window with figures has an End that %s", async (_name, end) => {
    await store(0);
    expect(await killsCheck(db, DEPS)).toBe("pass");
    expect(overall(await proof())).toMatchObject({ ends: 1, proven: 1, no_end: 0, off_list: 0 });
    const extra = row(99, 60, { 5: 1 });
    const { eventId } = await storeEvent(db, {
      day: 1,
      expected: [RED, BLUE, GREEN],
      readings: [
        ...READINGS.slice(0, 2).map((r, i) => (i === 1 ? { ...r, rows: [...r.rows, extra] } : r)),
        ...(end === "running" ? READINGS.slice(4) : []),
      ],
      status: { end: "running" },
    });
    expect((await eventKills(db, eventId, "start", "end"))?.to).toBe("2026-01-01T14:00Z");
    const rows = await proof();
    expect(overall(rows)).toMatchObject({ ends: 1, proven: 1, no_end: 1, off_list: 1 });
    expect(part(rows, "no_end")).toEqual([
      { part: "no_end", item: `${eventId} w1`, detail: { end, off_list: 1 } },
    ]);
    // An event that isn't public isn't in it.
    await db.update(events).set({ visibility: "admin" }).where(eq(events.id, eventId));
    expect(overall(await proof())).toMatchObject({ no_end: 0, off_list: 0 });
  });

  it("isn't ready between two windows, while a public event is on", async () => {
    const hours = (n: number) => new Date(Date.now() + n * 3_600_000);
    const one = READINGS.map((r) => (r.key === "end" ? { ...r, key: "w1-end" } : r));
    await storeEvent(db, {
      day: 0,
      expected: [RED, BLUE, GREEN],
      readings: one,
      values: { beforeAt: hours(-1), afterAt: hours(1) },
    });
    expect(overall(await proof())).toMatchObject({ ends: 1, no_end: 0, events_on: 1 });
    await db.update(events).set({ afterAt: hours(-0.5) });
    expect(overall(await proof())).toMatchObject({ events_on: 0 });
  });

  it("counts an End with nothing usable only when the check proved that", async () => {
    await store(0, [READINGS[0] ?? reading("start", []), reading("end", [])]);
    expect(await killsCheck(db, DEPS)).toBe("pass");
    expect(overall(await proof())).toMatchObject({ ends: 1, proven: 1 });
    // The same row without that proof, or with none of its work done, is not a pass.
    const set = (change: object) =>
      db.update(runLogs).set({ data: sql`${runLogs.data} || ${JSON.stringify(change)}::jsonb` });
    for (const change of [{ nothing_usable: false }, { nothing_usable: true, readings: 0 }]) {
      await set(change);
      expect(overall(await proof())).toMatchObject({ ends: 1, proven: 0 });
    }
    await truncateAll(db);
    await store();
    expect(await killsCheck(db, DEPS)).toBe("pass");
    for (const name of ["alliances", "members", "timelines"]) {
      await set({ [name]: 0 });
      expect(overall(await proof()), name).toMatchObject({ ends: 1, proven: 0 });
      await set({ [name]: 1 });
    }
    expect(overall(await proof())).toMatchObject({ ends: 1, proven: 1 });
  });

  it("never counts an End whose check said mismatch or not_proven", async () => {
    await store();
    expect(await killsCheck(db, DEPS)).toBe("pass");
    expect(overall(await proof())).toMatchObject({ ends: 1, proven: 1 });
    for (const result of ["mismatch", "not_proven"]) {
      await db
        .update(runLogs)
        .set({ data: sql`${runLogs.data} || ${JSON.stringify({ result })}::jsonb` });
      expect(overall(await proof()), result).toMatchObject({ ends: 1, proven: 0 });
    }
  });

  it("counts a never-sent member whose kills another stored row has", async () => {
    await store();
    const none = { never_sent_members: 1, never_sent_with_kills_elsewhere: 0, stopped: 0 };
    expect(overall(await proof())).toMatchObject(none);
    await storeEvent(db, {
      day: 1,
      expected: [RED],
      readings: [reading("start", [row(RED, 0, { 11: 1500 })])],
    });
    expect(overall(await proof())).toMatchObject({
      ...{ never_sent_with_kills_elsewhere: 1, never_sent_above_1000_elsewhere: 1, stopped: 1 },
    });
  });

  it("adds up the reasons and hidden figures of the check's rows, and gives its own reasons", async () => {
    await store(0);
    await killsCheck(db, DEPS);
    const rows = await proof();
    const saved = part(rows, "counts");
    expect(saved).toHaveLength(1);
    expect(saved[0]?.detail).toHaveProperty("overlap_only");
    const own = part(rows, "range").flatMap((r) => r.detail.why as string[]);
    expect(saved[0]?.detail).toMatchObject({
      not_read: own.filter((w) => w === "not_read").length,
      overlap: own.filter((w) => w === "overlap").length,
    });
  });

  it("gives each alliance's figures as the reader does, and no member", async () => {
    const { eventId } = await store();
    const rows = await proof();
    const result = await eventKills(db, eventId, "start", "end");
    for (const a of result?.alliances ?? [])
      expect(
        part(rows, "figure").find((r) => r.item === `${eventId} w1 | start → end | ${a.tag}`)
          ?.detail,
      ).toMatchObject({
        ...{ gain: a.gain, counted: a.counted, unresolved: a.unresolved, never: a.never },
        ...{ best: a.place?.[0] ?? null, worst: a.place?.[1] ?? null },
      });
    const text = JSON.stringify(rows);
    expect(text).toContain("| T1");
    expect(text).not.toMatch(/Member|Alliance \d|"uid"|secret|photos|73190000/);
  });
});
