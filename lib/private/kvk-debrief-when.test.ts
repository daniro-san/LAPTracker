// "When the kills came" (issue 924) with invented readings: Start 10:00, the KvK 12:00–16:00, End 16:15 (ST is
// UTC here). One test per rule; the parts always add up to the gains given.
import { describe, expect, it } from "vitest";

import type { EventReading } from "../repo/event-readings";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { kvkWhen, kvkWhenWords } from "./kvk-debrief-when";

const at = (hhmm: string) => new Date(`2026-11-21T${hhmm}:00Z`);
const [OPEN, CLOSE] = [at("12:00"), at("16:00")];

/** A usable reading of `kind` due at `hhmm`, with each uid's kills (null: not sent). */
function reading(
  kind: EventReading["kind"],
  hhmm: string,
  kills: Record<number, number | null>,
): EventReading {
  const dueAt = at(hhmm);
  const members = Object.entries(kills).map(([uid, k]) => ({
    uid: Number(uid),
    name: `Invented ${uid}`,
    x: null,
    y: null,
    kills: k,
    power: null,
  }));
  return { kind, dueAt, readAt: dueAt, runEndedAt: dueAt, usable: true, version: 1, members };
}

/** Member 1: 10 prep, 50 KvK, 5 after. Member 2: 20 in the KvK only. */
const START = reading("start", "10:00", { 1: 100, 2: 200 });
const OPENED = reading("sample", "12:00", { 1: 110, 2: 200 });
const CLOSED = reading("sample", "16:00", { 1: 160, 2: 220 });
const READINGS = [START, OPENED, CLOSED, reading("end", "16:15", { 1: 165, 2: 220 })];
const GAINERS = [
  { uid: 1, gain: 65 },
  { uid: 2, gain: 20 },
];

describe("kvkWhen", () => {
  it("splits each gain at the KvK's own time and its close, and the parts add up", () => {
    expect(kvkWhen(READINGS, GAINERS, OPEN, CLOSE)).toEqual({
      split: { open: OPEN, close: CLOSE, prep: 10, kvk: 70, after: 5, unsplit: 0 },
    });
  });

  it("puts a gain with a missing or falling value under no clear time, never estimated", () => {
    const gaps = READINGS.with(1, reading("sample", "12:00", { 1: null, 2: 230 }));
    expect(kvkWhen(gaps, GAINERS, OPEN, CLOSE)).toEqual({
      split: { open: OPEN, close: CLOSE, prep: 0, kvk: 0, after: 0, unsplit: 85 },
    });
  });

  it("names the reading it lacks and splits nothing", () => {
    const noOpen = READINGS.filter((r) => r.dueAt.getTime() !== OPEN.getTime());
    expect(kvkWhen(noOpen, GAINERS, OPEN, CLOSE)).toEqual({ missing: OPEN });
    const noClose = READINGS.with(2, { ...CLOSED, members: null });
    expect(kvkWhen(noClose, GAINERS, OPEN, CLOSE)).toEqual({ missing: CLOSE });
  });

  it("ends the KvK part at an End due before the close, with no after part", () => {
    const early = [START, OPENED, reading("end", "14:00", { 1: 165, 2: 220 })];
    expect(kvkWhen(early, GAINERS, OPEN, CLOSE)).toEqual({
      split: { open: OPEN, close: CLOSE, prep: 10, kvk: 75, after: null, unsplit: 0 },
    });
  });

  it("closes at an End run early, by its data time, though it was due after the close", () => {
    // Due 16:15, run by hand at 15:18 (its data from 15:17): there is no 16:00 sample, and none is needed.
    const ran = { readAt: at("15:17"), runEndedAt: at("15:18") };
    const early = [START, OPENED, { ...reading("end", "16:15", { 1: 165, 2: 220 }), ...ran }];
    expect(kvkWhen(early, GAINERS, OPEN, CLOSE)).toEqual({
      split: { open: OPEN, close: CLOSE, prep: 10, kvk: 75, after: null, unsplit: 0 },
    });
  });

  it("words: ST times in the labels, and no 'no clear time' row when nothing is unsplit", () => {
    const when = kvkWhen(READINGS, GAINERS, OPEN, CLOSE);
    if (!when) throw new Error("no split");
    const w = kvkWhenWords(when, 85, { t: WORKSPACE_DICTIONARIES.en, language: "en" }, "UTC");
    expect(w.rows.map((r) => [r.label, r.value])).toEqual([
      ["Before 12:00, from the Start", "10"],
      ["12:00–16:00, the KvK", "70"],
      ["After 16:00, to the End", "5"],
    ]);
  });
});
