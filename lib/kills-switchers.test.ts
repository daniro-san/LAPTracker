// Kills gained (D173): a person's two rows can come from two alliances, read at different times (minutes).
import { describe, expect, it } from "vitest";

import { ownMembers, type KillsReading } from "./kills";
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

describe("killsBetween: rows from two alliances at different times", () => {
  /** Member 1 is in RED at From and BLUE at To; `seen` is [their From time, kills, their To time, kills]. */
  const switcher = (
    [fromAt, k0, toAt, k1]: [number, number, number, number],
    later: KillsReading[] = [],
  ) =>
    between(
      [
        reading(slot(0), [
          row(RED, fromAt, [
            [1, k0],
            [3, 0],
          ]),
          row(BLUE, 0, { 2: 0 }),
        ]),
        reading(slot(1), [
          row(RED, fromAt + 5, { 3: 5 }),
          row(BLUE, toAt, [
            [1, k1],
            [2, 3],
          ]),
        ]),
        ...later,
      ],
      BOTH,
      slot(0),
      slot(1),
    );

  it("never gives a gain when the later reading's data isn't later for that person", () => {
    for (const [seen, most] of [
      [[12, 100, 11, 90], 10], // a little before: a gain of −10 otherwise
      [[12, 90, 11, 90], 0], // equal kills: a false 0 otherwise
      [[60, 900, 1, 90], 810], // far before
    ] as const) {
      const m = member(switcher([...seen]), 1);
      expect(m).toMatchObject({ status: "not_newer", gain: null, most });
      expect([m.from, m.to]).toEqual([[RED], [BLUE]]);
    }
    expect(member(switcher([12, 90, 12, 90]), 1)).toMatchObject({
      status: "not_newer",
      gain: null,
    });
    expect(member(switcher([11, 90, 12, 100]), 1)).toMatchObject({ status: "switched", gain: 10 });
  });

  it("calls a higher value at an earlier time a conflict, not a gain", () => {
    expect(member(switcher([12, 100, 11, 130]), 1)).toMatchObject({ status: "fell", gain: null });
  });

  it("limits an unknown gain over the whole period between the listings, in either time order", () => {
    const around = (at: number, kills: number) => [reading(slot(9), [row(RED, at, [[1, kills]])])];
    // Listed at 20 and at 11: clean values at 11 (90) and 20 (100), so up to 10, not 0.
    expect(member(switcher([20, 100, 11, 90]), 1).most).toBe(10);
    // A clean 130 at 40 does not raise the limit; with 100 missing it is the first clean one after it.
    expect(member(switcher([20, 100, 11, 90], around(40, 130)), 1).most).toBe(10);
    const missing = between(
      [
        reading(slot(0), [row(RED, 20, { 1: null }), row(BLUE, 0, [])]),
        reading(slot(1), [row(RED, 30, []), row(BLUE, 11, { 1: 90 })]),
        ...around(40, 130),
      ],
      BOTH,
      slot(0),
      slot(1),
    );
    expect(member(missing, 1)).toMatchObject({ status: "unknown", most: 40 });
  });

  it("uses the earliest and the latest listing of someone listed more than once", () => {
    const result = between(
      [
        reading(slot(0), [row(RED, 30, { 1: 80 }), row(BLUE, 5, { 1: 20 }), row(GREEN, 6, [])]),
        reading(slot(1), [row(RED, 31, []), row(BLUE, 8, []), row(GREEN, 10, { 1: 40 })]),
      ],
      [RED, BLUE, GREEN],
      slot(0),
      slot(1),
    );
    expect(member(result, 1)).toMatchObject({ status: "two_lists", most: 60 });
  });

  it("shows no place when the two readings' times overlap, but keeps each alliance's own gain", () => {
    const result = between(
      [
        reading(slot(0), [row(RED, 12, { 1: 100, 3: 0 }), row(BLUE, 8, { 2: 0 })]),
        reading(slot(1), [
          row(RED, 14, { 3: 5 }),
          row(BLUE, 11, [
            [2, 3],
            [1, 90],
          ]),
        ]),
      ],
      BOTH,
      slot(0),
      slot(1),
    );
    expect(result).toMatchObject({ comparable: false, why: "times", compare: { inside: null } });
    expect([of(result, RED).gain, of(result, BLUE).gain]).toEqual([5, 3]);
    expect(result.members.every((m) => m.place === null)).toBe(true);
  });

  it("needs every To time to be after every From time: touching times don't compare", () => {
    const why = (toAt: number) =>
      between(
        [
          reading(slot(0), [row(RED, 4, { 1: 0 }), row(BLUE, 0, { 2: 0 })]),
          reading(slot(1), [row(RED, 8, { 1: 1 }), row(BLUE, toAt, { 2: 1 })]),
        ],
        BOTH,
        slot(0),
        slot(1),
      ).why;
    expect([why(4), why(4 + 1 / MIN)]).toEqual(["times", null]);
  });

  it("links no complete pair whose times overlap", () => {
    const readings = [
      reading(slot(0), [row(RED, 4, { 1: 0 }), row(BLUE, 0, { 2: 0 })]),
      reading(slot(1), [row(RED, 8, { 1: 1 }), row(BLUE, 4, { 2: 1 })]),
      reading(slot(2), [row(RED, 30, { 1: 1 })]),
    ];
    expect(between(readings, BOTH, slot(0), slot(2)).compare.inside).toBeNull();
  });

  it("counts someone who left for another alliance and came back, over the whole range", () => {
    const readings = every15([{ 1: 10 }, { 2: 0 }], [[], { 1: 15, 2: 0 }], [{ 1: 30 }, { 2: 1 }]);
    expect(member(between(readings, BOTH, slot(0), slot(2)), 1)).toMatchObject({
      status: "counted",
      gain: 20,
    });
  });

  it("widens members' places with a gain that isn't newer, beside another unresolved one", () => {
    const readings = [
      reading(slot(0), [row(RED, 60, { 1: 900, 3: 0, 4: null }), row(BLUE, 0, { 2: 0 })]),
      reading(slot(1), [row(RED, 70, { 3: 5, 4: 8 }), row(BLUE, 1, { 1: 898, 2: 3 })]),
    ];
    const result = between(readings, BOTH, slot(0), slot(1));
    expect(of(result, RED)).toMatchObject({ gain: 5, most: 13, unresolved: 1 });
    // BLUE's own list: member 2 gained 3, and member 1, who isn't in any total, up to 2.
    expect(of(result, BLUE)).toMatchObject({ gain: 3, most: 3 });
    expect(ownMembers(result, BLUE).map((m) => [m.uid, m.gain, m.place])).toEqual([
      [2, 3, [1, 1]],
      [1, null, null],
    ]);
  });

  it("doesn't look for a person in an alliance outside the event's list", () => {
    const readings = every15([{ 1: 5 }, { 2: 0 }, null], [[], { 2: 1 }, { 1: 50 }]);
    expect(member(between(readings, BOTH, slot(0), slot(1)), 1)).toMatchObject({
      status: "only_earlier",
      gain: null,
    });
  });
});
