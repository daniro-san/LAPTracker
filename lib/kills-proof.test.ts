// scripts/kills-proof.sql (D173, issue 929, part V3): it holds the check's two texts word for word, its old
// figures are the ones today's readers show, and it has a cause for every difference. Invented data on PGlite.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { TEST_ENV } from "./app-context.test-helpers";
import { delta, windowedStartRows } from "./compute";
import type { Db } from "./db";
import { openTestDb, truncateAll } from "./db.test-helpers";
import type { KillsReading } from "./kills";
import { KILLS_CHECK_VERSION, killsCheck } from "./kills-check";
import { KILLS_CALC_SQL, KILLS_PLAN_SQL } from "./kills-check-sql";
import { READINGS } from "./kills-check.test-helpers";
import { BLUE, GREEN, reading, RED, row } from "./kills.test-helpers";
import { memberChange } from "./kvk";
import { whoCarried } from "./queries/carried";
import { getEventDetail } from "./queries/events";
import { killsRange, rangeReads } from "./queries/kills-range";
import { storeEvent } from "./queries/kills.test-helpers";
import { progressRows } from "./queries/live";
import { memberMovers } from "./queries/movers";
import { memberTurnout, memberTurnoutSoFar } from "./queries/turnout";
import { allianceSnapshots } from "./schema";

const PROOF = readFileSync(join(import.meta.dirname, "../scripts/kills-proof.sql"), "utf8");

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

type Detail = Record<string, number | string | null>;
type ReportRow = { part: string; item: string; detail: Detail };

/** The file as it is, every statement of it: its one result. */
async function proof(): Promise<ReportRow[]> {
  const client = (db as unknown as { $client: PGlite }).$client;
  const results = await client.exec(PROOF);
  return results.flatMap((r) => r.rows as ReportRow[]);
}
const part = (rows: ReportRow[], name: string) => rows.filter((r) => r.part === name);
const overall = (rows: ReportRow[]) => part(rows, "proof")[0]?.detail;
/** A rule's old figure per alliance tag at one label; an unchanged figure isn't listed. */
const changed = (rows: ReportRow[], rule: string, label = "Start to End") =>
  new Map(
    part(rows, "difference")
      .filter((r) => r.item.startsWith(`${rule} | `) && r.item.includes(` | ${label} | `))
      .map((r) => [r.item.split(" | ")[3] ?? "", r.detail]),
  );
const sumOf = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const checkAt = (day: string) => ({ now: () => new Date(day), env: TEST_ENV });

/** Window 1 is READINGS; window 2 has someone new, someone gone, a switch and a missing value. */
const TWO_WINDOWS: KillsReading[] = [
  ...READINGS.map((r) => (r.key === "end" ? { ...r, key: "w1-end" } : r)),
  reading(
    "w2-start",
    [
      row(RED, 700, { 1: 73_190_090, 3: 20, 5: 99, 7: 8, 11: null }),
      row(BLUE, 701, { 20: 170, 21: 12, 2: 41 }),
      row(GREEN, 701, { 30: 5, 6: 9 }),
    ],
    2,
  ),
  reading("2026-01-02T01:00Z", [row(RED, 710, { 1: 73_190_093, 3: 20, 8: 6 })], 2),
  reading(
    "end",
    [
      row(RED, 715, { 1: 73_190_100, 3: null, 5: 99, 8: 6, 2: 50, 11: null }),
      row(BLUE, 716, { 20: 190, 21: 15 }),
      row(GREEN, 716, { 30: 7, 6: 30 }),
    ],
    2,
  ),
];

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
});

describe.each([
  ["one window", READINGS],
  ["two windows", TWO_WINDOWS],
])("an event with %s", (_name, readings) => {
  const store = () => storeEvent(db, { day: 0, expected: [RED, BLUE, GREEN], readings });

  /** The report, and the event as today's readers take it. */
  async function both() {
    const { eventId, ids } = await store();
    const detail = await getEventDetail(db, eventId);
    if (!detail) throw new Error("no detail");
    const phase = (name: "before" | "after") => {
      const found = detail.snapshots.find((x) => x.phase === name);
      if (!found) throw new Error(`no ${name}`);
      return found;
    };
    const rows = await proof();
    const old = (rule: string) => part(rows, "rule").find((r) => r.item === rule)?.detail.old;
    return { eventId, ids, detail, rows, old, start: phase("before"), end: phase("after") };
  }

  it("gives the ledger's total change its old figure", async () => {
    const { rows, detail, start, end } = await both();
    const ours = changed(rows, "total");
    for (const from of windowedStartRows(start.alliances, detail.between ?? [])) {
      const to = end.alliances.find((x) => x.unionId === from.unionId);
      const real = to && delta(from, to);
      expect(ours.get(`T${from.unionId}`)?.old, `total ${from.unionId}`).toBe(real?.kills);
    }
  });

  it("gives War turnout and kill share their old figures", async () => {
    const { rows, detail, old } = await both();
    const turnout = await memberTurnout(db, detail.snapshots, detail.between);
    const real = new Map(turnout?.withKills.map((t) => [t.tag, t.gained]));
    expect(old("turnout")).toBe(sumOf([...real.values()]));
    for (const [tag, d] of changed(rows, "turnout")) expect(d.old, tag).toBe(real.get(tag));
    const carried = await whoCarried(db, detail, turnout);
    expect(old("share")).toBe(carried?.totals.killsGained);
  });

  it("gives Kills by time and Movers their old figures", async () => {
    const { eventId, detail, old } = await both();
    const reads = (await rangeReads(db, eventId)) ?? [];
    const [first, last] = [reads[0], reads.at(-1)];
    if (!first || !last) throw new Error("no readings");
    expect(old("range")).toBe((await killsRange(db, eventId, first, last)).total);
    // Movers lists five members at most, so each alliance is asked for on its own.
    const lists = await Promise.all(
      [RED, BLUE, GREEN].map((id) => memberMovers(db, detail.snapshots, detail.between, id)),
    );
    const gains = lists.flatMap((l) => l?.killsGains ?? []);
    for (const l of lists) expect(l?.killsGains.length).toBeLessThan(5);
    expect(old("movers")).toBe(sumOf(gains.map((m) => m.delta)));
  });

  it("gives the matchup's side its old figure, for an event of one window", async () => {
    const { old } = await both();
    const list = (key: string, unionId: number) => {
      const members = readings
        .find((r) => r.key === key)
        ?.rows.find((r) => r.unionId === unionId)?.members;
      const kills = (members ?? []).map((m) => m.kills);
      return { uids: (members ?? []).map((m) => m.uid), kills, might: kills.map(() => 1) };
    };
    const real = [RED, BLUE, GREEN].map(
      (id) => memberChange(list("start", id), list("end", id)).kills,
    );
    expect(old("matchup")).toBe(readings === READINGS ? sumOf(real) : undefined);
  });

  it("gives War turnout so far its old figure at the newest sample", async () => {
    const { eventId, rows, start } = await both();
    const label = readings.findLast((r) => r.key.includes("T"))?.key ?? "";
    const real = await memberTurnoutSoFar(db, eventId, start.id);
    const ours = changed(rows, "live_turnout", label);
    expect(ours.size).toBeGreaterThan(0);
    for (const [tag, d] of ours)
      expect(d.old, tag).toBe(real?.withKills.find((t) => t.tag === tag)?.gained ?? 0);
  });

  it("gives the live rules the figures today's reader shows at each sample", async () => {
    const { eventId, ids } = await store();
    const rows = await proof();
    const stored = await progressRows(db, eventId);
    for (const [key, id] of [...ids].filter(([k]) => k.includes("T"))) {
      for (const [tag, d] of changed(rows, "live", key)) {
        const now = stored.find((r) => r.snapshotId === id && `T${r.unionId}` === tag);
        // A missing alliance kept its newest figure: the next test's cause, not this one's.
        if (now) expect(d.old, `live ${key} ${tag}`).toBe(now.gained);
      }
      for (const [tag, d] of changed(rows, "step", key)) {
        const now = stored.find((r) => r.snapshotId === id && `T${r.unionId}` === tag);
        if (d.old !== 0) expect(d.old, `step ${key} ${tag}`).toBe(now?.step);
      }
    }
  });

  it("has a cause for every difference, and the amounts add up", async () => {
    await store();
    const rows = await proof();
    expect(overall(rows)).toMatchObject({ unexplained: 0, amounts_that_do_not_add_up: 0 });
    expect(Number(overall(rows)?.changed)).toBeGreaterThan(0);
    const details = part(rows, "difference").map((r) => r.detail);
    const causes = ["joins", "leaves", "nulls", "conflicts", "duplicates", "missing_alliance"];
    const all = [...causes, "switches", ...(readings === TWO_WINDOWS ? ["windows"] : [])];
    for (const cause of all)
      expect(
        details.some((d) => d[cause] !== 0),
        cause,
      ).toBe(true);
    for (const d of details)
      expect(Number(d.old) - Number(d.new)).toBe(
        sumOf([...causes, "switches", "windows", "unexplained"].map((c) => Number(d[c]))),
      );
  });
});

describe("the verdict", () => {
  const store = () => storeEvent(db, { day: 0, expected: [RED, BLUE, GREEN], readings: READINGS });

  it("needs a full pass of the check for every End, at this version and this finished time", async () => {
    await store();
    expect(overall(await proof())).toMatchObject({ ends: 1, passed_in_full: 0 });
    expect(await killsCheck(db, checkAt("2026-12-08T12:00:00Z"))).toBe("pass");
    const rows = await proof();
    expect(overall(rows)).toMatchObject({ ends: 1, passed_in_full: 1, old_rules_compared: 9 });
    expect(part(rows, "check")[0]?.detail).toMatchObject({ result: "pass", planned_now: 7 });
    await storeEvent(db, { day: 1, expected: [RED, BLUE, GREEN], readings: READINGS });
    expect(overall(await proof())).toMatchObject({ ends: 2, passed_in_full: 1 });
  });

  it("calls a stored total that isn't its members' sum unexplained", async () => {
    await store();
    const [end] = await db
      .select({ id: allianceSnapshots.id, total: allianceSnapshots.totalKills })
      .from(allianceSnapshots)
      .where(eq(allianceSnapshots.unionId, RED));
    await db
      .update(allianceSnapshots)
      .set({ totalKills: (end?.total ?? 0) + 5 })
      .where(eq(allianceSnapshots.id, end?.id ?? -1));
    const rows = await proof();
    expect(overall(rows)).toMatchObject({ unexplained: 1, amounts_that_do_not_add_up: 0 });
    expect(changed(rows, "total").get("T1")).toMatchObject({ unexplained: -5 });
  });

  it("counts a never-sent member whose kills another stored row has", async () => {
    await store();
    expect(overall(await proof())).toMatchObject({
      never_sent_members: 1,
      never_sent_with_kills_elsewhere: 0,
    });
    await storeEvent(db, {
      day: 1,
      expected: [RED],
      readings: [reading("start", [row(RED, 0, { 11: 1500 })])],
    });
    expect(overall(await proof())).toMatchObject({
      never_sent_with_kills_elsewhere: 1,
      never_sent_above_1000_elsewhere: 1,
    });
  });

  it("returns tags, totals, counts and causes, and no member", async () => {
    await store();
    const rows = await proof();
    const text = JSON.stringify(rows);
    expect(text).toContain("| T1");
    // Not one name; and member 1's lifetime kills are in no figure.
    expect(text).not.toMatch(/Member|Alliance \d|"uid"|secret|photos/);
    expect(text).not.toContain("73190000");
  });
});
