// Issue 960: a Start read after the event began says so, in minutes, and nothing shows when it was read on
// time or either time is unknown (lib/late-start.ts), in the public pages' English words.
import { describe, expect, it } from "vitest";

import { en } from "./copy";
import { lateStartLines, lateStartText } from "./late-start";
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

// Issue 1123: Origin of the Curse's window 2 fights from 12:30 ST, which only lib/schedule.ts knows. The server
// here is UTC−2, so the event's own time (00:10 ST) is 02:10 UTC and window 2's fight is 14:30 UTC.
describe("a later window's Start read after its fight began (issue 1123)", () => {
  const zone = "Etc/GMT+2";
  const st = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en", { timeZone: zone, ...o });
  const server: TimeWords = {
    day: (d) => st({ month: "short", day: "numeric" }).format(d),
    hhmm: (d) => st({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d),
    word: "server time",
  };
  const origin = { eventAtUtc: at("02:10"), manual: false };
  const labels = { event: en.killsContext.lateStart, window: en.killsContext.lateStartWindow };
  const lines = (window2: Date) =>
    lateStartLines(
      [
        { n: 2, at: window2 },
        { n: 1, at: at("02:05") },
      ],
      origin,
      zone,
      server,
      labels,
    );

  it("says when window 2's Start was read after 12:30 ST", () => {
    expect(lines(at("14:47"))).toEqual([
      "Window 2 began at 12:30; its Start data is from 12:47 server time, 17 min later. Kills from before then are not counted.",
    ]);
  });

  it("shows nothing when window 2's Start was read before 12:30 ST", () => {
    expect(lines(at("14:20"))).toEqual([]);
  });
});
