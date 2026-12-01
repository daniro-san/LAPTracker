// Issue 1034: the one "as of" formatter, on the public clock and the desk's words: a reading's tracker time on
// the view's day, across days, a range of a few minutes, and nothing at all when the time is missing.
import { describe, expect, it } from "vitest";

import { asOfText, trackerSpan, trackerTime, type TimeWords } from "./tracker-time";

/** The public clock's parts in English on UTC: "Nov 28", "14:01", "server time". */
const f = (o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en", { timeZone: "UTC", ...o });
const clock: TimeWords = {
  day: (d) => f({ month: "short", day: "numeric" }).format(d),
  hhmm: (d) => f({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d),
  word: "server time",
};
const at = (iso: string) => new Date(`2026-11-28T${iso}:00Z`);
const labels = { at: "As of {time}", span: "Tracker data: {from} to {to}" };

describe("the tracker time formatter (issue 1034)", () => {
  it("writes the time alone on the view's day, and a reading's few minutes as a range", () => {
    expect(trackerTime(at("14:01"), clock, at("09:00"))).toBe("14:01 server time");
    const reading = [at("13:58").getTime(), at("14:01").getTime()] as const;
    expect(asOfText({ at: reading }, clock, labels, at("09:00"))).toBe(
      "As of 13:58–14:01 server time",
    );
    expect(asOfText({ from: at("12:01"), to: at("15:17") }, clock, labels, at("12:00"))).toBe(
      "Tracker data: 12:01 to 15:17 server time",
    );
  });

  it("adds the day off the view's day, with no view day, and on both ends across midnight", () => {
    const next = new Date("2026-11-29T00:03:00Z");
    expect(trackerTime(at("23:58"), clock, next)).toBe("Nov 28, 23:58 server time");
    expect(trackerTime(at("23:58"), clock)).toBe("Nov 28, 23:58 server time");
    expect(trackerSpan(at("23:58"), next, clock, at("23:58"))).toEqual({
      from: "Nov 28, 23:58",
      to: "Nov 29, 00:03 server time",
    });
    expect(asOfText({ at: [at("23:58").getTime(), next.getTime()] }, clock, labels)).toBe(
      "As of Nov 28, 23:58 – Nov 29, 00:03 server time",
    );
    expect(trackerTime(at("14:01"), { ...clock, word: "ST" })).toBe("Nov 28, 14:01 ST");
  });

  it("gives nothing when a time is missing, never our read time or half a span", () => {
    expect(trackerTime(null, clock, at("09:00"))).toBeNull();
    expect(asOfText({ at: undefined }, clock, labels)).toBeNull();
    expect(asOfText({ from: at("12:01"), to: null }, clock, labels)).toBeNull();
    expect(asOfText({ from: null, to: at("15:17") }, clock, labels)).toBeNull();
  });
});
