// Events with two windows, on PGlite with the real readers (D160, D15 and D69 amendments of 2026-11-28, issue
// 954): unknown kills and missing readings give the same figure in every view, live and final; shares only
// count alliances with a total; the split's people are its amounts' people. Figures: window-gap.test-helpers.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { windowedStartRows } from "@/lib/compute";
import { en } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import { topGains } from "@/lib/notify";
import { allianceHistory, getAllianceDetail, playerHistory } from "@/lib/queries";
import { compareEvents } from "@/lib/queries/compare";
import { comparePlayer } from "@/lib/queries/compare-player";
import { getEventPage } from "@/lib/queries/event-page";
import { eventPulses } from "@/lib/queries/fight-clock";
import { killsRange, rangeReads } from "@/lib/queries/kills-range";
import { eventProgress, progressRows } from "@/lib/queries/live";
import { playerEventReadings, throughEvent } from "@/lib/queries/player-event";
import { memberTurnoutSoFar } from "@/lib/queries/turnout";
import { fill } from "@/lib/words";

import { canChange, totalsMetrics } from "./alliance-totals";
import { comparisonRows } from "./event-rows";
import { makeClock } from "./format";
import { LiveSections } from "./LiveProgress";
import { change, viewsOf } from "./member-views";
import { SplitMark } from "./SplitMark";
import { killsOf, seedWindows, utc, type Options, type Rosters } from "./window-gap.test-helpers";

vi.mock("@/lib/flags", () => ({ isOn: async () => false }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const seed = (o?: Options) => seedWindows(db, o);
/** Alliance 1 is 11 and 12, alliance 2 is 21: nobody moves, so every view counts the same people. */
const still = (): Rosters => ({ 1: [11, 12], 2: [21] });

const progressOf = (id: number, now: string) =>
  eventProgress(db, id, { now: utc(now), everyMin: 15 });

async function clockOf(id: number) {
  const [pulse] = await eventPulses(db, [{ id, done: false }], {
    everyMin: 15,
    serverTz: "Etc/GMT+2",
    rowsOf: (eventId) => progressRows(db, eventId),
  });
  return pulse;
}

async function pageOf(id: number) {
  const { page } = await getEventPage(db, id, 45);
  if (!page) throw new Error("no event page");
  return page;
}

async function rowsOf(id: number) {
  const { detail, changes, names, ranks } = await pageOf(id);
  return comparisonRows(detail.snapshots, changes, names, ranks, en, detail.between);
}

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

/** The whole event's Kills by time for alliance 1. */
async function killsByTime(id: number) {
  const reads = (await rangeReads(db, id)) ?? [];
  const [first, last] = [reads[0], reads.at(-1)];
  if (!first || !last) throw new Error("no readings");
  return killsRange(db, id, first, last, 1);
}

async function allianceOf(id: number) {
  const detail = await getAllianceDetail(db, id, 1);
  if (!detail) throw new Error("no alliance");
  return { detail, can: canChange(detail), views: viewsOf(detail) };
}

/** Alliance 1's kills gained in every view that reads the event page's detail, with an End. */
async function pageKills(id: number) {
  const { detail, movers, turnout, carried } = await pageOf(id);
  const side = (phase: string) => detail.snapshots.find((s) => s.phase === phase)?.alliances ?? [];
  const from = windowedStartRows(side("before"), detail.between ?? []);
  return {
    ledger: (await rowsOf(id)).find((r) => r.unionId === 1)?.metrics[1]?.delta,
    movers: moved(movers.alliances?.killsGains, (r) => r.unionId === 1),
    discord: moved(topGains(side("after"), from, "kills"), (r) => r.a.unionId === 1),
    turnout: turnout?.withKills.find((t) => t.unionId === 1)?.gained,
    // Kill share gives the alliances' sum: less alliance 2's 77.
    killShare: carried && carried.totals.killsGained - 77,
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
    members: views.reduce((sum, m) => sum + (change(m, "kills", can) ?? 0), 0),
    killsByTime: (await killsByTime(id)).total,
    during: during?.standings.find((s) => s.unionId === 1)?.change?.kills,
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
    // No change: "—" in each view, and nothing in the two sums of members.
    const figures = Object.entries(await finalKills(id)).map(([view, n]) => [view, n ?? null]);
    expect(Object.fromEntries(figures)).toEqual({
      ...Object.fromEntries(figures.map(([view]) => [view, null])),
      members: 0,
      killsByTime: 0,
    });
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

describe("shares with an alliance that has no total", () => {
  const noBefore: Options = { rosters: still, failed: ["14:15:1"] };

  it("leave its kills out of the pulse, the busiest span and every slot's share, and name it", async () => {
    const id = await seed(noBefore);
    // Alliance 2 alone, one member: 20 + 40 of its 77.
    const busiest = { kills: 60, share: 60 / 77 };
    const p = await progressOf(id, "15:30");
    expect(p).toMatchObject({ noTotal: [1], killsTotal: 77, busiest });
    expect(p?.pulse.flatMap((s) => s.parts.map((x) => x.unionId))).toEqual([2, 2, 2, 2]);
    const pulse = await clockOf(id);
    expect(pulse).toMatchObject({ noTotal: [1], clock: { kills: 77, busiest } });
    const shares = pulse?.clock?.slots.flatMap((s) => s.share ?? []);
    expect(shares).toEqual([1 / 77, 2 / 77, 20 / 77, 40 / 77]);
  });

  it("say on the page which alliance is left out, and why a fresh one has no change", async () => {
    const id = await seed(noBefore);
    const progress = await progressOf(id, "15:30");
    if (!progress) throw new Error("no progress");
    const rows = await rowsOf(id);
    const textAt = async (interval: string | undefined) => {
      const section = await LiveSections({
        progress,
        eventId: id,
        rows,
        endAt: utc("15:15"),
        clock: makeClock("en-GB", "Etc/GMT+2"),
        copy: en,
        locale: "en-GB",
        placement: "below",
        drill: { path: `/events/${id}`, interval },
      });
      return textOf(renderToStaticMarkup(section));
    };
    const left = fill(en.ledger.noTotal, { list: "[T1]" });
    // An interval's split names it for the same reason, not as one it has no update for.
    const split = await textAt("0");
    expect(split).toContain(left);
    expect(split).not.toContain(fill(en.ledger.splitLeftOut, { names: "[T1]" }));
    const text = await textAt(undefined);
    expect(text).toContain(left);
    expect(text).toContain(en.killsRange.gap);
    expect(text).not.toContain(en.fresh.stale);
  });
});

it("marks no fall in might as member changes when members left between the windows only", async () => {
  // 22 and 24 leave alliance 2 there, and its might falls in the windows.
  const might = (await rowsOf(await seed())).find((r) => r.unionId === 2)?.metrics[0];
  expect(might).toMatchObject({ delta: -322, memberMark: false });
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
