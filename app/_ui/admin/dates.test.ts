// Admin dates (issue 915): the glossary's date words in English, "ST" after a server time. Invented instants.
import { describe, expect, it } from "vitest";

import { stClock, utcDay } from "./dates";

describe("admin dates (issue 915)", () => {
  it("writes a server time in date words with ST, and a UTC day in date words", () => {
    // Sun 22 Nov 2026, 11:20 UTC = 09:20 at UTC−2.
    const clock = stClock("Etc/GMT+2");
    const at = new Date("2026-11-22T11:20:00Z");
    expect(clock.stamp(at)).toBe("Sun, Nov 22, 09:20 ST");
    expect(clock.time(at)).toBe("09:20 ST");
    expect(clock.weekday(at)).toBe("Sun, Nov 22");
    expect(utcDay(new Date("2026-11-22T23:30:00Z"))).toBe("Sun, Nov 22");
  });
});
