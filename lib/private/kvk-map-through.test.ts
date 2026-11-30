// The officers' KvK map through one event (D163 amendment 2026-11-28f): kills since Start and since the
// previous reading, one kills median for every reading, why a member has no marker, and one member's
// timeline. Invented names and places only.
import { describe, expect, it } from "vitest";

import type { EventReading } from "../repo/event-readings";
import { readingsOf, stateOf, stepsOf, throughOf, versionOf } from "./kvk-map-through";
import { readingOf } from "./kvk-reading.test-helpers";

const at = (time: string) => new Date(`2026-11-21T${time}:00.000Z`);
const m = (uid: number, kills: number | null, power: number, x: number | null = 1) => ({
  uid,
  name: `Invented ${uid}`,
  x,
  y: x,
  kills,
  power,
});
const readings: EventReading[] = [
  readingOf("start", at("12:00"), [m(1, 100, 1_000), m(2, 50, 500)]),
  readingOf("sample", at("12:15"), [m(1, 120, 1_100), m(2, 60, 500, null)]),
  readingOf("sample", at("12:30"), null),
  readingOf("end", at("16:00"), [m(1, 150, 900), m(2, 80, 520), m(3, 9, 9)]),
];

describe("the KvK map through one event", () => {
  it("has another state when anything about a reading changes", () => {
    const of = (o: Partial<EventReading> = {}) =>
      readingsOf([readingOf("start", at("12:00"), [m(1, 1, 1)], o)], null);
    const [before] = [of()];
    const changes: Partial<EventReading>[] = [
      { kind: "end" },
      { usable: false },
      { readAt: at("12:01") },
      { readAt: null },
      { runEndedAt: at("12:01") },
      { version: 2 },
    ];
    if (!before) throw new Error("no reading");
    for (const change of changes) {
      const after = of(change);
      expect(after?.readings.map(stateOf)).not.toEqual(before.readings.map(stateOf));
      expect(versionOf(after?.readings ?? [])).not.toBe(versionOf(before.readings));
    }
    expect(of()?.readings.map(stateOf)).toEqual(before.readings.map(stateOf));
  });

  it("opens on the newest reading, and on none when the one asked for is not there", () => {
    expect(throughOf(readings, null)).toMatchObject({ chosen: 3, found: true });
    expect(throughOf(readings, "start")).toMatchObject({ chosen: 0, found: true });
    expect(throughOf(readings, at("12:15").toISOString())).toMatchObject({ chosen: 1 });
    const none = at("09:00").toISOString();
    expect(readingsOf(readings, none)).toMatchObject({ chosen: -1, found: false });
    expect(throughOf(readings, none)).toBeNull();
    expect(throughOf([], null)).toBeNull();
  });

  it("counts kills since Start and since the member's previous reading, over a missing one", () => {
    const end = throughOf(readings, null);
    expect(end?.members.map((p) => [p.uid, p.gain, p.sincePrev])).toEqual([
      [1, 50, 30],
      [2, 30, 20],
      // Not in the Start reading: not known, never all of their lifetime kills.
      [3, null, null],
    ]);
  });

  it("keeps one median of the newest known gains for every reading", () => {
    const keys = ["start", at("12:15").toISOString(), at("12:30").toISOString(), "end"];
    expect(keys.map((key) => throughOf(readings, key)?.median)).toEqual([30, 30, 30, 30]);
  });

  it("tells no place stored, not in the reading and no usable reading apart", () => {
    const places = (key: string) => throughOf(readings, key)?.members.map((p) => p.place);
    expect(places(at("12:15").toISOString())).toEqual([{ x: 1, y: 1 }, "noPlace", "notRead"]);
    expect(places(at("12:30").toISOString())).toEqual(["noRow", "noRow", "noRow"]);
  });

  it("gives one member's timeline, and none for someone no reading has", () => {
    expect(stepsOf(readings, 1)?.map((s) => [s.place, s.gain, s.might])).toEqual([
      [{ x: 1, y: 1 }, null, null],
      [{ x: 1, y: 1 }, 20, 100],
      ["noRow", null, null],
      [{ x: 1, y: 1 }, 30, -200],
    ]);
    expect(stepsOf(readings, 99)).toBeNull();
  });
});
