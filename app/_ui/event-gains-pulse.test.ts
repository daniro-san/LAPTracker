// D173 (issue 929, PR D4), with `D173_FIGURES_ON` forced on and off: the pulse on the event page and the fight
// clock's slots take each interval's kills from lib/kills.ts's server total for its two readings
// (`killsTotals`), with each alliance's part. A missed reading leaves that alliance out, data of different times
// leaves the interval missing, and the time between two windows is never counted. No share: the total and the
// bars count different people (orchestrator, 2026-11-30). Off, every slot is today's. Invented events on
// PGlite.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { TEST_ENV, testContext } from "@/lib/app-context.test-helpers";
import { en } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import type { KillsReading } from "@/lib/kills";
import { eventPulses } from "@/lib/queries/fight-clock";
import { killsTotals } from "@/lib/queries/kills";
import { storeEvent, storeRow } from "@/lib/queries/kills.test-helpers";
import { pulsePairs } from "@/lib/queries/live";
import { snapshots } from "@/lib/schema";

import { at, DAY, READINGS, row, slot, T0 } from "./event-gains.test-helpers";
import { makeClock } from "./format";
import { busiestText } from "./PulseStrip";

const holder: { ctx: AppContext | null; on: boolean; paused: boolean } = {
  ctx: null,
  on: true,
  paused: false,
};
vi.mock("@/lib/kills-switch", () => ({
  get D173_FIGURES_ON() {
    return holder.on;
  },
  get KILLS_GAINS_PAUSED() {
    return holder.paused;
  },
}));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));
vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  getEnv: () => holder.ctx?.env,
}));
vi.mock("@/lib/flags", async (original) => ({
  ...(await original<typeof import("@/lib/flags")>()),
  isOn: async () => false,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "accept-language": "en" }),
}));

const { loadProgress, pulseOptions } = await import("./event-page");

vi.setConfig({ testTimeout: 60_000 });

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.ctx = testContext(db, { ...TEST_ENV, SAMPLE_EVERY_MIN: 15 }).ctx;
  holder.on = true;
  holder.paused = false;
});

const store = (readings: readonly KillsReading[]) =>
  storeEvent(db, { day: DAY, expected: [1, 2, 3], readings });

/** The event page's pulse while the event runs: each interval's kills and parts. */
async function pagePulse(eventId: number) {
  const progress = await loadProgress({ id: eventId, snapshots: [] }, new Date(at(40)));
  return progress?.pulse.map((s) => [s.state, s.kills, s.parts.map((p) => [p.unionId, p.kills])]);
}

/** The fight clock's slots of the event: kills and share. */
async function clockSlots(eventId: number) {
  const [pulse] = await eventPulses(db, [{ id: eventId, done: false }], pulseOptions());
  return pulse?.clock?.slots.map((s) => [s.state, s.kills, s.share]);
}

/** lib/kills.ts's totals of the same intervals, read by themselves. */
async function truthOf(eventId: number, pairs: { from: string; to: string }[]) {
  const totals = await killsTotals(db, eventId, pairs);
  return totals?.map((t) => [
    t?.server.gain ?? null,
    t?.alliances.flatMap((a) => (a.gain === null ? [] : [[a.unionId, a.gain]])),
  ]);
}

describe("the pulse and fight clock on D173's kills gained", () => {
  it("take each interval's kills and parts from the server's total for its two readings", async () => {
    const { eventId } = await store(READINGS.slice(0, 3));
    const pulse = await pagePulse(eventId);
    // Start → 12:15: 11 +40, 14 +20 and the leaver 12 +0; 21 +5 and 22 +10; 31 +5. 12:15 → 12:30: the
    // switcher 21 and the leaver 12 are in no total, and alliance 3 missed the reading, so it has no part.
    expect(pulse).toEqual([
      [
        "moved",
        80,
        [
          [1, 60],
          [2, 15],
          [3, 5],
        ],
      ],
      [
        "moved",
        70,
        [
          [1, 60],
          [2, 10],
        ],
      ],
    ]);
    const truth = await truthOf(eventId, [
      { from: "start", to: slot(15) },
      { from: slot(15), to: slot(30) },
    ]);
    expect(pulse?.map(([, kills, parts]) => [kills, parts])).toEqual(truth);
    // The fight clock draws the same slots, with no share.
    expect(await clockSlots(eventId)).toEqual([
      ["moved", 80, null],
      ["moved", 70, null],
    ]);
  });

  it("leave an interval missing when its alliances' data times are too far apart", async () => {
    // At 12:15, alliance 3's data is 8 minutes older than the others': no total for either interval.
    const apart = READINGS.slice(0, 3).map((r) =>
      r.key === slot(15)
        ? { ...r, rows: r.rows.map((x) => (x.unionId === 3 ? row(3, 6, [[31, 15]]) : x)) }
        : r,
    );
    const { eventId } = await store(apart);
    expect((await pagePulse(eventId))?.map(([state, kills]) => [state, kills])).toEqual([
      ["missing", null],
      ["missing", null],
    ]);
    expect(await clockSlots(eventId)).toEqual([
      ["missing", null, null],
      ["missing", null, null],
    ]);
  });

  it("count each window by itself, never the time between two windows", async () => {
    const w2 = (minutes: number) => new Date(at(minutes)).toISOString().slice(0, 16) + "Z";
    const two: KillsReading[] = [
      READINGS[0] as KillsReading,
      { key: slot(15), window: 1, rows: [row(1, 14, [[11, 1040]]), row(2, 14, [[22, 710]])] },
      { key: "w1-end", window: 1, rows: [row(1, 29, [[11, 1050]]), row(2, 29, [[22, 711]])] },
      { key: "w2-start", window: 2, rows: [row(1, 600, [[11, 9000]]), row(2, 600, [[22, 900]])] },
      { key: w2(615), window: 2, rows: [row(1, 614, [[11, 9030]]), row(2, 614, [[22, 905]])] },
      { key: w2(630), window: 2, rows: [row(1, 629, [[11, 9050]]), row(2, 629, [[22, 915]])] },
    ];
    const { eventId } = await store(two);
    const progress = await loadProgress({ id: eventId, snapshots: [] }, new Date(at(640)));
    const pulse = progress?.pulse ?? [];
    const pairs = progress ? pulsePairs(pulse, progress.startAt) : [];
    // Only the intervals inside a window are compared: Start → 12:15 of window 1 is +50 (alliance 3 was not
    // read), and 12:15 → 12:30 of window 2 is +30.
    expect(pulse.at(-1)?.kills).toBe(30);
    expect(pairs.at(-1)).toEqual({ from: w2(615), to: w2(630) });
    expect(pulse.filter((s) => s.state !== "missing").map((s) => s.kills)).toEqual([50, 30]);
    // The interval from window 1's last sample to window 2's first stays missing: no pair is asked for it.
    expect(pairs.filter((p) => p !== null)).toHaveLength(2);
  });

  it("keep today's pulse and shares while the switch is off", async () => {
    holder.on = false;
    const { eventId } = await store(READINGS.slice(0, 3));
    // Today: members also in the alliance's latest fresh reading, so the leaver 12 is out and alliance 3's
    // newest is 12:15.
    expect(await pagePulse(eventId)).toEqual([
      [
        "moved",
        75,
        [
          [1, 60],
          [2, 10],
          [3, 5],
        ],
      ],
      [
        "moved",
        70,
        [
          [1, 60],
          [2, 10],
        ],
      ],
    ]);
    const slots = await clockSlots(eventId);
    expect(slots?.map(([state, kills]) => [state, kills])).toEqual([
      ["moved", 75],
      ["moved", 70],
    ]);
  });
});

/** Issue 963's one-window case on D173's figures: 11 gains 1,525 in each of the first two intervals and leaves
 * at 12:45; 12 gains 85 in each of six. The bars hold 11's kills (3,220 in the busiest time), the total doesn't
 * (510). */
const LEFT_WITH_KILLS: KillsReading[] = [0, 15, 30, 45, 60, 75, 90].map((m, i) => ({
  key: i === 0 ? "start" : slot(m),
  window: 1,
  rows: [
    row(1, Math.max(0, m - 1), [
      ...(i < 3 ? [[11, 1000 + 1525 * i] as [number, number]] : []),
      [12, 200 + 85 * i],
    ]),
  ],
}));

/** The busiest time on the event page and the fight clock (compare reads the same `eventPulses`), and the
 * fight clock's sentence. */
async function busiestViews(eventId: number, done: boolean, now: number) {
  const progress = await loadProgress(
    { id: eventId, snapshots: done ? [{ phase: "after" }] : [] },
    new Date(now),
  );
  const [pulse] = await eventPulses(db, [{ id: eventId, done }], pulseOptions());
  const clock = pulse?.clock;
  if (!progress || !clock) throw new Error("no views");
  return {
    ended: progress.ended,
    bars: progress.pulse.map((s) => s.kills),
    total: progress.killsTotal,
    page: progress.busiest && { kills: progress.busiest.kills, share: progress.busiest.share },
    clock: clock.busiest && { kills: clock.busiest.kills, share: clock.busiest.share },
    slotShares: clock.slots.map((s) => s.share),
    text: busiestText(clock, 15, makeClock("en", "UTC"), en, "en"),
  };
}

describe("the busiest time's share on D173's kills gained (issue 963)", () => {
  it("is — live and after the End when someone gained kills and left, with the bars, the busiest time and its kills kept", async () => {
    const { eventId } = await storeEvent(db, {
      day: DAY,
      expected: [1],
      readings: LEFT_WITH_KILLS,
    });
    const live = await busiestViews(eventId, false, at(95));
    // The End: 12 alone, 85 more after the last sample.
    const [end] = await db
      .insert(snapshots)
      .values({
        eventId,
        phase: "after",
        windowN: 1,
        startedAt: new Date(T0),
        finishedAt: new Date(T0),
        status: "complete",
      })
      .returning({ id: snapshots.id });
    await storeRow(db, (end as { id: number }).id, false, row(1, 119, [[12, 795]]));
    holder.ctx = testContext(db, { ...TEST_ENV, SAMPLE_EVERY_MIN: 15 }).ctx;
    const final = await busiestViews(eventId, true, at(150));
    expect([live.ended, final.ended]).toEqual([false, true]);
    for (const v of [live, final]) {
      expect(v.bars).toEqual([1610, 1610, 85, 85, 85, 85]);
      expect(v.total).toBe(510);
      expect(v.page).toEqual({ kills: 3220, share: null });
      expect(v.clock).toEqual({ kills: 3220, share: null });
      expect(v.slotShares.every((s) => s === null)).toBe(true);
      expect(v.text).toContain("· — of the kills");
    }
  });

  it("is — with every gain unknown while the gains are paused", async () => {
    holder.paused = true;
    const { eventId } = await storeEvent(db, {
      day: DAY,
      expected: [1],
      readings: LEFT_WITH_KILLS,
    });
    const v = await busiestViews(eventId, false, at(95));
    expect(v.bars.every((k) => k === null)).toBe(true);
    expect(v.total).toBeNull();
    expect([v.page, v.clock]).toEqual([null, null]);
    expect(v.slotShares.every((s) => s === null)).toBe(true);
  });
});
