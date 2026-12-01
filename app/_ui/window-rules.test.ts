// Events with two windows, on PGlite with the real readers (D160, D15 and D69 amendments of 2026-11-28, issue
// 954): unknown kills and missing readings give the same figure in every view, live and final, never a 0; the
// pulse only counts alliances with a total and has no share; the split's people are its amounts' people.
// Figures: window-gap.test-helpers.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { windowedStartRows } from "@/lib/compute";
import { en } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import { topGains } from "@/lib/notify";
import { allianceHistory, playerHistory } from "@/lib/queries";
import { compareEvents } from "@/lib/queries/compare";
import { comparePlayer } from "@/lib/queries/compare-player";
import { killsRange, rangeReads } from "@/lib/queries/kills-range";
import { playerEventReadings, throughEvent } from "@/lib/queries/player-event";
import { memberTurnoutSoFar } from "@/lib/queries/turnout";
import { fill } from "@/lib/words";

import { totalsMetrics } from "./alliance-totals";
import { makeClock } from "./format";
import { LiveSections } from "./LiveProgress";
import { change } from "./member-views";
import { busiestText, clockHeadline } from "./PulseStrip";
import { SplitMark } from "./SplitMark";
import {
  killsOf,
  seedWindows,
  still,
  utc,
  viewsFor,
  type Options,
  type Rosters,
} from "./window-gap.test-helpers";

// This file covers the rule kept behind D173's switch while it is off (lib/kills-switch.ts). Its fixtures carry
// no event list or newer tracker times, so with the switch on their kills gains are unknown, as D173 intends;
// the figures with it on are tested in app/_ui/event-gains*.test.ts and lib/queries/kvk.test.ts.
vi.mock("@/lib/kills-switch", () => ({ D173_FIGURES_ON: false, KILLS_GAINS_PAUSED: false }));

vi.mock("@/lib/flags", () => ({ isOn: async () => false }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const clock = makeClock("en-GB", "Etc/GMT+2");
const seed = (o?: Options) => seedWindows(db, o);
const { progressOf, clockOf, pageOf, rowsOf, allianceOf } = viewsFor(() => db);

/** Alliance 1's kills gained in the standings and War turnout, live. */
async function liveKills(id: number, now: string) {
  const { turnout } = await pageOf(id);
  return {
    standings: (await progressOf(id, now))?.standings.find((s) => s.unionId === 1)?.change?.kills,
    turnout: turnout?.withKills.find((t) => t.unionId === 1)?.gained,
  };
}

/** The kills change of the mover `is` picks; undefined when it is not ranked. */
const moved = <R>(
  list: readonly { row: R; delta: number }[] | undefined,
  is: (row: R) => boolean,
) => list?.find((m) => is(m.row))?.delta;

/** The known figures added up; null when none is known. */
const knownSum = (xs: (number | null)[]) =>
  xs.reduce((sum, x) => (x === null ? sum : (sum ?? 0) + x), null);

/** The whole event's Kills by time for alliance 1. */
async function killsByTime(id: number) {
  const reads = (await rangeReads(db, id)) ?? [];
  const [first, last] = [reads[0], reads.at(-1)];
  if (!first || !last) throw new Error("no readings");
  return killsRange(db, id, first, last, 1);
}

/** Alliance 1's kills gained in every view that reads the event page's detail, with an End. */
async function pageKills(id: number) {
  const { detail, movers, turnout } = await pageOf(id);
  const side = (phase: string) => detail.snapshots.find((s) => s.phase === phase)?.alliances ?? [];
  const from = windowedStartRows(side("before"), detail.between ?? []);
  return {
    ledger: (await rowsOf(id)).find((r) => r.unionId === 1)?.metrics[1]?.delta,
    movers: moved(movers.alliances?.killsGains, (r) => r.unionId === 1),
    discord: moved(topGains(side("after"), from, "kills"), (r) => r.a.unionId === 1),
    turnout: turnout?.withKills.find((t) => t.unionId === 1)?.gained,
  };
}

/** Alliance 1's kills gained in every view of an event with an End. */
async function finalKills(id: number) {
  const { detail, can, views } = await allianceOf(id);
  const compared = await compareEvents(db, id, id);
  const during = await progressOf(id, "15:30");
  return {
    ...(await pageKills(id)),
    summary: totalsMetrics(detail, can, undefined, en)[1]?.delta,
    compare: compared?.alliances.find((a) => a.unionId === 1)?.b?.change?.kills,
    history: (await allianceHistory(db, 1))[0]?.inEvent?.kills,
    members: knownSum(views.map((m) => change(m, "kills", can))),
    killsByTime: (await killsByTime(id)).total,
    during: during?.standings.find((s) => s.unionId === 1)?.change?.kills,
  };
}

/** Alliance 1's might change in the same views, where they have one; the standings' is apart. */
async function finalMight(id: number) {
  const isOne = (a: { unionId: number }) => a.unionId === 1;
  const { detail, can } = await allianceOf(id);
  const [row] = (await rowsOf(id)).filter(isOne);
  const [compared] = (await compareEvents(db, id, id))?.alliances.filter(isOne) ?? [];
  return {
    ledger: row?.metrics[0]?.delta,
    summary: totalsMetrics(detail, can, undefined, en)[0]?.delta,
    compare: compared?.b?.change?.power,
    history: (await allianceHistory(db, 1))[0]?.inEvent?.power,
    movers: moved((await pageOf(id)).movers.alliances?.mightLosses, isOne),
  };
}

/** Member 11's kills gained in every view that names them; null for "—" or not ranked. */
async function finalKillsOf11(id: number) {
  const { views, can } = await allianceOf(id);
  const { movers } = await pageOf(id);
  const { ranked } = await killsByTime(id);
  const player = (await playerHistory(db, 11))?.rows[0]?.inEvent;
  const compared = (await comparePlayer(db, id, id, 11))?.player.b?.change;
  const figures = {
    list: views.filter((m) => m.uid === 11).map((m) => change(m, "kills", can))[0],
    movers: moved(movers.members?.killsGains, (r) => r.uid === 11),
    killsByTime: ranked.find((m) => m.uid === 11)?.kills,
    player: player?.kills,
    compare: compared?.kills,
  };
  return Object.fromEntries(Object.entries(figures).map(([view, n]) => [view, n ?? null]));
}

const allOf = <T>(figures: Record<string, T>) => [...new Set(Object.values(figures))];

describe("unknown kills (D15)", () => {
  // 11's known gain: window 2's 70, window 1's 7, or none. 12 always gains 77.
  it.each<[string, string[], number | null, [number, number]]>([
    ["the Start", ["02:00"], 70, [7, 37 + 30]],
    ["window 1's After", ["02:45"], 70, [7, 37 + 30]],
    ["window 2's Before", ["14:15"], 7, [14, 37 + 7]],
    ["the End and the last samples", ["14:45", "15:00", "15:15"], 7, [14, 37 + 7]],
    ["both readings between the windows", ["02:45", "14:15"], null, [7, 37]],
  ])(
    "leave out that window's gain only, in every view, when not sent at %s",
    async (_, times, known, [between, window2]) => {
      const options: Options = { rosters: still, noKills: times.map((t) => `${t}:11`) };
      const gap = await liveKills(await seed({ ...options, upTo: "02:45" }), "08:00");
      expect(allOf(gap)).toEqual([between]);
      await truncateAll(db);
      const live = await liveKills(await seed({ ...options, upTo: "14:45" }), "14:50");
      expect(allOf(live)).toEqual([window2]);
      await truncateAll(db);
      const id = await seed(options);
      expect(allOf(await finalKills(id))).toEqual([77 + (known ?? 0)]);
      expect(allOf(await finalKillsOf11(id))).toEqual([known]);
    },
  );

  it("take a member whose kills are never sent out of War turnout's member count", async () => {
    const noKills = ["02:00", "02:15", "02:30", "02:45", "14:15", "14:30", "14:45"];
    const options = { rosters: still, noKills: noKills.map((t) => `${t}:11`), upTo: "14:45" };
    const { turnout } = await pageOf(await seed(options));
    expect(turnout?.withKills.find((t) => t.unionId === 1)).toMatchObject({ gainers: 1, n: 1 });
  });

  it("follow this rule from the configured windows, so also while only window 1 is stored", async () => {
    const id = await seed({ rosters: still, noKills: ["02:15:11"], upTo: "02:15" });
    expect(allOf(await liveKills(id, "02:20"))).toEqual([1]);
    expect((await progressOf(id, "02:20"))?.pulse[0]?.parts[0]).toEqual({ unionId: 1, kills: 1 });
  });

  it("keep the split adding up to the standings' kills, for a joiner and a stayer", async () => {
    // 13 joins in window 2 with unknown kills at the first reading; 11's are unknown at its Before.
    const rosters = (t: string): Rosters => ({ 1: t <= "14:15" ? [11, 12] : [11, 12, 13] });
    const id = await seed({ rosters, noKills: ["14:30:13", "14:15:11"] });
    const kills = (await rowsOf(id)).find((r) => r.unionId === 1)?.metrics[1];
    expect(kills?.delta).toBe(7 + 77 + killsOf(13, 1077));
    expect(kills?.split).toMatchObject({
      joined: { n: 1, value: killsOf(13, 1077) },
      left: { n: 0, value: 0 },
    });
    expect((await finalKills(id)).during).toBe(7 + 77);
  });

  it("take nothing off Without them for a joiner with no kills at the window's After", async () => {
    const rosters = (t: string): Rosters => ({ 1: t <= "14:15" ? [11, 12] : [11, 12, 13] });
    const id = await seed({ rosters, noKills: ["15:15:13"] });
    const kills = (await rowsOf(id)).find((r) => r.unionId === 1)?.metrics[1];
    const joined = kills?.split?.joined.value ?? 0;
    expect([kills?.delta, joined]).toEqual([2 * 77, 0]);
  });

  const times = ["02:00", "02:15", "02:30", "02:45", "14:15", "14:30", "14:45", "15:00", "15:15"];
  it.each<[string, string[]]>([
    ["ever", times],
    ["at either reading between the windows", ["02:45", "14:15"]],
  ])("are never a 0 when nobody's are known %s: the might stays", async (_, unknown) => {
    const noKills = unknown.flatMap((t) => [`${t}:11`, `${t}:12`]);
    const id = await seed({ rosters: still, noKills });
    // Alliance 1 is also in no kills bar, and the views say so.
    expect([...new Set(Object.values(await finalKills(id)).map((n) => n ?? null))]).toEqual([null]);
    expect((await clockOf(id))?.noTotal).toEqual([1]);
    const during = await progressOf(id, "15:30");
    expect(during?.noTotal).toEqual([1]);
    expect(during?.pulse.flatMap((p) => p.parts.map((x) => x.unionId))).toEqual([2, 2, 2, 2]);
    expect(allOf(await finalMight(id))).toEqual([-308]);
    expect(during?.standings.map((x) => x.change?.power)).toEqual([-154, -308]);
    // Alliance 2 alone in both events' kills, both alliances in their might.
    const one = await seed({ rosters: still, oneWindow: true });
    expect((await compareEvents(db, one, id))?.totals).toMatchObject({
      noKills: 1,
      a: { kills: 7, power: -28 - 14 },
      b: { kills: 77, power: -308 - 154 },
    });
  });

  it("leave the known gain of someone who joined in a window, and the split's amounts in the other", async () => {
    // 11's kills are never known. 12 leaves in window 1, and 13 joins in window 2.
    const rosters = (t: string): Rosters => {
      if (t > "14:15") return { 1: [11, 13] };
      return { 1: t < "02:45" ? [11, 12] : [11] };
    };
    const id = await seed({ rosters, noKills: times.map((t) => `${t}:11`) });
    const kills = (await rowsOf(id)).find((r) => r.unionId === 1)?.metrics[1];
    expect(kills?.delta).toBe(killsOf(13, 1077) - killsOf(12, 0));
    expect(kills?.split).toMatchObject({
      joined: { n: 1, value: killsOf(13, 1017) },
      left: { n: 1, value: killsOf(12, 0) },
    });
  });

  // 11's and 12's kills are never known, so only 13's could be: they join in window 2.
  const joins = (t: string) => t > "14:15";
  it.each<[string, (t: string) => boolean, string[]]>([
    ["is unknown at the End", joins, ["15:15:13"]],
    ["is unknown at their first reading only", joins, ["14:30:13"]],
    [
      "is first read at the End, after a stay in window 1",
      (t) => ["02:15", "02:30", "15:15"].includes(t),
      [],
    ],
  ])("leave no known gain when a joiner's figure %s", async (_, is13, unknown) => {
    const rosters = (t: string): Rosters => ({ 1: is13(t) ? [11, 12, 13] : [11, 12] });
    const noKills = [...times.flatMap((t) => [`${t}:11`, `${t}:12`]), ...unknown];
    const id = await seed({ rosters, noKills });
    const ledger = (await rowsOf(id)).find((r) => r.unionId === 1);
    expect(ledger?.metrics.slice(0, 2).map((m) => m.delta !== null)).toEqual([true, false]);
  });

  it("never compare the totals of a fresh live reading with no members", async () => {
    const rosters = (t: string): Rosters => ({ 1: t === "14:45" ? [] : [11, 12], 2: [21] });
    const p = await progressOf(await seed({ rosters, upTo: "14:45" }), "14:50");
    // Window 1's 2 × 7, with nothing known in window 2.
    expect(p?.standings.find((x) => x.unionId === 1)?.change?.kills).toBe(14);
    expect(p?.pulse.at(-1)?.parts.map((x) => x.unionId)).toEqual([2]);
  });

  it("make a live slot no reading, not one the game sent no update for", async () => {
    const noKills = times.flatMap((t) => [`${t}:11`, `${t}:21`]);
    // 22's are known at the Start and 02:30. 13 has one reading, which is no gain.
    const only = (t: string): Rosters => ({ 1: t === "02:30" ? [11, 13] : [11], 2: [21, 22] });
    const id = await seed({ rosters: only, noKills: [...noKills, "02:15:22"], upTo: "02:30" });
    const p = await progressOf(id, "02:40");
    expect(p?.pulse.map((x) => x.state)).toEqual(["missing", "missing"]);
    expect(p?.standings.map((x) => [x.unionId, x.change?.kills])).toEqual([
      [2, 3],
      [1, null],
    ]);
  });

  it("keep a real 0 when at least one gain is known", async () => {
    const id = await seed({ rosters: still, idle: [11], noKills: times.map((t) => `${t}:12`) });
    // Movers and Discord list gains only, so they are not checked.
    const figures = { ...(await finalKills(id)), movers: 0, discord: 0 };
    expect(allOf(figures)).toEqual([0]);
  });
});

describe("a missing reading between the windows", () => {
  it.each<[string, Options]>([
    ["window 1's End was never taken", { skip: ["02:45"] }],
    ["window 1's End failed", { failed: ["02:45:1", "02:45:2"] }],
    ["window 1's End is stale", { stale: ["02:45:1", "02:45:2"] }],
    ["window 2's Before was never taken", { skip: ["14:15"] }],
  ])("is never bridged, live or final, when %s", async (_, missing) => {
    const options: Options = { rosters: still, ...missing };
    const live = await seed({ ...options, upTo: "14:45" });
    expect(allOf(await liveKills(live, "14:50"))).toEqual([undefined]);
    await truncateAll(db);
    const id = await seed(options);
    // No change: "—" in each view.
    const figures = Object.values(await finalKills(id)).map((n) => n ?? null);
    expect([...new Set(figures)]).toEqual([null]);
    expect(allOf(await finalKillsOf11(id))).toEqual([null]);
    expect((await clockOf(id))?.clock?.kills).toBe(0);
    const lines = throughEvent((await playerEventReadings(db, id, 11)) ?? []);
    const steps = lines.map((l) => (l.kind === "reading" ? l.reading.dKills : null) ?? 0);
    expect(Math.max(...steps)).toBe(40);
  });

  it("leaves window 1's known part up to its last usable reading, at that reading's time", async () => {
    const id = await seed({ rosters: still, skip: ["02:45"], upTo: "02:30" });
    const [first] = (await progressOf(id, "08:00"))?.standings ?? [];
    expect(first).toMatchObject({ unionId: 1, at: utc("02:30"), change: { kills: 6 } });
  });

  it("does not count a window's After that is still running as the newest reading", async () => {
    const options = { rosters: still, upTo: "02:45", running: { time: "02:45", without: [2] } };
    const id = await seed(options);
    const p = await progressOf(id, "02:46");
    expect(p?.latestAt).toEqual(utc("02:30"));
    expect(p?.standings.map((s) => [s.unionId, s.change?.kills])).toEqual([
      [1, 6],
      [2, 3],
    ]);
    const start = (await pageOf(id)).detail.snapshots.find((s) => s.phase === "before");
    const turnout = await memberTurnoutSoFar(db, id, start?.id ?? 0);
    expect(turnout?.withKills.map((t) => [t.unionId, t.gained])).toEqual([
      [1, 6],
      [2, 3],
    ]);
  });

  it("does not start Through the event's window 2 from a stale Before", async () => {
    const id = await seed({ rosters: still, stale: ["14:15:1"] });
    const lines = throughEvent((await playerEventReadings(db, id, 11)) ?? []);
    const first = lines.find((l) => l.kind === "reading" && l.reading.window === 2);
    expect(first).toMatchObject({ reading: { at: utc("14:30"), dKills: null, since: null } });
  });
});

describe("the pulse", () => {
  const noBefore: Options = { rosters: still, failed: ["14:15:1"] };

  it("leaves out and names an alliance with no total, and has no share", async () => {
    const id = await seed(noBefore);
    // Alliance 2 alone, one member: 20 + 40 of its 77.
    const busiest = { kills: 60, share: null };
    const p = await progressOf(id, "15:30");
    expect(p).toMatchObject({ noTotal: [1], killsTotal: 77, busiest });
    expect(p?.pulse.flatMap((s) => s.parts.map((x) => x.unionId))).toEqual([2, 2, 2, 2]);
    const pulse = await clockOf(id);
    expect(pulse).toMatchObject({ noTotal: [1], clock: { kills: 77, busiest } });
    expect(new Set(pulse?.clock?.slots.map((s) => s.share))).toEqual(new Set([null]));
  });

  it("leaves out an alliance missing only from the Start, in an event with several windows", async () => {
    const options: Options = { rosters: still, failed: ["02:00:1"], upTo: "02:30" };
    const several = await progressOf(await seed(options), "02:40");
    expect(several).toMatchObject({ noTotal: [1], killsTotal: 3 });
    const bars = (p: typeof several) => p?.pulse.map((x) => x.parts.map((part) => part.unionId));
    expect(bars(several)).toEqual([[2], [2]]);
    await truncateAll(db);
    // One window: its bars keep every alliance, as before.
    const one = await progressOf(await seed({ ...options, oneWindow: true }), "02:40");
    expect(one).not.toHaveProperty("noTotal");
    expect(bars(one)).toEqual([[2], [1, 2]]);
  });

  /** The live section's text, with the pulse or an interval's split. */
  async function textAt(id: number, interval: string | undefined) {
    const progress = await progressOf(id, "15:30");
    if (!progress) throw new Error("no progress");
    const section = await LiveSections({
      progress,
      eventId: id,
      rows: await rowsOf(id),
      endAt: utc("15:15"),
      tags: new Map(),
      clock,
      copy: en,
      locale: "en-GB",
      drill: { path: `/events/${id}`, interval },
    });
    return textOf(renderToStaticMarkup(section));
  }

  it("shows no percentage and no word for one, on any of its three pages", async () => {
    const id = await seed({ rosters: still });
    const own = (await clockOf(id))?.clock;
    if (!own) throw new Error("no clock");
    const words = [clockHeadline, busiestText].map((f) => f(own, 15, clock, en, "en-GB"));
    // Up to the standings, where each change has its percent of the Start.
    const section = async (interval?: string) =>
      (await textAt(id, interval)).split(en.ledger.liveStandingsDone)[0];
    const [pulse, split] = [await section(), await section(String(own.slots.length - 1))];
    for (const text of [...words, pulse, split]) expect(text).not.toMatch(/%|share/i);
    for (const text of [...words, pulse]) expect(text).toMatch(/12:30–13:00.*— of the/);
    expect(words[0]).toContain("180 kills");
    expect(split).toContain("Biggest: [T1], 80 kills (—)");
  });

  it("says on the page which alliance is left out, and why a fresh one has no change", async () => {
    const id = await seed(noBefore);
    const left = fill(en.ledger.noTotal, { list: "[T1]" });
    // An interval's split names it for the same reason, not as one it has no update for.
    const split = await textAt(id, "0");
    expect(split).toContain(left);
    expect(split).not.toContain(fill(en.ledger.splitLeftOut, { names: "[T1]" }));
    const text = await textAt(id, undefined);
    expect(text).toContain(left);
    expect(text).toContain(en.killsRange.gap);
    expect(text).not.toContain(en.fresh.stale);
  });
});

it("opens no member list from the split of an event with several windows", () => {
  const split = { joined: { n: 2, value: 900 }, left: { n: 0, value: 0 } };
  const html = (perWindow: boolean) =>
    renderToStaticMarkup(
      createElement(SplitMark, {
        total: 1000,
        split: { ...split, ...(perWindow && { perWindow }) },
        name: "Kills",
        page: "/events/1/alliances/1",
      }),
    );
  expect(html(false)).toContain("show=joined");
  expect(html(true)).toContain(fill(en.split.joined, { n: 2 }));
  expect(html(true)).not.toContain("href=");
});
