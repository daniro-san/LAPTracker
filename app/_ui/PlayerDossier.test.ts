import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { addDays } from "@/lib/calendar-time";
import { en } from "@/lib/copy";
import { textOf } from "@/lib/html.test-helpers";
import type { PlayerHistory, PlayerInAlliance, ProgressReading } from "@/lib/queries";

import { DossierHead } from "./DossierHead";
import { makeClock } from "./format";
import { GROWTH_RANGES, inRange, type GrowthRange } from "./growth";
import { GrowthCard } from "./GrowthCard";
import { cardText, playerCard } from "./link-card-facts";
import { playerFacts, playerGrowth, playerNewest } from "./PlayerDossier";
import { bandsOf, EventNote } from "./PlayerProgress";

const history = {
  uid: 8,
  current: {
    name: "Nana",
    unionId: 7,
    tag: "OGs",
    badgeId: null,
    eventId: 3,
    hasAvatar: false,
    frameId: null,
    power: 90,
    kills: 4,
    lv: 25,
    updatedAt: null,
    isFresh: true,
    role: null,
  },
  rows: [],
  names: [],
  alliances: [],
} as unknown as PlayerHistory;

const read: PlayerInAlliance = {
  unionId: 7,
  tag: "OGs",
  name: "OldGrandmas",
  badgeId: null,
  day: "2026-11-27",
  at: null,
  server: 325,
  rank: 4,
  role: { kind: "officer", title: "Warlord" },
  active: 580,
};

const reading = (day: string, over: Partial<ProgressReading> = {}): ProgressReading => ({
  at: new Date(`${day}T23:00:00Z`),
  day,
  event: null,
  unionId: 7,
  tag: "OGs",
  name: "Nana",
  power: 100,
  kills: 5,
  rank: 1,
  ...over,
});

const NO_SUMMARY = { 7: null, 30: null, 90: null };

/** An event's reading of data from `at`. */
const eventReading = (phase: "before" | "after", at: string, power: number | null, id = 1) =>
  reading("2026-11-28", {
    at: new Date(at),
    day: null,
    event: { id, phase } as ProgressReading["event"],
    power,
  });

/** The might chart as the page draws it, and its texts: the accessible name, the newest reading's line, the
 * change line, the dates its event note lists and what the lead above it was told (`toDaily`). */
function mightChart(list: ProgressReading[], range: GrowthRange) {
  const readings = [...list].sort((a, b) => a.at.getTime() - b.at.getTime());
  // A viewer's own clock at UTC, where data from 23:31 ST is already the next date.
  const clock = makeClock("en", "UTC", { own: true, date: null });
  const html = renderToStaticMarkup(
    createElement(GrowthCard, {
      series: playerGrowth(readings, "en", en).slice(0, 1),
      range,
      hrefOf: () => "/",
      clock,
      copy: en,
      bands: bandsOf(readings),
      note: (drawn) => createElement(EventNote, { bands: drawn, clock, copy: en }),
      lead: (toDaily) => `lead toDaily=${toDaily}`,
    }),
  );
  return {
    html,
    name: /aria-label="(Might: [^"]*)"/.exec(html)?.[1],
    newest: textOf(/<p aria-live[^>]*>.*?<\/p>/.exec(html)?.[0] ?? ""),
    change: textOf(/<\/h3>(<p .*?<\/p>)/.exec(html)?.[1] ?? ""),
    noted: /hollow dots: ([^<]*)</.exec(html)?.[1]?.replace(/\u00a0/g, " "),
    lead: /lead toDaily=(\w+)/.exec(html)?.[1],
  };
}

/** The x of each vertex of a drawn path, in chart %. */
const xsOf = (html: string, path: RegExp) =>
  [...(path.exec(html)?.[1] ?? "").matchAll(/[ML]([\d.]+) /g)].map((m) => Number(m[1]));
const LINE = /d="([^"]*)" fill="none"/;
const HOLLOW = /d="([^"]*)" stroke="currentColor" stroke-width="7"/;

const head = (r: PlayerInAlliance | null, newest: ProgressReading | undefined, h = history) => {
  const readings = newest ? [newest] : [];
  const shown = playerNewest({ history: h, progress: { readings, summary: NO_SUMMARY }, read: r });
  const facts = playerFacts({ read: r, newest: shown, history: h, copy: en });
  return renderToStaticMarkup(createElement(DossierHead, { picture: null, title: "Nana", facts }));
};

describe("the player page's head", () => {
  it("shows server, might, kills, rank and quest points, with the alliance linked to its page", () => {
    const html = head(read, reading("2026-11-27", { power: 120_000_000, kills: 9_000 }));
    const text = textOf(html);
    expect(html).toContain('href="/alliances/7"');
    for (const part of ["Server", "325", "[OGs] OldGrandmas", "Might", "120M", "Kills", "9.00K"])
      expect(text).toContain(part);
    for (const part of ["Rank", "R4", "Warlord", "Quest points", "580", "Level", "25"])
      expect(text).toContain(part);
  });

  it("leaves out rank and quest points when a newer reading has the player in another alliance", () => {
    const html = head(read, reading("2026-11-28", { unionId: 9 }));
    const text = textOf(html);
    expect(html).toContain('href="/events/3/alliances/7"');
    expect(text).not.toContain("Server");
    expect(text).not.toContain("Quest points");
    expect(text).not.toContain("N/A");
  });
});

describe("the player's link preview", () => {
  it.each([
    // An event on Sat 10:00–14:00 ST; Saturday's daily read of data from 09:00, 12:00 or 23:31 ST.
    ["before the Start", "2026-11-28T11:00:00Z", "37.0M", "1.09M"],
    ["between the Start and the End", "2026-11-28T14:00:00Z", "37.0M", "1.09M"],
    ["after the End", "2026-11-29T01:31:00Z", "40.7M", "1.04M"],
  ])(
    "shows the head's newest might, kills and alliance with the daily read %s",
    (_, at, might, kills) => {
      const end = { power: 37_000_000, kills: 1_090_000 };
      const readings = [
        reading("2026-11-28", { at: new Date(at), power: 40_700_000, kills: 1_040_000 }),
        { ...eventReading("before", "2026-11-28T12:00:00Z", 40_000_000), kills: 1_000_000 },
        { ...eventReading("after", "2026-11-28T16:00:00Z", end.power), kills: end.kills },
      ].sort((a, b) => a.at.getTime() - b.at.getTime());
      // The newest event sighting is the End's.
      const player = {
        history: { ...history, current: { ...history.current, ...end } },
        progress: { readings, summary: NO_SUMMARY },
        read,
      };
      const card = playerCard(player, en, "en");
      const headText = textOf(head(read, readings.at(-1), player.history));
      expect(cardText(card)).toBe(`Might ${might} · Kills ${kills} · Level 25`);
      for (const part of [might, kills, "[OGs] OldGrandmas"]) expect(headText).toContain(part);
      expect(card.subtitle).toBe("[OGs] OldGrandmas");
    },
  );
});

describe("playerGrowth", () => {
  it("takes one point per daily read's day and marks event readings; each range keeps its own days", () => {
    const readings = [
      reading("2026-08-01", { power: 1 }),
      reading("2026-11-20", { power: 200 }),
      reading("2026-11-27", { power: 210 }),
      reading("2026-11-27", { power: 220, kills: null }),
      reading("2026-11-28", { day: null, power: 999, event: {} as ProgressReading["event"] }),
    ];
    const [might, kills] = playerGrowth(readings, "en", en);
    expect(might?.points.map((p) => p.value)).toEqual([1, 200, 220]);
    // The event reading is a mark (a hollow dot), not a day of the line.
    expect(might?.marks?.map((m) => m.value)).toEqual([999]);
    expect(kills?.points.map((p) => p.day)).toEqual(["2026-08-01", "2026-11-20"]);
    expect(inRange(might?.points ?? [], 7).map((p) => p.day)).toEqual(["2026-11-20", "2026-11-27"]);
    expect(inRange(might?.points ?? [], 90)).toHaveLength(2);
    expect(inRange(might?.points ?? [], 120)).toHaveLength(3);
  });

  it("draws a daily read before the Start, between it and the End, or after the End by its data's time, under its own day", () => {
    /** An event on Sat 10:00–14:00 ST, with Saturday's daily read of data from `at`. */
    const chart = (at: string) => {
      const { html, newest, name, change } = mightChart(
        [
          reading("2026-11-27", { at: new Date("2026-11-28T01:31:00Z"), power: 41_000_000 }), // Fri 23:31 ST
          reading("2026-11-28", { at: new Date(at), power: 40_700_000 }),
          eventReading("before", "2026-11-28T12:00:00Z", 40_000_000),
          eventReading("after", "2026-11-28T16:00:00Z", 37_000_000),
        ],
        7,
      );
      const [, daily] = xsOf(html, LINE);
      const [start, end] = xsOf(html, HOLLOW);
      const drawn = Object.entries({ daily, start, end })
        .sort(([, x], [, y]) => Number(x) - Number(y))
        .map(([key]) => key);
      return [drawn.join(" "), newest, name, change];
    };
    // The End is the newest reading: the change line says it ends before it (issue 969).
    const endNewest = [
      "Nov 28, 16:00 · 37.0M · event reading",
      "Might: 41.0M on Nov 27 server time, 37.0M on Nov 28",
      "−300K over 1 day, up to the last daily update",
    ];
    // Sat 09:00 ST, 12:00 ST and 23:31 ST.
    expect(chart("2026-11-28T11:00:00Z")).toEqual(["daily start end", ...endNewest]);
    expect(chart("2026-11-28T14:00:00Z")).toEqual(["start daily end", ...endNewest]);
    expect(chart("2026-11-29T01:31:00Z")).toEqual([
      "start end daily",
      "Nov 28 server time · 40.7M",
      "Might: 41.0M on Nov 27 server time, 40.7M on Nov 28 server time",
      "−300K over 1 day",
    ]);
  });

  it.each([
    // The page's day, its range, the range's first day (a KvK Saturday) and its newest read's day.
    [
      "Sunday",
      7,
      "2026-11-21",
      "Might: 40.0M on Nov 21 server time, 41.4M on Nov 28 server time",
      "+1.40M over 7 days",
    ],
    [
      "Tuesday",
      30,
      "2026-10-31",
      "Might: 40.0M on Oct 31 server time, 46.0M on Nov 30 server time",
      "+6.00M over 30 days",
    ],
    [
      "Saturday",
      90,
      "2026-08-29",
      "Might: 40.0M on Aug 29 server time, 58.0M on Nov 27 server time",
      "+18.0M over 90 days",
    ],
  ] as const)(
    "on %s, the %i-day chart's name and change line start from the same daily read when the range starts on an event day",
    (_, range, first, name, change) => {
      const daily = Array.from({ length: range + 1 }, (__, i) => {
        const day = addDays(first, i);
        // Read at 23:31 ST, the next date in UTC.
        const at = new Date(`${addDays(day, 1)}T01:31:00Z`);
        return reading(day, { at, power: 40_000_000 + i * 200_000 });
      });
      // The Start's data from 09:59, 10:00 and 10:01 ST: either side of noon UTC.
      for (const start of ["11:59", "12:00", "12:01"]) {
        const chart = mightChart(
          [
            ...daily,
            eventReading("before", `${first}T${start}:00Z`, 39_000_000),
            eventReading("after", `${first}T16:00:00Z`, 37_000_000),
          ],
          range,
        );
        expect([start, chart.name, chart.change]).toEqual([start, name, change]);
      }
    },
  );

  it("draws and notes an event only when it ends at or after the range's first daily read, with its own Start date", () => {
    // A new player: the first daily read has data from Sat 23:31 ST (01:31 the next date in UTC).
    const daily = ["2026-11-21", "2026-11-22", "2026-11-23"].map((day) =>
      reading(day, { at: new Date(`${addDays(day, 1)}T01:31:00Z`), power: 40_000_000 }),
    );
    const chart = (start: string, end: string, range: GrowthRange) => {
      const event = [
        eventReading("before", start, 39_000_000),
        eventReading("after", end, 38_000_000),
      ];
      const { html, noted } = mightChart([...daily, ...event], range);
      const windows = [...html.matchAll(/left:calc\(([-\d.]+)% - max\(([-\d.]+)%/g)];
      return {
        hollow: xsOf(html, HOLLOW),
        lefts: windows.map(([, middle, half]) => Number(middle) - Number(half)),
        noted,
      };
    };
    // Their first KvK, Sat 10:00–14:00 ST, came before that read: in no range.
    for (const range of GROWTH_RANGES)
      expect(chart("2026-11-21T12:00:00Z", "2026-11-21T16:00:00Z", range)).toEqual({
        hollow: [],
        lefts: [],
        noted: undefined,
      });
    // From Sat 21:30 ST: an End at the read's own time, and one at Sun 01:00 ST, 89 minutes of 2 days later.
    const from = "2026-11-21T23:30:00Z";
    for (const [end, hollow] of [
      ["2026-11-22T01:31:00Z", 0],
      ["2026-11-22T03:00:00Z", 3.09],
    ] as const)
      expect(chart(from, end, 7)).toEqual({ hollow: [hollow], lefts: [0], noted: "Nov 21" });
  });

  it("notes only the events inside the chosen range", () => {
    const readings = [
      ...Array.from({ length: 16 }, (_, i) => {
        const day = addDays("2026-11-13", i);
        return reading(day, { at: new Date(`${addDays(day, 1)}T01:31:00Z`) });
      }),
      ...["2026-11-14", "2026-11-28"].flatMap((day, id) => [
        eventReading("before", `${day}T12:00:00Z`, 90, id),
        eventReading("after", `${day}T16:00:00Z`, 80, id),
      ]),
    ];
    expect(mightChart(readings, 7).noted).toBe("Nov 28");
    expect(mightChart(readings, 30).noted).toBe("Nov 14, Nov 28");
  });

  it("draws and notes no event whose Start or End on the chart has no value, so none is noted without its dots (issue 969)", () => {
    const daily = ["2026-11-27", "2026-11-28", "2026-11-29"].map((day) =>
      reading(day, { at: new Date(`${addDays(day, 1)}T01:31:00Z`) }),
    );
    for (const [start, end] of [
      [null, null],
      [90, null],
      [null, 80],
    ] as const) {
      const { html, noted } = mightChart(
        [
          ...daily,
          eventReading("before", "2026-11-28T12:00:00Z", start),
          eventReading("after", "2026-11-28T16:00:00Z", end),
        ],
        7,
      );
      expect([start, end, noted, html.includes("left:calc(")]).toEqual([
        start,
        end,
        undefined,
        false,
      ]);
    }
  });

  it("tells the lead above the chart that the change line stops before an event reading, as the line says (issue 969)", () => {
    const daily = ["2026-11-27", "2026-11-28"].map((day) =>
      reading(day, { at: new Date(`${addDays(day, 1)}T01:31:00Z`) }),
    );
    const end = eventReading("after", "2026-11-29T16:00:00Z", 80);
    const after = mightChart([...daily, end], 7);
    expect([after.lead, after.change]).toEqual([
      "true",
      "No change over 1 day, up to the last daily update",
    ]);
    expect(mightChart(daily, 7).lead).toBe("false");
  });

  it("orders the daily reads by their data's time, then by their days when it is the same", () => {
    const readings = [
      reading("2026-11-25", { at: new Date("2026-11-26T01:31:00Z") }),
      // Fri 00:05 ST's lookup in one alliance held data from Thu 23:20 ST; another's Thu read came at 23:31 ST.
      reading("2026-11-27", { at: new Date("2026-11-27T01:20:00Z"), unionId: 9 }),
      reading("2026-11-26", { at: new Date("2026-11-27T01:31:00Z") }),
      // Data from Sat 23:40 ST, stored on both sides of midnight: the same time, so the days' own order.
      reading("2026-11-29", { at: new Date("2026-11-29T01:40:00Z") }),
      reading("2026-11-28", { at: new Date("2026-11-29T01:40:00Z") }),
    ];
    const days = playerGrowth(readings, "en", en)[0]?.points.map((p) => p.day);
    expect(days).toEqual(["2026-11-25", "2026-11-27", "2026-11-26", "2026-11-28", "2026-11-29"]);
  });

  it("puts an event reading after a daily read of data from the same time", () => {
    const end = "2026-11-29T01:31:00Z"; // Sat 23:31 ST
    const { newest } = mightChart(
      [
        eventReading("after", end, 37_000_000),
        reading("2026-11-27", { at: new Date("2026-11-28T01:31:00Z"), power: 41_000_000 }),
        reading("2026-11-28", { at: new Date(end), power: 37_000_000 }),
      ],
      7,
    );
    expect(newest).toBe("Nov 29, 01:31 · 37.0M · event reading");
  });
});
