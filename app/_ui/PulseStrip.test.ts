import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import type { ClockSlot, EventClock } from "@/lib/fight-clock";
import { textOf } from "@/lib/html.test-helpers";
import { fill } from "@/lib/words";

import { makeClock } from "./format";
import {
  clockHeadline,
  hourAxis,
  peakKills,
  PulseDetails,
  PulseStrip,
  stripsReadout,
  stripWords,
} from "./PulseStrip";

const zone = makeClock("en-GB", "UTC");
const at = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00Z`);

/** One event whose single 12:00 slot gained `kills`, out of `total` kills since Start. */
const eventOf = (kills: number, total: number): EventClock => {
  const slot: ClockSlot = {
    at: at("12:00"),
    minute: 720,
    kills,
    share: kills / total,
    state: "moved",
    alliances: 3,
    parts: [],
    read: { from: at("12:00"), to: at("12:15") },
  };
  return { slots: [slot], kills: total, busiest: null };
};

describe("strips drawn on one scale (compare page, D158 rule 2)", () => {
  // A big event's slot holds 100 kills (10% of it); a small one's 50 (50% of it). By share, the small one
  // would stand taller with fewer kills; by kills it stands half as tall.
  const big = eventOf(100, 1_000);
  const small = eventOf(50, 100);
  const columns = [{ minute: 720, at: at("12:00") }];

  it("draws each column against the most kills of both, written on the top line", () => {
    const peak = peakKills([big, small]);
    expect(peak).toBe(100);
    const strip = (clock: EventClock) =>
      renderToStaticMarkup(
        createElement(PulseStrip, {
          columns,
          clock,
          peak,
          everyMin: 15,
          zone,
          words: stripWords(en),
          locale: "en-GB",
        }),
      );
    const height = (html: string) => /height:max\(2px, ([\d.]+)%\)/.exec(html)?.[1];
    expect([height(strip(big)), height(strip(small))]).toEqual(["100", "50"]);
    expect(textOf(strip(small))).toContain(fill(en.ledger.readoutKills, { kills: "100" }));
  });

  it("names kills, not shares, in the readout and the Details table", () => {
    const events = [
      { short: "A", clock: big },
      { short: "B", clock: small },
    ];
    const { items } = stripsReadout(columns, events, 15, zone, en, "en-GB");
    expect(items[0]?.line).toBe(
      `A ${fill(en.ledger.readoutKills, { kills: "100" })} · B ${fill(en.ledger.readoutKills, { kills: "50" })}`,
    );
    const details = textOf(
      renderToStaticMarkup(
        createElement(PulseDetails, {
          columns,
          events: events.map((e) => ({ key: e.short, label: e.short, clock: e.clock })),
          clock: zone,
          everyMin: 15,
          copy: en,
          locale: "en-GB",
          lead: "Pulse",
        }),
      ),
    );
    expect(details).toContain(`A · ${en.ledger.kills}`);
    expect(details).not.toMatch(/%/);
  });
});

describe("clockHeadline (issue 903)", () => {
  it("names the busiest 30 minutes, their kills and their share of the event's kills since Start", () => {
    const clock = {
      slots: [],
      kills: 15_300_000,
      busiest: { index: 2, from: at("12:30"), to: at("13:00"), kills: 5_100_000, share: 1 / 3 },
    } as EventClock;
    expect(clockHeadline(clock, 15, zone, en, "en-GB")).toBe(
      fill(en.ledger.fightClockHeadline, {
        from: "12:30",
        to: zone.time(at("13:00")),
        kills: "5.10M",
        share: "33%",
      }),
    );
  });

  it("says there are too few readings while no busiest span is named", () => {
    const clock = { slots: [], kills: 0, busiest: null } as EventClock;
    expect(clockHeadline(clock, 15, zone, en, "en-GB")).toBe(
      fill(en.ledger.fightClockNoBusiest, { span: 30 }),
    );
  });
});

describe("hourAxis (issue 964)", () => {
  /** 15-minute columns from `hhmm` for `hours` hours; past midnight the server minute keeps counting. */
  const columnsOf = (hhmm: string, hours: number) =>
    Array.from({ length: hours * 4 }, (_, i) => {
      const when = new Date(at(hhmm).getTime() + i * 15 * 60_000);
      const [h, m] = hhmm.split(":").map(Number) as [number, number];
      return { minute: h * 60 + m + i * 15, at: when };
    });
  const shown = (columns: ReturnType<typeof columnsOf>, tier: "narrow" | "wide") =>
    hourAxis(columns, 15, zone)
      .filter((m) => m[tier])
      .map((m) => m.text);

  it("thins a 13-hour event's hours on a phone so they stand a label apart, and shows each hour from 640 px", () => {
    const columns = columnsOf("06:00", 13);
    expect(shown(columns, "narrow")).toEqual([
      "06:00",
      "08:00",
      "10:00",
      "12:00",
      "14:00",
      "19:00",
    ]);
    expect(shown(columns, "wide")).toEqual([
      ...["06:00", "07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00"],
      ...["15:00", "16:00", "17:00", "19:00"],
    ]);
  });

  it("labels the Start and the End off the hour, across midnight", () => {
    const columns = columnsOf("20:30", 7);
    for (const tier of ["narrow", "wide"] as const) {
      const labels = shown(columns, tier);
      expect([labels[0], labels.at(-1)]).toEqual(["20:30", "03:30"]);
    }
  });

  it("puts each label at its own column, the End on the last column's right edge", () => {
    const columns = columnsOf("14:00", 1);
    const html = renderToStaticMarkup(
      createElement(PulseStrip, {
        columns,
        clock: { slots: [], kills: 0, busiest: null },
        peak: 0,
        everyMin: 15,
        zone,
        words: stripWords(en),
        locale: "en-GB",
      }),
    );
    expect(html).toMatch(/grid-column:1;grid-row:1"[^>]*>14:00</);
    expect(html).toMatch(/grid-column:4;grid-row:1" class="[^"]*justify-self-end[^"]*">15:00</);
  });
});

describe("the desk's KvK band (issue 284)", () => {
  it("shades only the columns inside the band", () => {
    const slots = ["11:45", "12:00"].map((hhmm, i): ClockSlot => ({
      ...(eventOf(10, 100).slots[0] as ClockSlot),
      at: at(hhmm),
      minute: 705 + 15 * i,
    }));
    const html = renderToStaticMarkup(
      createElement(PulseStrip, {
        columns: slots.map((s) => ({ minute: s.minute, at: s.at })),
        clock: { slots, kills: 100, busiest: null },
        peak: 10,
        everyMin: 15,
        zone,
        words: stripWords(en),
        locale: "en-GB",
        band: { from: 720, to: 960 },
      }),
    );
    const shaded = [...html.matchAll(/<li data-at="(\d)"[^>]*class="([^"]*)"/g)].map((m) =>
      m[2]?.includes("bg-ink/10"),
    );
    expect(shaded).toEqual([false, true]);
  });
});
