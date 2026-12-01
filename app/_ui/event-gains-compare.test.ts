// D173 (issue 929, PR D6), with `D173_FIGURES_ON` forced on and off: Event vs event takes each event's kills
// change from lib/kills.ts's gain from its Start to its End, for the alliances, the members and the player
// view, with no kills percent and a switcher marked; an event's kills total is hidden when its alliances' data
// times don't allow adding them. A joiner's lifetime kills, a leaver and an unknown value add nothing. Off,
// every figure is today's. Invented events on PGlite.
import { createElement } from "react";
import { prerender } from "react-dom/static";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { copy } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import type { KillsReading } from "@/lib/kills";
import { compareEvents } from "@/lib/queries/compare";
import { comparePlayer } from "@/lib/queries/compare-player";
import { eventKills } from "@/lib/queries/kills";
import { storeEvent } from "@/lib/queries/kills.test-helpers";

import { CompareTotals } from "./CompareTotals";
import { READINGS, row } from "./event-gains.test-helpers";
import { makeClock } from "./format";
import { MemberCompareCard } from "./MemberCompare";
import { PlayerCompareCard } from "./PlayerCompare";

const holder = { on: true };
vi.mock("@/lib/kills-switch", () => ({
  get D173_FIGURES_ON() {
    return holder.on;
  },
  KILLS_GAINS_PAUSED: false,
}));

vi.setConfig({ testTimeout: 60_000 });

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.on = true;
});

/** At the End of the second event, alliance 3's data is 8 minutes older than the others'. */
const APART: KillsReading[] = READINGS.map((r) =>
  r.key === "end"
    ? { ...r, rows: r.rows.map((x) => (x.unionId === 3 ? row(3, 111, [[31, 40]]) : x)) }
    : r,
);

/** Two events: the first with D4's readings, the second the same with its End's times apart. */
async function twoEvents() {
  const a = await storeEvent(db, { day: 1, expected: [1, 2, 3], readings: READINGS });
  const b = await storeEvent(db, { day: 2, expected: [1, 2, 3], readings: APART });
  return { a: a.eventId, b: b.eventId };
}

const clock = makeClock("en", "UTC");
const drawn = async (node: Parameters<typeof prerender>[0]) =>
  textOf(await new Response((await prerender(node)).prelude).text());

const kills = (f: { change: { kills: number | null } | null; opening: unknown } | null) => [
  f?.change?.kills ?? null,
  (f?.opening as { kills: number | null } | null)?.kills ?? null,
];

describe("Event vs event on D173's kills gained", () => {
  it("take each alliance's kills change from its gain, with no percent", async () => {
    const { a, b } = await twoEvents();
    const data = await compareEvents(db, a, b);
    const truth = await eventKills(db, a, "start", "end");
    const byId = new Map(data?.alliances.map((r) => [r.unionId, r]));
    // 1: 11's +100 only (the joiner's 5M, the leaver, 14's unknown End and the switcher add nothing).
    expect([1, 2, 3].map((u) => kills(byId.get(u)?.a ?? null))).toEqual([
      [100, null],
      [60, null],
      [30, null],
    ]);
    expect([1, 2, 3].map((u) => byId.get(u)?.a?.change?.kills)).toEqual(
      [1, 2, 3].map((u) => truth?.alliances.find((x) => x.unionId === u)?.gain),
    );
  });

  it("hide an event's kills total when its alliances' data times don't allow adding them, and say why", async () => {
    const { a, b } = await twoEvents();
    const data = await compareEvents(db, a, b);
    if (!data) throw new Error("no comparison");
    expect([data.totals.a.kills, data.totals.b.kills]).toEqual([190, null]);
    expect([data.totals.a.openingKills, data.totals.b.openingKills]).toEqual([null, null]);
    expect(data.totals.why).toEqual(["times_apart"]);
    const text = await drawn(createElement(CompareTotals, { data, clock, copy }));
    expect(text).toContain("No places or total: the alliances' data is from different times.");
  });

  it("take each member's own gain in the alliance's view", async () => {
    const { a, b } = await twoEvents();
    const data = await compareEvents(db, a, b, 1);
    const truth = await eventKills(db, a, "start", "end");
    const member = (uid: number) => data?.members?.find((m) => m.uid === uid);
    expect([11, 14].map((uid) => kills(member(uid)?.a ?? null))).toEqual([
      [100, null],
      [null, null],
    ]);
    expect(member(11)?.a?.change?.kills).toBe(truth?.members.find((m) => m.uid === 11)?.gain);
    const m11 = member(11);
    if (!data || !m11) throw new Error("no member");
    const card = await drawn(createElement(MemberCompareCard, { m: m11, data, clock, copy }));
    expect(card).not.toContain("changed alliance");
  });

  it("take the player view's own gain, marking a change of alliance", async () => {
    const { a, b } = await twoEvents();
    const player = await comparePlayer(db, a, b, 21);
    if (!player) throw new Error("no player");
    expect([player.player.a?.change?.kills, player.player.a?.switched]).toEqual([10, true]);
    const own = await drawn(createElement(PlayerCompareCard, { data: player, clock, copy }));
    expect(own).toContain("▲ + 10 10 · changed alliance");
  });

  it("leave every kills change unknown across two windows", async () => {
    const two: KillsReading[] = [
      READINGS[0] as KillsReading,
      { key: "w1-end", window: 1, rows: [row(1, 44, [[11, 1010]]), row(2, 44, [[22, 701]])] },
      { key: "w2-start", window: 2, rows: [row(1, 600, [[11, 9000]]), row(2, 600, [[22, 900]])] },
      { key: "end", window: 2, rows: [row(1, 660, [[11, 9050]]), row(2, 660, [[22, 905]])] },
    ];
    const x = await storeEvent(db, { day: 1, expected: [1, 2], readings: two });
    const y = await storeEvent(db, { day: 2, expected: [1, 2, 3], readings: READINGS });
    const data = await compareEvents(db, x.eventId, y.eventId);
    expect(data?.alliances.map((r) => r.a?.change?.kills ?? null)).toEqual([null, null, null]);
  });

  it("keep today's figures while the switch is off", async () => {
    holder.on = false;
    const { a, b } = await twoEvents();
    const data = await compareEvents(db, a, b, 1);
    // Today: the stored totals' change (the joiner's 5M lifetime kills included) and its percent base.
    expect(kills(data?.alliances[0]?.a ?? null)).toEqual([5_000_610, 3500]);
    expect(data?.totals).not.toHaveProperty("why");
    const player = await comparePlayer(db, a, b, 21);
    expect(player?.player.a).not.toHaveProperty("switched");
  });
});
