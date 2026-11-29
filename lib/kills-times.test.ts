// Kills gained (D173): which readings compare, and nearby readings. Times are minutes.
import { describe, expect, it } from "vitest";

import {
  between,
  BLUE,
  BOTH,
  every15,
  GREEN,
  member,
  MIN,
  of,
  reading,
  RED,
  row,
  slot,
} from "./kills.test-helpers";

describe("killsBetween: which readings compare", () => {
  it("shows every alliance's figure with its times, but no places, when one was read two hours late", () => {
    const readings = [
      reading(
        slot(0),
        [RED, BLUE, GREEN].map((id) => row(id, 0, [[id, 0]])),
      ),
      reading(slot(1), [
        row(RED, 15, { 1: 5 }),
        row(BLUE, 135, { 2: 6 }),
        row(GREEN, 135, { 3: 7 }),
      ]),
    ];
    const result = between(readings, [RED, BLUE, GREEN], slot(0), slot(1));
    expect(result).toMatchObject({ comparable: false, why: ["times_apart", "overlap"] });
    expect(result.toAt).toEqual([15 * MIN, 135 * MIN]);
    expect(result.alliances.map((a) => [a.gain, a.toAt, a.place])).toEqual([
      [5, 15 * MIN, null],
      [6, 135 * MIN, null],
      [7, 135 * MIN, null],
    ]);
  });

  it("allows 5 minutes between alliances' data, not a millisecond more, and not through a middle one", () => {
    const at = (...to: number[]) => {
      const ids = to.map((_, i) => i + 1);
      const readings = [
        reading(
          slot(0),
          ids.map((id) => row(id, 0, [[id, 0]])),
        ),
        reading(
          slot(1),
          ids.map((id, i) => row(id, to[i] as number, [[id, 1]])),
        ),
      ];
      return between(readings, ids, slot(0), slot(1)).why;
    };
    expect(at(100, 105)).toEqual([]);
    expect(at(100, 105 + 1 / MIN)).toEqual(["times_apart"]);
    expect(at(95, 100, 105)).toEqual(["times_apart"]);
  });

  it("treats a To row with no newer data as not read, never as 0", () => {
    const readings = [
      reading(slot(0), [row(RED, 10, { 1: 5 }), row(BLUE, 10, { 2: 0 })]),
      reading(slot(1), [row(RED, 10, { 1: 5 }), row(BLUE, 15, { 2: 4 })]),
    ];
    const result = between(readings, BOTH, slot(0), slot(1));
    expect(result).toMatchObject({ why: ["not_read"], missing: { from: [], to: [RED] } });
    expect(of(result, RED)).toMatchObject({ gain: null, most: null, toAt: null });
    expect(member(result, 1)).toMatchObject({ status: "not_read", gain: null });
  });

  it("shows a missing alliance's exact figures between its own nearest readings", () => {
    const readings = every15(
      [{ 1: 10 }, { 2: 0 }],
      [null, { 2: 1 }],
      [{ 1: 16 }, { 2: 2 }],
      [{ 1: 30 }, { 2: 3 }],
    );
    const result = between(readings, BOTH, slot(1), slot(3));
    expect(result.alliances.map((a) => a.place)).toEqual([null, null]);
    const times = { to: slot(3), toAt: 45 * MIN };
    expect(of(result, RED).nearby).toEqual({
      inside: { from: slot(2), fromAt: 30 * MIN, ...times, gain: 14 },
      around: { from: slot(0), fromAt: 0, ...times, gain: 20 },
    });
    expect(result.compare).toEqual({ inside: [slot(2), slot(3)], around: [slot(0), slot(3)] });
  });

  it("skips a nearby reading with no newer data to the next real one, or shows no range", () => {
    const red = (...ats: [number, number][]) => ats.map(([i, at]) => [i, at, [[1, at]]] as const);
    const readings = [0, 1, 2, 3].map((i) =>
      reading(slot(i), [
        row(BLUE, i * 15, { 2: 0 }),
        ...red([0, 100], [2, 100], [3, 200]).flatMap(([r, at, list]) =>
          r === i ? [row(RED, at, list)] : [],
        ),
      ]),
    );
    const shown = of(between(readings, BOTH, slot(0), slot(1)), RED).nearby;
    expect(shown?.around).toMatchObject({ from: slot(0), to: slot(3), toAt: 200 * MIN, gain: 100 });
    const without = of(between(readings.slice(0, 3), BOTH, slot(0), slot(1)), RED).nearby;
    expect(without).toEqual({ inside: null, around: null });
  });

  it("leaves someone in two lists out of a nearby figure too", () => {
    const readings = every15(
      [{ 1: 10, 9: 1 }, { 2: 0 }],
      [null, { 2: 1 }],
      [
        { 1: 16, 9: 5 },
        { 2: 2, 9: 5 },
      ],
    );
    expect(of(between(readings, BOTH, slot(0), slot(1)), RED).nearby?.around?.gain).toBe(6);
  });

  it("links to the earlier complete reading, and never mixes it into the newest figures", () => {
    const readings = every15([{ 1: 0 }, { 2: 0 }], [{ 1: 4 }, { 2: 5 }], [null, { 2: 9 }]);
    const result = between(readings, BOTH, slot(0), slot(2));
    expect([of(result, RED).gain, of(result, BLUE).gain]).toEqual([null, 9]);
    expect(result.server).toEqual({ gain: 9, alliances: 1, expected: 2 });
    expect(result.compare).toEqual({ inside: [slot(0), slot(1)], around: null });
  });

  it("links no pair in which some alliance has no newer data", () => {
    const readings = [
      reading(slot(0), [row(RED, 0, { 1: 0 }), row(BLUE, 1, { 2: 0 })]),
      reading(slot(1), [row(RED, 2, { 1: 1 }), row(BLUE, 1, { 2: 0 })]),
      reading(slot(2), [row(RED, 30, { 1: 1 })]),
    ];
    expect(between(readings, BOTH, slot(0), slot(2)).compare).toEqual({
      inside: null,
      around: null,
    });
  });

  it("compares nothing for an event with no alliance list", () => {
    const result = between(every15([[]], [[]]), [], slot(0), slot(1));
    expect(result).toMatchObject({ comparable: false, why: ["no_alliances"], alliances: [] });
    expect(result.server).toEqual({ gain: null, alliances: 0, expected: 0 });
  });
});
