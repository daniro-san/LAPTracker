// The officers' KvK map through one event (D163 amendment 2026-11-28f): kills since Start and since the
// previous reading, one kills median for every reading, why a member has no marker, and one member's
// timeline. Invented names and places only.
import { describe, expect, it } from "vitest";

import type { EventReading } from "../repo/event-readings";
import { stepsOf, throughOf } from "./kvk-map-through";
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
  it("opens on the newest reading and says when the one asked for is not there", () => {
    expect(throughOf(readings, null)).toMatchObject({ chosen: 3, found: true });
    expect(throughOf(readings, "start")).toMatchObject({ chosen: 0, found: true });
    expect(throughOf(readings, at("12:15").toISOString())).toMatchObject({ chosen: 1 });
    expect(throughOf(readings, at("09:00").toISOString())).toMatchObject({
      chosen: 3,
      found: false,
    });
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

  it("tells no place stored at a reading from not read at that time", () => {
    const places = (key: string) => throughOf(readings, key)?.members.map((p) => p.place);
    expect(places(at("12:15").toISOString())).toEqual([{ x: 1, y: 1 }, "noPlace", "notRead"]);
    expect(places(at("12:30").toISOString())).toEqual(["notRead", "notRead", "notRead"]);
  });

  it("gives one member's timeline, and none for someone no reading has", () => {
    expect(stepsOf(readings, 1)?.map((s) => [s.place, s.gain, s.might])).toEqual([
      [{ x: 1, y: 1 }, null, null],
      [{ x: 1, y: 1 }, 20, 100],
      ["notRead", null, null],
      [{ x: 1, y: 1 }, 30, -200],
    ]);
    expect(stepsOf(readings, 99)).toBeNull();
  });
});
