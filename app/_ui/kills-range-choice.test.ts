import { describe, expect, it } from "vitest";

import { copy, withEnglish } from "@/lib/copy";
import { TRANSLATIONS } from "@/lib/i18n";
import { pickRange, type RangeRead } from "@/lib/queries";
import { serverInstant } from "@/lib/schedule";

import { makeClock } from "./format";
import { choiceOf, kvkTimes } from "./kills-range-choice";

// Not a whole-hour-from-UTC zone, so a time read as UTC or through a fixed offset lands on no slot.
const translated = Object.entries(TRANSLATIONS).map(([tag, t]) => [tag, withEnglish(t)] as const);
const cfg = { SERVER_TZ: "America/St_Johns" };
const st = (hhmm: string) => serverInstant("2026-11-28", hhmm, cfg);

/** A KvK's readings: the Start at 10:30, a sample at each of `slots`, the End at `end` (by `endReadAt`), server
 * time. */
function readings(slots: string[], end = "16:15"): RangeRead[] {
  const times = ["10:30", ...slots, end];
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
  const { choice } = choiceOf(
    reads,
    { from, to, toKey: "end" },
    kvkTimes(st("12:00")),
    null,
    clock,
    copy,
  );
  return choice.presets.map((p) => [p.label, p.from, p.to]);
}

describe("the KvK's 12:00 to 16:00 quick range (its game clock, KVK_EVENT_MIN)", () => {
  it("takes the readings at 12:00 and 16:00 server time, between the KvK's other two", () => {
    const slots = ["11:45", "12:00", "13:45", "15:45", "16:00"];
    expect(presets(readings(slots)).slice(0, 3)).toEqual([
      ["KvK (12:00 → End)", "12:00", "16:15"],
      ["12:00 → 16:00", "12:00", "16:00"],
      ["Whole KvK (from Start)", "10:30", "16:15"],
    ]);
  });

  it("ends at an End read before 16:00", () => {
    expect(presets(readings(["11:45", "12:00", "13:00", "15:15"], "15:20"))).toContainEqual([
      "12:00 → 15:20",
      "12:00",
      "15:20",
    ]);
  });

  it("takes the nearest reading inside for a missing edge slot, says its time, and needs two", () => {
    expect(presets(readings(["11:45", "12:15", "15:45"]))).toContainEqual([
      "12:15 → 15:45",
      "12:15",
      "15:45",
    ]);
    const labels = presets(readings(["11:00", "12:00"])).map(([label]) => label);
    expect(labels.slice(0, 2)).toEqual(["KvK (12:00 → End)", "Whole KvK (from Start)"]);
  });
});

describe("the quick ranges while there is no End", () => {
  const key = (hhmm: string) => `${st(hhmm).toISOString().slice(0, 16)}Z`;
  /** The Start at 10:30 and a sample at each of `slots`, with their URL keys; no End. */
  const running = (slots: string[]): RangeRead[] =>
    ["10:30", ...slots].map((time, id) => ({
      key: id === 0 ? "start" : key(time),
      id,
      kind: id === 0 ? "before" : "sample",
      at: st(time),
      window: 1,
      usable: true,
    }));
  const choose = (reads: RangeRead[], search: Record<string, string> = {}) => {
    const range = pickRange(reads, search);
    if (!range) throw new Error("two readings");
    const clock = makeClock("en", cfg.SERVER_TZ);
    return choiceOf(reads, range, kvkTimes(st("12:00")), null, clock, copy).choice;
  };

  it("run to the latest reading by its time, with links that move on with the readings", () => {
    const presets = choose(running(["10:45", "12:00", "12:15", "13:15"])).presets;
    expect(presets.map((p) => [p.label, p.from, p.to]).slice(0, 4)).toEqual([
      ["KvK (12:00 → 13:15)", key("12:00"), "end"],
      ["12:00 → 13:15", key("12:00"), key("16:00")],
      ["Whole KvK (from Start)", "start", "end"],
      ["Last hour", key("12:15"), key("13:15")],
    ]);
  });

  it("stop at 16:00 once that reading is stored", () => {
    const presets = choose(running(["10:45", "12:00", "16:00", "16:15"])).presets;
    expect(presets.map((p) => [p.label, p.to]).slice(0, 2)).toEqual([
      ["KvK (12:00 → 16:15)", "end"],
      ["12:00 → 16:00", key("16:00")],
    ]);
  });

  // Any From and To, apart from the quick ranges, as before (owner, 2026-11-30).
  it("keep a time still ahead chosen in the picker, with what it shows so far", () => {
    const search = { kills_from: key("10:45"), kills_to: key("14:00") };
    const now = choose(running(["10:45", "12:00", "13:15"]), search);
    const later = choose(running(["10:45", "12:00", "13:15", "13:30"]), search);
    expect([now.to, later.to]).toEqual([key("14:00"), key("14:00")]);
    expect(now.options.slice(-2)).toEqual([
      { key: key("14:00"), label: "14:00 · so far 13:15" },
      { key: "end", label: "13:15 · so far" },
    ]);
    expect([now.toLabel, later.toLabel]).toEqual(["13:15", "13:30"]);
  });

  it("put the time first in each picker label, in every language: a phone cuts off what follows", () => {
    const reads = running(["10:45", "13:15"]).map((r, i) => ({ ...r, usable: i !== 1 }));
    const range = pickRange(reads, { kills_from: "start", kills_to: key("14:00") });
    if (!range) throw new Error("two readings");
    const clock = makeClock("en", cfg.SERVER_TZ);
    for (const [tag, words] of [["en", copy], ...translated] as const) {
      const { choice } = choiceOf(reads, range, kvkTimes(st("12:00")), null, clock, words);
      const late = choice.options.filter((o) => !/^\d\d:\d\d/.test(o.label));
      expect([tag, late]).toEqual([tag, []]);
    }
  });
});
