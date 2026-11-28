import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import type { ClockSlot, EventClock } from "@/lib/fight-clock";
import { textOf } from "@/lib/html.test-helpers";
import { fill } from "@/lib/words";

import { makeClock } from "./format";
import { clockHeadline, peakKills, PulseDetails, PulseStrip, stripsReadout } from "./PulseStrip";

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
          copy: en,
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
