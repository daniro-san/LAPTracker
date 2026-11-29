import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { addDays } from "@/lib/calendar-time";
import { en } from "@/lib/copy";
import { textOf } from "@/lib/html.test-helpers";
import type { PlayerHistory, PlayerInAlliance, ProgressReading } from "@/lib/queries";

import { DossierHead } from "./DossierHead";
import { makeClock } from "./format";
import { inRange, type GrowthRange } from "./growth";
import { GrowthCard } from "./GrowthCard";
import { playerAlliance, playerFacts, playerGrowth } from "./PlayerDossier";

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

/** An event's reading of data from `at`. */
const eventReading = (phase: "before" | "after", at: string, power: number) =>
  reading("2026-11-28", {
    at: new Date(at),
    day: null,
    event: { phase } as ProgressReading["event"],
    power,
  });

/** The might chart as the page draws it, and its texts: the accessible name, the newest reading's line and
 * the change line. */
function mightChart(
  list: ProgressReading[],
  range: GrowthRange,
  bands: { from: Date; to: Date }[] = [],
) {
  const readings = [...list].sort((a, b) => a.at.getTime() - b.at.getTime());
  const html = renderToStaticMarkup(
    createElement(GrowthCard, {
      series: playerGrowth(readings, "en", en).slice(0, 1),
      range,
      hrefOf: () => "/",
      // A viewer's own clock at UTC, where data from 23:31 ST is already the next date.
      clock: makeClock("en", "UTC", { own: true, date: null }),
      copy: en,
      bands,
    }),
  );
  return {
    html,
    name: /aria-label="(Might: [^"]*)"/.exec(html)?.[1],
    newest: textOf(/<p aria-live[^>]*>.*?<\/p>/.exec(html)?.[0] ?? ""),
    change: textOf(/<\/h3>(<p .*?<\/p>)/.exec(html)?.[1] ?? ""),
  };
}

/** The x of each vertex of a drawn path, in chart %. */
const xsOf = (html: string, path: RegExp) =>
  [...(path.exec(html)?.[1] ?? "").matchAll(/[ML]([\d.]+) /g)].map((m) => Number(m[1]));
const LINE = /d="([^"]*)" fill="none"/;
const HOLLOW = /d="([^"]*)" stroke="currentColor" stroke-width="7"/;

const head = (r: PlayerInAlliance | null, newest: ProgressReading | undefined) => {
  const alliance = playerAlliance(r, newest, history);
  const facts = playerFacts({ read: r, alliance, newest, history, copy: en });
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
      const { html, newest, name } = mightChart(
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
      return [drawn.join(" "), newest, name];
    };
    const endNewest = [
      "Nov 28, 16:00 · 37.0M · event reading",
      "Might: 41.0M on Nov 27, 37.0M on Nov 28",
    ];
    // Sat 09:00 ST, 12:00 ST and 23:31 ST.
    expect(chart("2026-11-28T11:00:00Z")).toEqual(["daily start end", ...endNewest]);
    expect(chart("2026-11-28T14:00:00Z")).toEqual(["start daily end", ...endNewest]);
    expect(chart("2026-11-29T01:31:00Z")).toEqual([
      "start end daily",
      "Nov 28 · 40.7M",
      "Might: 41.0M on Nov 27, 40.7M on Nov 28",
    ]);
  });

  it.each([
    // The page's day, its range, the range's first day (a KvK Saturday) and its newest read's day.
    ["Sunday", 7, "2026-11-21", "Might: 40.0M on Nov 21, 41.4M on Nov 28", "+1.40M over 7 days"],
    ["Tuesday", 30, "2026-10-31", "Might: 40.0M on Oct 31, 46.0M on Nov 30", "+6.00M over 30 days"],
    [
      "Saturday",
      90,
      "2026-08-29",
      "Might: 40.0M on Aug 29, 58.0M on Nov 27",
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

  it("starts at the range's first daily read: earlier event readings and ended windows are left out, and an open window starts there", () => {
    const [before, after] = ["2026-11-22T00:30:00Z", "2026-11-22T03:00:00Z"]; // Sat 22:30 to Sun 01:00 ST
    const { html } = mightChart(
      [
        reading("2026-11-21", { at: new Date("2026-11-22T01:31:00Z"), power: 40_000_000 }),
        reading("2026-11-28", { at: new Date("2026-11-29T01:31:00Z"), power: 41_000_000 }),
        eventReading("before", "2026-11-21T12:00:00Z", 39_500_000),
        eventReading("after", "2026-11-21T16:00:00Z", 39_000_000),
        eventReading("before", before, 39_000_000),
        eventReading("after", after, 38_000_000),
      ],
      7,
      [
        { from: new Date("2026-11-21T12:00:00Z"), to: new Date("2026-11-21T16:00:00Z") },
        { from: new Date(before), to: new Date(after) },
      ],
    );
    expect(xsOf(html, LINE)[0]).toBe(0);
    // 89 minutes of 7 days after the first read: only the End of the event that crosses midnight.
    expect(xsOf(html, HOLLOW)).toEqual([0.88]);
    const windows = [...html.matchAll(/left:calc\(([-\d.]+)% - max\(([-\d.]+)%/g)];
    expect(windows.map(([, middle, half]) => Number(middle) - Number(half))).toEqual([0]);
  });

  it("orders the daily reads by their data's time when it differs from their days", () => {
    const readings = [
      reading("2026-11-25", { at: new Date("2026-11-26T01:31:00Z") }),
      // Fri 00:05 ST's lookup in one alliance held data from Thu 23:20 ST; another's Thu read came at 23:31 ST.
      reading("2026-11-27", { at: new Date("2026-11-27T01:20:00Z"), unionId: 9 }),
      reading("2026-11-26", { at: new Date("2026-11-27T01:31:00Z") }),
    ];
    const days = playerGrowth(readings, "en", en)[0]?.points.map((p) => p.day);
    expect(days).toEqual(["2026-11-25", "2026-11-27", "2026-11-26"]);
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
