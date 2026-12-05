// The KvK debrief's kills by 15 minutes (issue 284) with invented readings: Start 11:30, samples every 15
// minutes, the KvK 12:00–13:00, End 13:15 (ST is UTC here). One test per rule; the slots and `rest` always add up
// to the gains "When the kills came" splits.
import { describe, expect, it } from "vitest";

import type { EventReading } from "../repo/event-readings";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { kvkSlots, kvkSlotsWords } from "./kvk-debrief-slots";
import { kvkWhen } from "./kvk-debrief-when";

const at = (hhmm: string) => new Date(`2026-11-21T${hhmm}:00Z`);
const [OPEN, CLOSE] = [at("12:00"), at("13:00")];

/** A usable reading of `kind` due at `hhmm`, with each uid's [kills, might] (kills null: not sent). */
function reading(
  kind: EventReading["kind"],
  hhmm: string,
  rows: Record<number, [number | null, number]>,
): EventReading {
  const dueAt = at(hhmm);
  const members = Object.entries(rows).map(([uid, [kills, power]]) => ({
    uid: Number(uid),
    name: `Invented ${uid}`,
    x: null,
    y: null,
    kills,
    power,
  }));
  return { kind, dueAt, readAt: dueAt, runEndedAt: dueAt, usable: true, version: 1, members };
}

/** Member 1 gains 10 before the KvK, 30 + 20 in it, 5 after; member 2 gains 40 at 12:30–12:45 only, and loses
 * might at 12:15–12:30. */
const READINGS = [
  reading("start", "11:30", { 1: [100, 9], 2: [200, 9] }),
  reading("sample", "11:45", { 1: [110, 9], 2: [200, 9] }),
  reading("sample", "12:00", { 1: [110, 9], 2: [200, 9] }),
  reading("sample", "12:15", { 1: [140, 8], 2: [200, 9] }),
  reading("sample", "12:30", { 1: [140, 8], 2: [200, 8] }),
  reading("sample", "12:45", { 1: [160, 7], 2: [240, 8] }),
  reading("sample", "13:00", { 1: [160, 7], 2: [240, 8] }),
  reading("end", "13:15", { 1: [165, 7], 2: [240, 8] }),
];
const GAINERS = [
  { uid: 1, gain: 65 },
  { uid: 2, gain: 40 },
];
const slots = (readings: EventReading[]) => kvkSlots(readings, GAINERS, OPEN, CLOSE, 15);
const killsOf = (readings: EventReading[]) => slots(readings)?.pulse.map((p) => p.kills);

describe("kvkSlots", () => {
  it("places each step's kills in its 15-minute slot, adding up to the split of When the kills came", () => {
    const s = slots(READINGS);
    expect(s?.pulse.map((p) => p.from)).toEqual(
      ["11:30", "11:45", "12:00", "12:15", "12:30", "12:45", "13:00"].map(at),
    );
    expect(s?.pulse.map((p) => p.kills)).toEqual([10, 0, 30, 0, 60, 0, 5]);
    expect(s?.rest).toBe(0);
    const when = kvkWhen(READINGS, GAINERS, OPEN, CLOSE);
    expect(when && "split" in when && when.split).toMatchObject({ prep: 10, kvk: 90, after: 5 });
  });

  it("leaves a member's part with a missing or falling value out of every slot, never estimated", () => {
    const gap = READINGS.with(3, reading("sample", "12:15", { 1: [null, 8], 2: [200, 9] }));
    // Member 1's KvK part (50) goes to rest; their part before it (10) and after it (5) stay placed.
    expect(killsOf(gap)).toEqual([10, 0, 0, 0, 40, 0, 5]);
    expect(slots(gap)?.rest).toBe(50);
  });

  it("shows no reading, not 0, where a reading is missing, and the kills across it go to rest", () => {
    const missing = READINGS.filter((r) => r.dueAt.getTime() !== at("12:15").getTime());
    const s = slots(missing);
    expect(s?.pulse.map((p) => p.state)).toEqual([
      "moved",
      "still",
      "missing",
      "missing",
      "moved",
      "still",
      "moved",
    ]);
    expect(s?.pulse.map((p) => p.kills)).toEqual([10, 0, null, null, 60, 0, 5]);
    expect(s?.rest).toBe(30);
  });

  it("names a slot no member's kills or might moved in as no update from the game", () => {
    const states = slots(READINGS)?.pulse.map((p) => p.state);
    // 11:45–12:00 and 12:45–13:00: nobody changed. 12:15–12:30: member 2's might alone changed, an update with 0
    // kills.
    expect(states).toEqual(["moved", "still", "moved", "moved", "moved", "still", "moved"]);
    expect(slots(READINGS)?.pulse[3]?.kills).toBe(0);
  });

  it("lists in each slot only the members whose kills there are above 0", () => {
    expect(slots(READINGS)?.who).toEqual([[1], [], [1], [], [1, 2], [], [1]]);
  });
});

describe("kvkSlots without a split", () => {
  it("returns null with no frame, a missing frame, or sampling off", () => {
    expect(kvkSlots([], GAINERS, OPEN, CLOSE, 15)).toBeNull();
    const noOpen = READINGS.filter((r) => r.dueAt.getTime() !== OPEN.getTime());
    expect(kvkSlots(noOpen, GAINERS, OPEN, CLOSE, 15)).toBeNull();
    expect(kvkSlots(READINGS, GAINERS, OPEN, CLOSE, 0)).toBeNull();
    expect(slots(READINGS)).not.toBeNull();
  });
});

describe("kvkSlotsWords", () => {
  it("names the busiest 30 minutes with their share of the kills gained, and each slot's readout", () => {
    const s = slots(READINGS);
    if (!s) throw new Error("no slots");
    const w = kvkSlotsWords(
      s,
      105,
      { open: OPEN, close: CLOSE, everyMin: 15 },
      { t: WORKSPACE_DICTIONARIES.en, language: "en" },
      "UTC",
    );
    expect(w.lead).toBe(
      "Busiest 30 minutes: 12:15–12:45 ST, 60 kills, 57% of the kills gained together.",
    );
    expect(w.initial).toBe(4);
    expect(w.items[4]).toEqual({
      label: "12:30–12:45",
      line: "60 kills · 2 members gained kills",
      who: "Who gained kills, 12:30–12:45 ST (2)",
    });
    expect(w.items[1]).toEqual({
      label: "11:45–12:00",
      line: "No update from the game",
      who: null,
    });
    expect(w.band).toEqual({ from: 12 * 60, to: 13 * 60 });
  });
});
