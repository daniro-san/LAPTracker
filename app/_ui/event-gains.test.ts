// D173 on the event pages (issue 929, PR D), with `D173_FIGURES_ON` forced on: the ledger and its link cards,
// the live strip and standings, and the alliance page all show lib/kills.ts's gain for the same readings.
// Invented events on PGlite, read through the pages' own loaders and the D143 cache.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { testContext } from "@/lib/app-context.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import type { KillsReading } from "@/lib/kills";
import { eventKills } from "@/lib/queries/kills";
import { storeEvent } from "@/lib/queries/kills.test-helpers";

const holder: { ctx: AppContext | null; on: boolean } = { ctx: null, on: true };
vi.mock("@/lib/kills-switch", () => ({
  get D173_FIGURES_ON() {
    return holder.on;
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
vi.mock("@/lib/flags", () => ({ isOn: async () => false }));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));

const { eventCardRows, loadProgress } = await import("./event-page");
const { loadAlliance } = await import("./alliance-page");

vi.setConfig({ testTimeout: 60_000 });

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.ctx = testContext(db).ctx;
  holder.on = true;
});

const DAY = 1;
const T0 = Date.UTC(2026, 0, 1 + DAY, 12);
const at = (minutes: number) => T0 + minutes * 60_000;
type Members = [uid: number, kills: number | null][];
const row = (unionId: number, minutes: number, members: Members) => ({
  unionId,
  tag: `T${unionId}`,
  name: `Alliance ${unionId}`,
  at: at(minutes),
  totalKills: members.reduce((s, [, k]) => s + (k ?? 0), 0),
  members: members.map(([uid, kills]) => ({ uid, name: `P${uid}`, kills })),
});
const slot = (minutes: number) => new Date(at(minutes)).toISOString().slice(0, 16) + "Z";

/**
 * Alliance 1: 11 stays (+100 at the End), 12 leaves, 13 joins with 5M lifetime kills, 14's kills are unknown at
 * the End, and 21 switches in from alliance 2. Alliance 2: 22 stays (+60). Alliance 3: 31 stays (+30), and the
 * newest sample missed it.
 */
const READINGS: KillsReading[] = [
  {
    key: "start",
    window: 1,
    rows: [
      row(1, 0, [
        [11, 1000],
        [12, 2000],
        [14, 500],
      ]),
      row(2, 0, [
        [21, 3000],
        [22, 700],
      ]),
      row(3, 0, [[31, 10]]),
    ],
  },
  {
    key: slot(15),
    window: 1,
    rows: [
      row(1, 14, [
        [11, 1040],
        [12, 2000],
        [14, 520],
      ]),
      row(2, 14, [
        [21, 3005],
        [22, 710],
      ]),
      row(3, 14, [[31, 15]]),
    ],
  },
  {
    key: slot(30),
    window: 1,
    rows: [
      row(1, 29, [
        [11, 1080],
        [14, 540],
        [21, 3008],
      ]),
      row(2, 29, [[22, 720]]),
    ],
  },
  {
    key: "end",
    window: 1,
    rows: [
      row(1, 119, [
        [11, 1100],
        [13, 5_000_000],
        [14, null],
        [21, 3010],
      ]),
      row(2, 119, [[22, 760]]),
      row(3, 119, [[31, 40]]),
    ],
  },
];

const store = (readings: readonly KillsReading[]) =>
  storeEvent(db, { day: DAY, expected: [1, 2, 3], readings });

const byAlliance = (
  rows: { unionId: number; metrics: { label: string; delta: number | null }[] }[],
) => new Map(rows.map((r) => [r.unionId, r.metrics.find((m) => m.label === "Kills")?.delta]));

describe("the event pages on D173's kills gained", () => {
  it("count only members in the alliance at both readings, at the End, on the ledger, cards and alliance page", async () => {
    const { eventId } = await store(READINGS);
    const truth = await eventKills(db, eventId, "start", "end");
    const expected = new Map(truth?.alliances.map((a) => [a.unionId, a.gain]));
    // The joiner's 5M, the switcher and the unknown value add nothing; the leaver takes nothing away.
    expect(expected).toEqual(
      new Map([
        [1, 100],
        [2, 60],
        [3, 30],
      ]),
    );
    const cards = await eventCardRows(eventId);
    expect(byAlliance(cards?.rows ?? [])).toEqual(expected);
    for (const unionId of [1, 2, 3]) {
      const page = await loadAlliance(eventId, unionId);
      expect(page?.gains?.alliances.find((a) => a.unionId === unionId)?.gain).toBe(
        expected.get(unionId),
      );
    }
  });

  it("show the newest reading while the event runs, with no gain for the alliance it missed", async () => {
    const { eventId } = await store(READINGS.slice(0, 3));
    const truth = await eventKills(db, eventId, "start", "end");
    expect(truth?.to).toBe(slot(30));
    const progress = await loadProgress({ id: eventId, snapshots: [] }, new Date(at(40)));
    const shown = new Map(progress?.standings.map((s) => [s.unionId, s.change?.kills ?? null]));
    expect(shown).toEqual(new Map(truth?.alliances.map((a) => [a.unionId, a.gain])));
    expect(shown).toEqual(
      new Map([
        [1, 120],
        [2, 20],
        [3, null],
      ]),
    );
    expect(progress?.standings.map((s) => s.unionId)).toEqual([1, 2, 3]);
    expect(progress?.killsTotal).toBe(truth?.server.gain);
  });

  it("show no kills change across two windows, never the sum with the time between them", async () => {
    const two: KillsReading[] = [
      { ...(READINGS[0] as KillsReading), window: 1 },
      { key: "w1-end", window: 1, rows: [row(1, 44, [[11, 1010]]), row(2, 44, [[22, 701]])] },
      { key: "w2-start", window: 2, rows: [row(1, 600, [[11, 9000]]), row(2, 600, [[22, 900]])] },
      { key: "end", window: 2, rows: [row(1, 660, [[11, 9050]]), row(2, 660, [[22, 905]])] },
    ];
    const { eventId } = await store(two);
    expect(await eventKills(db, eventId, "start", "end")).toBeNull();
    const cards = await eventCardRows(eventId);
    expect([...byAlliance(cards?.rows ?? []).values()].every((d) => d === null)).toBe(true);
  });

  it("keep today's figures while the switch is off: the stored totals' change", async () => {
    holder.on = false;
    const { eventId } = await store(READINGS);
    const cards = await eventCardRows(eventId);
    expect(byAlliance(cards?.rows ?? []).get(1)).toBe(5_000_000 + 1100 + 3010 - 3500);
    expect((await loadAlliance(eventId, 1))?.gains).toBeUndefined();
  });
});
