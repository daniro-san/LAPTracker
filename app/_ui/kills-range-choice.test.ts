import { describe, expect, it } from "vitest";

import { copy } from "@/lib/copy";
import type { RangeRead } from "@/lib/queries";
import { serverInstant } from "@/lib/schedule";

import { makeClock } from "./format";
import { choiceOf, kvkTimes } from "./kills-range-choice";

// Not a whole-hour-from-UTC zone, so a time read as UTC or through a fixed offset lands on no slot.
const cfg = { SERVER_TZ: "America/St_Johns" };
const st = (hhmm: string) => serverInstant("2026-11-28", hhmm, cfg);

/** A KvK's readings: the Start at 10:30, a sample at each of `slots`, the End at 16:15, server time. */
function readings(slots: string[]): RangeRead[] {
  const times = ["10:30", ...slots, "16:15"];
  return times.map((time, id) => {
    const kind = id === 0 ? "before" : id === times.length - 1 ? "after" : "sample";
    return { key: time, id, kind, at: st(time), window: 1, usable: true };
  });
}

/** The quick ranges as `[label, from, to]`, the reading keys being their server times. */
function presets(reads: RangeRead[]) {
  const [from, to] = [reads[0], reads.at(-1)];
  if (!from || !to) throw new Error("two readings");
  const clock = makeClock("en", cfg.SERVER_TZ);
  const { choice } = choiceOf(reads, { from, to }, kvkTimes(st("12:00"), cfg), clock, copy);
  return choice.presets.map((p) => [p.label, p.from, p.to]);
}

describe("the KvK's 10:45 to 14:00 quick range", () => {
  it("takes the readings at 10:45 and 14:00 server time, between the KvK's other two", () => {
    const slots = ["10:45", "11:00", "12:00", "13:45", "14:00", "14:15"];
    expect(presets(readings(slots)).slice(0, 3)).toEqual([
      ["KvK (12:00 → End)", "12:00", "16:15"],
      ["10:45 → 14:00", "10:45", "14:00"],
      ["Pre-KvK (from Start)", "10:30", "16:15"],
    ]);
  });

  it("takes the nearest reading inside for a missing edge slot, says its time, and needs two", () => {
    expect(presets(readings(["11:00", "12:00", "13:45", "14:15"]))).toContainEqual([
      "11:00 → 13:45",
      "11:00",
      "13:45",
    ]);
    const labels = presets(readings(["12:00", "14:15"])).map(([label]) => label);
    expect(labels.slice(0, 2)).toEqual(["KvK (12:00 → End)", "Pre-KvK (from Start)"]);
  });
});
