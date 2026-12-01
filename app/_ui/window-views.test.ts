// What the views of an event with two windows say and leave out, on PGlite with the real readers (#957's
// final review): no text or figure may count the time between the windows or hide who is not counted, and a
// one-window event keeps its own. Figures: window-gap.test-helpers.
import { createElement, type ComponentProps } from "react";
import { prerender } from "react-dom/static";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { TEST_ENV } from "@/lib/app-context.test-helpers";
import { en } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import {
  killsRange,
  playerHistory,
  progressSteps,
  type ProgressReading,
  type RangeRead,
} from "@/lib/queries";
import { rangeReads } from "@/lib/queries/kills-range";
import { progressRows } from "@/lib/queries/live";
import { fill } from "@/lib/words";

import { CompareTotals } from "./CompareTotals";
import { EventMembers } from "./EventMembers";
import { makeClock } from "./format";
import { ServerKillsByTime } from "./KillsByTime";
import { LiveSections } from "./LiveProgress";
import { Pulse } from "./LivePulse";
import { PlayerDays } from "./PlayerDays";
import { PlayerThroughEvent } from "./PlayerThroughEvent";
import { PulseSplit } from "./PulseSplit";
import { NoKillShare } from "./WarSections";
import { seedWindows, still, viewsFor, type Options } from "./window-gap.test-helpers";

// This file covers the rule kept behind D173's switch while it is off (lib/kills-switch.ts). Its fixtures carry
// no event list or newer tracker times, so with the switch on their kills gains are unknown, as D173 intends;
// the figures with it on are tested in app/_ui/event-gains*.test.ts and lib/queries/kvk.test.ts.
vi.mock("@/lib/kills-switch", () => ({ D173_FIGURES_ON: false, KILLS_GAINS_PAUSED: false }));

let db: Db;
vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  getEnv: () => ({ ...TEST_ENV, SERVER_TZ: "Etc/GMT+2" }),
}));
vi.mock("@/lib/flags", () => ({ isOn: async () => true }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "accept-language": "en-GB" }),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  // The filters change the page in place (issue 939); nothing is tapped here.
  useRouter: () => ({}),
}));
vi.mock("./public-reads", () => ({
  sharedEvents: async () => [],
  sharedEventAllianceLabels: async () => [{ id: 3, tag: "T3", name: "Third" }],
  sharedRangeReads: (id: number, union: number | null) => rangeReads(db, id, union ?? undefined),
  sharedKillsRange: (id: number, from: RangeRead, to: RangeRead, union: number | null) =>
    killsRange(db, id, from, to, union ?? undefined),
}));

beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const clock = makeClock("en-GB", "Etc/GMT+2");
const c = en.killsRange;
const seed = (o?: Options) => seedWindows(db, o);
const { progressOf, clockOf, pageOf, rowsOf, allianceOf } = viewsFor(() => db);
const textIn = async (node: Parameters<typeof prerender>[0]) =>
  textOf(await new Response((await prerender(node)).prelude).text());
const times = ["02:00", "02:15", "02:30", "02:45", "14:15", "14:30", "14:45", "15:00", "15:15"];

describe("Kills by time", () => {
  const server = async (eventId: number, search = {}) => {
    const section = await ServerKillsByTime({ eventId, path: "/", search, clock, copy: en });
    return textIn(section);
  };
  const noKills = times.flatMap((t) => [`${t}:11`, `${t}:12`]);

  it("counts only alliances with someone ranked and names the rest, and says Not counted, not that people left", async () => {
    const text = await server(await seed({ rosters: still, noKills }));
    expect(text).toContain(`${c.alliancesCounted} 1 1`);
    expect(text).toContain(fill(en.ledger.noTotal, { list: "[T1]" }));
    expect(text).toContain(`${c.left} (2)`);
    expect(text).not.toContain(fill(c.notCounted, { n: 2 }));
    await truncateAll(db);
    const one = await server(
      await seed({ rosters: (t) => ({ 1: t === "02:45" ? [11] : [11, 12] }), oneWindow: true }),
    );
    expect(one).toContain(fill(c.notCounted, { n: 1 }));
    expect(one).not.toContain(c.left);
  });

  it.each([true, false])(
    "says that every fight counts with one window only (one: %s)",
    async (one) => {
      const id = await seed({ rosters: still, oneWindow: one });
      const keys = (await rangeReads(db, id))?.map((r) => r.key) ?? [];
      const ends = { kills_from: keys[0] ?? "", kills_to: keys[1] ?? "" };
      expect((await server(id, ends)).includes(c.allFights)).toBe(one);
    },
  );
});

it.each([1, 2])(
  "Through the event says that every fight counts with one window only (%i)",
  async (windows) => {
    const props = { uid: 1, options: [], selected: 1, lines: [], windows, keep: {}, live: null };
    const text = await textIn(
      createElement(PlayerThroughEvent, { ...props, clock, copy: en, locale: "en" }),
    );
    expect(text.includes(en.history.throughNote)).toBe(windows === 1);
  },
);

it("shows why there is no kill share with two windows, and neither its figures nor a link's line about it", async () => {
  const id = await seed({ rosters: still });
  const { carried, detail } = await pageOf(id);
  expect(carried).toBeNull();
  const place = (d: typeof detail) =>
    textIn(
      createElement(NoKillShare, {
        detail: d,
        ended: d.snapshots.some((x) => x.phase === "after"),
        copy: en,
      }),
    );
  expect(await place(detail)).toBe(`${en.ledger.carried} ${en.ledger.carriedWindows}`);
  const listFrom = async (eventId: number, from: string) => {
    const { detail: own } = await allianceOf(eventId);
    const search = Promise.resolve({ sort: "killsDelta", from });
    const ids = { eventId, unionId: 1, page: "/" };
    return textIn(await EventMembers({ detail: own, canDelta: true, search, clock, ...ids }));
  };
  expect(await listFrom(id, "kill_share")).not.toContain(en.ledger.arrivedKillShare);
  expect(await listFrom(id, "war_turnout")).toContain(en.ledger.arrivedTurnout);
  const live = await pageOf(await seed({ rosters: still, upTo: "02:15", oneWindow: true }));
  expect(await place({ ...live.detail, several: true })).toBe("");
  await truncateAll(db);
  const one = await seed({ rosters: still, oneWindow: true });
  const own = await pageOf(one);
  expect(own.carried?.rows).toHaveLength(2);
  expect(await place(own.detail)).toBe("");
  expect(await listFrom(one, "kill_share")).toContain(en.ledger.arrivedKillShare);
});

describe("an interval's split", () => {
  const split = async (over: Partial<ComponentProps<typeof PulseSplit>>) => {
    const props: ComponentProps<typeof PulseSplit> = {
      parts: [
        { unionId: 2, kills: 80 },
        { unionId: 3, kills: 40 },
      ],
      kills: 120,
      read: [1, 2, 3],
      times: { from: "10:45", to: "11:00" },
      labels: new Map(),
      copy: en,
      locale: "en",
      ...over,
    };
    return new Response((await prerender(createElement(PulseSplit, props))).prelude).text();
  };

  it("counts every alliance once and gives one true reason for those left out", async () => {
    // 1 was read, but its kills are unknown here; 4 was never read; 2 is counted; 1 is in both lists.
    const text = textOf(await split({ noTotal: [1, 4], several: true }));
    expect(text).toContain(fill(en.ledger.splitCounted, { n: 2, total: 4 }));
    expect(text).toContain(fill(en.ledger.noTotal, { list: "1, 4" }));
    expect(textOf(await split({ several: true }))).toContain(
      fill(en.ledger.noTotal, { list: "1" }),
    );
    expect(textOf(await split({}))).toContain(fill(en.ledger.splitLeftOut, { names: "1" }));
  });

  it("draws its bars against the biggest gain, never as a share", async () => {
    const widths = (html: string) =>
      [...html.matchAll(/width:max\(\d+px, ([\d.]+)%/g)].map((m) => Number(m[1]));
    expect(widths(await split({ several: true }))).toEqual([100, 50]);
    expect(Math.round(widths(await split({}))[0] ?? 0)).toBe(67);
  });
});

it("counts in compare's totals every alliance its kills leave out, once", async () => {
  // Of 5 alliances, 3 have a total in both events. One of these has unknown kills, so 2 are in the kills.
  const event = { eventAtUtc: new Date("2026-11-28T14:00:00Z") };
  const side = { power: 1, kills: 1, members: 0, openingPower: 1, openingKills: 1 };
  const text = (several: object, noKills: object, first: object = {}) => {
    const totals = { counted: 3, of: 5, a: side, b: side, ...noKills };
    const data = { a: { ...event, ...first }, b: { ...event, ...several }, totals };
    const props = { data, clock, copy: en } as unknown as ComponentProps<typeof CompareTotals>;
    return textIn(createElement(CompareTotals, props));
  };
  const out = (list: number) => fill(en.ledger.noTotal, { list });
  expect(await text({ several: true }, { noKills: 1 })).toContain(out(3));
  expect(await text({ several: true }, {})).toContain(out(2));
  // The other way round: the first event has several windows and the second has one.
  expect(await text({}, { noKills: 1 }, { several: true })).toContain(out(3));
  expect(await text({}, {})).not.toContain(out(2));
});

describe("the alliances the live views leave out", () => {
  it("come from the event's list, so one that no reading has is named", async () => {
    const id = await seed({ rosters: still, listed: [1, 2, 3] });
    const p = await progressOf(id, "15:30");
    expect(p).toMatchObject({ noTotal: [3], killsTotal: 2 * 77 + 77 });
    expect((await clockOf(id))?.noTotal).toEqual([3]);
    if (!p) throw new Error("no progress");
    const drill = { path: "/", interval: undefined };
    const labels = new Map([[3, "[T3]"]]);
    const props = { progress: p, details: false, clock, copy: en, locale: "en", drill, labels };
    const text = await textIn(createElement(Pulse, props));
    expect(text).toContain(fill(en.ledger.noTotal, { list: "[T3]" }));
    // The readout counts what the bar does, of every alliance of the event.
    expect(text).toContain(fill(en.ledger.splitCounted, { n: 2, total: 3 }));
    // The page has no row of it, so its name is the event list's, not its id.
    const section = await LiveSections({
      ...props,
      eventId: id,
      rows: await rowsOf(id),
      endAt: null,
      tags: new Map(),
    });
    expect(await textIn(section)).toContain(fill(en.ledger.noTotal, { list: "[T3] Third" }));
    const rows = await progressRows(db, id);
    expect(rows.filter((r) => r.listed).length).toBe(1);
  });

  it("include one that was read but is not in the event's list", async () => {
    // Alliance 2's kills are never known, so it is left out.
    const id = await seed({ rosters: still, noKills: times.map((t) => `${t}:21`), listed: [1] });
    expect((await progressOf(id, "15:30"))?.noTotal).toEqual([2]);
    expect((await clockOf(id))?.noTotal).toEqual([2]);
  });

  it("are not guessed before the list is set, nor listed with one window", async () => {
    const unset = await progressOf(await seed({ rosters: still, listed: [] }), "15:30");
    expect(unset).not.toHaveProperty("noTotal");
    await truncateAll(db);
    const id = await seed({ rosters: still, listed: [1, 2, 3], oneWindow: true });
    expect(await progressOf(id, "03:00")).not.toHaveProperty("noTotal");
    expect((await progressRows(db, id)).some((r) => "listed" in r)).toBe(false);
  });
});

describe("Day by day", () => {
  const reading = (
    at: string,
    kills: number,
    event: [id: number, phase: "before" | "after"] | null = null,
  ): ProgressReading => ({
    at: new Date(`${at}:00Z`),
    day: event ? null : at.slice(0, 10),
    event: event && {
      id: event[0],
      phase: event[1],
      name: "Origin of the Curse",
      eventAtUtc: new Date(`${at}:00Z`),
      manual: false,
    },
    unionId: 1,
    tag: "T1",
    name: "Nana",
    power: 5_000_000 + kills,
    kills,
    rank: 1,
  });
  const days = (readings: ProgressReading[], several: number[]) => {
    const steps = progressSteps(readings);
    return textIn(
      createElement(PlayerDays, {
        uid: 1,
        steps,
        several: new Set(several),
        before: null,
        clock,
        copy: en,
      }),
    );
  };
  const note = en.killsRange.windows;
  const friday = reading("2026-12-05T01:30", 100_000);
  const start = reading("2026-12-05T02:00", 200_000, [7, "before"]);
  const between = reading("2026-12-05T09:00", 500_000);
  const end = reading("2026-12-05T15:15", 2_400_000, [7, "after"]);
  const sunday = reading("2026-12-06T01:30", 2_450_000);

  it.each<[string, ProgressReading[], string[], string[]]>([
    ["the End", [friday, start, end, sunday], ["+2.20M"], ["+100K", "+50.0K"]],
    [
      "the End and a daily update between the windows",
      [friday, start, between, end, sunday],
      ["+1.90M", "+300K"],
      ["+100K", "+50.0K"],
    ],
    ["the next reading when there is no End", [friday, start, sunday], ["+2.25M"], ["+100K"]],
    ["the End when there is no Start", [friday, end, sunday], ["+2.30M"], ["+50.0K"]],
  ])(
    "hides the change on %s, with the note once, and keeps the totals",
    async (_, readings, hidden, kept) => {
      const shown = (text: string) => text.replace(/([+−]) (?=\d)/g, "$1");
      const text = shown(await days(readings, [7]));
      for (const change of hidden) expect(text).not.toContain(change);
      for (const change of kept) expect(text).toContain(change);
      expect(text.split(note)).toHaveLength(2);
      // Every reading's might: no change has the same figure.
      for (const r of readings) expect(text).toContain(r.power?.toLocaleString("en"));
      // A one-window event keeps every change.
      const one = shown(await days(readings, []));
      for (const change of [...hidden, ...kept]) expect(one).toContain(change);
      expect(one).not.toContain(note);
    },
  );

  it("says only that a first End has nothing to compare", async () => {
    const text = await days([end, sunday], [7]);
    expect(text).toContain(en.history.first);
    expect(text).not.toContain(note);
  });

  it("keeps the change on another event's Start or End since this event's Start", async () => {
    const other = (at: string, phase: "before" | "after") => reading(at, 2_000_000, [8, phase]);
    const start2 = other("2026-12-12T02:00", "before");
    const shown = async (next: ProgressReading, several: number[]) => {
      const text = (await days([start, next], several)).replace(/([+−]) (?=\d)/g, "$1");
      return [text.includes("+1.80M"), text.includes(note)];
    };
    expect(await shown(start2, [7])).toEqual([true, false]);
    expect(await shown(start2, [7, 8])).toEqual([true, false]);
    expect(await shown(other("2026-12-12T02:45", "after"), [7])).toEqual([true, false]);
    expect(await shown(other("2026-12-12T15:15", "after"), [7, 8])).toEqual([false, true]);
  });

  it("knows the event from its configured windows, so also without the player's End", async () => {
    const rows = async (o: Options) => {
      await seed({ rosters: still, ...o });
      return (await playerHistory(db, 11))?.rows.map((r) => [r.several, r.after !== null]);
    };
    expect(await rows({ upTo: "02:15" })).toEqual([[true, false]]);
    await truncateAll(db);
    expect(await rows({ upTo: "02:15", oneWindow: true })).toEqual([[undefined, false]]);
  });
});
