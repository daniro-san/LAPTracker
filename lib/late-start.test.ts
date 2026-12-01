// Issue 960: a Start read after the event began says so, in minutes, and nothing shows when it was read on
// time or either time is unknown (lib/late-start.ts), in the public pages' English words.
import { describe, expect, it } from "vitest";

import { en } from "./copy";
import { lateStartText } from "./late-start";
import type { TimeWords } from "./tracker-time";

const f = (o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en", { timeZone: "UTC", ...o });
const clock: TimeWords = {
  day: (d) => f({ month: "short", day: "numeric" }).format(d),
  hhmm: (d) => f({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d),
  word: "server time",
};
const at = (hhmm: string) => new Date(`2026-12-05T${hhmm}:00Z`);
const late = (startAt: Date | number | null, eventAt: Date | null) =>
  lateStartText(startAt, eventAt, clock, en.killsContext.lateStart);

describe("a Start read after the event began (issue 960)", () => {
  it("shows nothing when the Start was read before the event began or within its first minute", () => {
    expect(late(at("00:02"), at("00:10"))).toBeNull();
    expect(late(at("00:10").getTime() + 59_000, at("00:10"))).toBeNull();
  });

  it("says when a late Start was read, how many minutes after, and that earlier kills are not counted", () => {
    expect(late(at("00:31").getTime() + 40_000, at("00:10"))).toBe(
      "The event began at 00:10; its Start data is from 00:31 server time, 21 min later. Kills from before then are not counted.",
    );
  });

  it("shows nothing when the Start's time or the event's time is unknown", () => {
    expect(late(null, at("00:10"))).toBeNull();
    expect(late(at("00:31"), null)).toBeNull();
  });
});
