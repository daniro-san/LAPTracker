import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import type { PlayerProgress } from "@/lib/queries";

import type { Clock } from "./format";
import { summaryText } from "./PlayerProgress";

const week = { from: { power: 100 }, power: 4, alliance: { tag: "OGs", medianPercent: 4.1 } };
/** The 7-day range's summary; the others have none. */
const progressOf = (summary: object) =>
  ({ readings: [], summary: { 7: summary, 30: null, 90: null } }) as unknown as PlayerProgress;
const progress = progressOf(week);
const clock = (day: string) => ({ day: () => day }) as unknown as Clock;

describe("summaryText", () => {
  it("states the player's change and the typical member's, in percent", () => {
    expect(summaryText(progress, 7, false, clock("Oct 24"), "en", en)).toBe(
      "You: +4.0% since Oct 24. Typical [OGs] member: +4.1%.",
    );
    expect(summaryText(progress, 30, false, clock("Oct 24"), "en", en)).toBeNull();
  });

  it("says the change stops at the last daily update when the chart's newest reading is an event's (issue 969)", () => {
    expect(summaryText(progress, 7, true, clock("Oct 24"), "en", en)).toBe(
      "You: +4.0% since Oct 24, up to the last daily update. Typical [OGs] member: +4.1%.",
    );
  });

  it("states only the player's change when there is no alliance median or no tag to name it by", () => {
    for (const alliance of [null, { tag: null, medianPercent: 4.1 }]) {
      const p = progressOf({ ...week, alliance });
      expect(summaryText(p, 7, false, clock("Oct 24"), "en", en)).toBe("You: +4.0% since Oct 24.");
    }
  });

  it("states the change as an amount when the older might is 0", () => {
    const p = progressOf({ ...week, from: { power: 0 }, power: 4_000_000, alliance: null });
    expect(summaryText(p, 7, false, clock("Oct 24"), "en", en)).toBe("You: +4.00M since Oct 24.");
  });

  it("does not double the full stop when the date ends with one", () => {
    const copy = { ...en, ledger: { ...en.ledger, progressMight: "Du: {change} seit {date}." } };
    expect(summaryText(progress, 7, false, clock("24. Okt."), "en", copy)).toMatch(
      /^Du: \+4\.0% seit 24\. Okt\. Typical/,
    );
  });
});
