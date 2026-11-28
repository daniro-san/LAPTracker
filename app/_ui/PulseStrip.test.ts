import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import type { EventClock } from "@/lib/fight-clock";
import { fill } from "@/lib/words";

import { makeClock } from "./format";
import { clockHeadline } from "./PulseStrip";

const zone = makeClock("en-GB", "UTC");
const at = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00Z`);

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
