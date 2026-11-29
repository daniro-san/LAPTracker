import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import { textOf } from "@/lib/html.test-helpers";
import type { PlayerHistory, PlayerInAlliance, ProgressReading } from "@/lib/queries";

import { DossierHead } from "./DossierHead";
import { makeClock } from "./format";
import { inRange } from "./growth";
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
    const event = (phase: "before" | "after", at: string, power: number) =>
      reading("2026-11-28", {
        at: new Date(at),
        day: null,
        event: { phase } as ProgressReading["event"],
        power,
      });
    /** An event on Sat 10:00–14:00 ST, with Saturday's daily read of data from `at`. */
    const chart = (at: string) => {
      const readings = [
        reading("2026-11-27", { at: new Date("2026-11-28T01:31:00Z"), power: 41_000_000 }), // Fri 23:31 ST
        reading("2026-11-28", { at: new Date(at), power: 40_700_000 }),
        event("before", "2026-11-28T12:00:00Z", 40_000_000),
        event("after", "2026-11-28T16:00:00Z", 37_000_000),
      ].sort((a, b) => a.at.getTime() - b.at.getTime());
      const html = renderToStaticMarkup(
        createElement(GrowthCard, {
          series: playerGrowth(readings, "en", en).slice(0, 1),
          range: 7,
          hrefOf: () => "/",
          // A viewer's own clock at UTC, where data from 23:31 ST is already the next date.
          clock: makeClock("en", "UTC", { own: true, date: null }),
          copy: en,
        }),
      );
      const xs = (d: string | undefined) =>
        [...(d ?? "").matchAll(/[ML]([\d.]+) /g)].map((m) => Number(m[1]));
      const [, daily] = xs(/d="([^"]*)" fill="none"/.exec(html)?.[1]);
      const [start, end] = xs(/d="([^"]*)" stroke="currentColor" stroke-width="7"/.exec(html)?.[1]);
      const drawn = Object.entries({ daily, start, end })
        .sort(([, a], [, b]) => Number(a) - Number(b))
        .map(([name]) => name);
      const newest = textOf(/<p aria-live[^>]*>.*?<\/p>/.exec(html)?.[0] ?? "");
      return [drawn.join(" "), newest, /aria-label="(Might: [^"]*)"/.exec(html)?.[1]];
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
});
