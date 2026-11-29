// Kills gained (D173): orders, places, top lists, standalone lists, splits and a player's timeline.
import { describe, expect, it } from "vitest";

import { listGain, ownMembers, playerSteps, splitOf, topOf, type KillsReading } from "./kills";
import {
  between,
  BLUE,
  BOTH,
  every15,
  GREEN,
  member,
  MIN,
  reading,
  RED,
  row,
  slot,
  type Listed,
} from "./kills.test-helpers";

describe("orders, places and lists", () => {
  it("ranks only members in both lists when someone may have come from an unread alliance", () => {
    const readings = every15([null, { 2: 0 }], [[], { 2: 1, 9: 5 }]);
    const result = between(readings, BOTH, slot(0), slot(1));
    expect(member(result, 9)).toMatchObject({ status: "not_read", most: null });
    expect(ownMembers(result, BLUE).members.map((m) => [m.uid, m.place])).toEqual([
      [2, [1, 1]],
      [9, null],
    ]);
  });

  it("without places, orders alliances by tag, then id, with the newest label of their own", () => {
    // GREEN isn't read at the second reading, so there are no places. BLUE's tag changed.
    const readings = [
      reading(slot(0), [
        row(RED, 0, { 1: 0 }, "ZED"),
        row(BLUE, 0, { 2: 0 }, "OLD"),
        row(GREEN, 0, {}, "AAA"),
      ]),
      reading(slot(1), [row(RED, 15, { 1: 90 }, "ZED"), row(BLUE, 15, { 2: 1 }, "NEW")]),
    ];
    const result = between(readings, [RED, BLUE, GREEN], slot(0), slot(1));
    expect(result.comparable).toBe(false);
    // The labels given (T1, T2, T3) are only for an alliance with no row of its own.
    expect(result.alliances.map((a) => [a.unionId, a.tag])).toEqual([
      [GREEN, "AAA"],
      [BLUE, "NEW"],
      [RED, "ZED"],
    ]);
  });

  it("adds up the five highest gains of an alliance, not the sixth", () => {
    const gains = { 1: 1, 2: 10, 3: 100, 4: 1_000, 5: 10_000, 6: 100_000 };
    const none = Object.fromEntries(Object.keys(gains).map((uid) => [uid, 0]));
    const readings = every15([none], [gains]);
    const result = between(readings, [RED], slot(0), slot(1));
    expect(result.alliances[0]).toMatchObject({ gain: 111_111, top5: 111_110 });
  });

  it("gives a switcher's times from the alliance they were in at each reading", () => {
    const readings = [
      reading(slot(0), [row(RED, 0, { 1: 5 }), row(BLUE, 1, { 2: 0 })]),
      reading(slot(1), [row(RED, 62, {}), row(BLUE, 60, { 1: 9, 2: 3 })]),
    ];
    const own = ownMembers(between(readings, BOTH, slot(0), slot(1)), BLUE);
    expect(own.members.map((m) => [m.uid, m.fromAt, m.toAt])).toEqual([
      [1, 0, 60 * MIN],
      [2, MIN, 60 * MIN],
    ]);
  });

  it("rounds a step's minutes to the nearest one", () => {
    const steps = [1.4, 1.5, 1.6].map((at) => {
      const readings = [
        reading(slot(0), [row(RED, 0, { 1: 5 })]),
        reading(slot(1), [row(RED, at, { 1: 9 })]),
      ];
      return playerSteps({ uid: 1, expected: [RED], readings, shown: [slot(0), slot(1)] });
    });
    expect(steps.map((s) => s[0]?.minutes)).toEqual([1, 2, 2]);
  });

  it("orders by place, then tag or name; without places, by alliance, then gain inside it", () => {
    const start: Listed[] = [
      { 1: 0, 2: 0 },
      { 3: 0, 4: 0 },
    ];
    const end: Listed[] = [
      { 1: 1, 2: 5 },
      { 3: 9, 4: 9 },
    ];
    const full = between(every15(start, end), BOTH, slot(0), slot(1));
    expect(full.alliances.map((a) => a.unionId)).toEqual([BLUE, RED]);
    expect(full.members.map((m) => [m.uid, m.place])).toEqual([
      [3, [1, 1]],
      [4, [1, 1]],
      [2, [3, 3]],
      [1, [4, 4]],
    ]);
    const partial = between(every15([...start, null], [...end, null]), [1, 2, 3], slot(0), slot(1));
    expect(partial.alliances.map((a) => a.unionId)).toEqual([1, 2, 3]);
    expect(partial.members.map((m) => m.uid)).toEqual([2, 1, 3, 4]);
  });

  it("keeps a member who left in their alliance's list, with no place", () => {
    const readings = every15([{ 1: 0, 2: 4 }], [{ 1: 3 }]);
    const own = ownMembers(between(readings, [RED], slot(0), slot(1)), RED);
    expect(own.members.map((m) => [m.uid, m.status, m.place])).toEqual([
      [1, "counted", [1, 1]],
      [2, "only_earlier", null],
    ]);
  });

  it("never cuts a tied group out of a top list: it shows all of it, or none past twice the size", () => {
    const tied = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: i, gain: 5, place: [1, n] as const }));
    const zero = { id: 99, gain: 0, place: [1, 1] as const };
    const unknown = { id: 98, gain: null, place: null };
    expect(topOf([...tied(6), zero, unknown], 3)).toHaveLength(6);
    expect(topOf(tied(7), 3)).toEqual([]);
  });

  it("treats nulls, falls and repeated uids as unresolved in a standalone list", () => {
    const list = (members: Listed) => row(1, 0, members).members;
    const from = list({ 1: 0, 2: 5, 3: null, 4: 1, 5: 9 });
    const to = list([
      [1, 7],
      [2, 4],
      [3, 8],
      [4, 2],
      [4, 2],
      [6, 1],
    ]);
    expect(listGain(from, to)).toEqual({ gain: 7, counted: 1, unresolved: 3 });
    expect(listGain(list({ 1: null }), list({ 1: 5 })).gain).toBeNull();
  });
});

describe("splitOf", () => {
  const rows = {
    from: row(RED, 0, { 1: 10, 2: 3 }),
    to: row(RED, 15, { 1: 15, 3: 4 }),
  };
  const result = between(
    [reading(slot(0), [rows.from]), reading(slot(1), [rows.to])],
    [RED],
    slot(0),
    slot(1),
  );

  it("explains the total's change exactly", () => {
    expect(splitOf(result, RED, rows)).toEqual({
      gained: 5,
      joined: 1,
      joinedKills: 4,
      left: 1,
      leftKills: 3,
      other: 0,
    });
  });

  it("is hidden when a stored total is wrong or missing, or a uid is repeated", () => {
    for (const side of ["from", "to"] as const) {
      for (const totalKills of [rows[side].totalKills, null].map((t) =>
        t === null ? null : t + 1,
      ))
        expect(splitOf(result, RED, { ...rows, [side]: { ...rows[side], totalKills } })).toBeNull();
    }
    const twice = row(RED, 15, [
      [1, 15],
      [3, 4],
      [3, 4],
    ]);
    expect(splitOf(result, RED, { ...rows, to: twice })).toBeNull();
  });

  it("is hidden when its rows are not the ones the gains came from", () => {
    expect(
      splitOf(result, RED, {
        ...rows,
        to: row(RED, 15, { 1: 16, 3: 4 }),
      }),
    ).toBeNull();
  });
});

describe("playerSteps", () => {
  type Seen = [reading: number, unionId: number, at: number, kills: number | null];
  interface Points {
    readings: KillsReading[];
    shown: string[];
  }
  /** Readings that list one player (uid 1) as `seen` says. */
  const points = (
    seen: Seen[],
    window = 1,
    inRange: (r: number) => boolean = () => true,
  ): Points => {
    const numbers = [...new Set(seen.map(([r]) => r))];
    const readings = numbers.map((r) => {
      const unions = [...new Set(seen.filter((x) => x[0] === r).map((x) => x[1]))];
      const rows = unions.map((id) => {
        const own = seen.filter((x) => x[0] === r && x[1] === id);
        return row(
          id,
          own[0]?.[2] ?? 0,
          own.map(([, , , kills]) => [1, kills] as const),
        );
      });
      return reading(slot(r), rows, window);
    });
    return { readings, shown: numbers.filter(inRange).map(slot) };
  };
  const both = (a: Points, b: Points): Points => ({
    readings: [...a.readings, ...b.readings],
    shown: [...a.shown, ...b.shown],
  });
  const stepsOf = (p: Points) => playerSteps({ uid: 1, expected: BOTH, ...p });
  const steps = (p: Points) =>
    stepsOf(p).map((s) => [s.fromAt / MIN, s.toAt / MIN, s.gain, s.switched, s.largest]);

  it("goes from known kills to the next known ones, with the time between them", () => {
    const seen = points([
      [0, RED, 0, 100],
      [1, RED, 15, null],
      [2, RED, 30, 600],
      [3, RED, 45, 650],
    ]);
    expect(stepsOf(seen).map((s) => [s.gain, s.minutes, s.largest])).toEqual([
      [500, 30, true],
      [50, 15, false],
    ]);
  });

  it("names no largest rise when two are equal or none is above 0", () => {
    const at = (...kills: number[]) => points(kills.map((k, i) => [i, RED, i * 15, k]));
    expect(stepsOf(at(0, 5, 10)).some((s) => s.largest)).toBe(false);
    expect(stepsOf(at(3, 3)).map((s) => [s.gain, s.largest])).toEqual([[0, false]]);
  });

  it("never crosses the time between two windows", () => {
    const one = points([
      [0, RED, 0, 100],
      [1, RED, 15, 180],
    ]);
    const two = points(
      [
        [2, RED, 700, 300],
        [3, RED, 715, 350],
      ],
      2,
    );
    expect(steps(both(one, two)).map(([, , gain]) => gain)).toEqual([80, 50]);
  });

  it("uses readings outside the range only to find a conflict", () => {
    const seen: Seen[] = [
      [0, RED, 0, 5],
      [1, RED, 15, 9],
      [2, RED, 30, 12],
      [3, RED, 45, 10],
    ];
    expect(steps(points(seen, 1, (r) => r <= 1))).toEqual([[0, 15, 4, false, true]]);
    expect(steps(points(seen, 1, (r) => r <= 2))).toEqual([[0, 15, 4, false, true]]);
  });

  it("skips data that isn't newer", () => {
    const seen = points([
      [0, RED, 20, 5],
      [1, BLUE, 11, 5],
      [2, BLUE, 20, 5],
      [3, BLUE, 40, 8],
    ]);
    expect(steps(seen)).toEqual([[20, 40, 3, true, true]]);
  });

  it("never starts or ends a step where someone is listed twice, and steps over it with both times", () => {
    const sameAlliance = points([
      [0, RED, 0, 5],
      [1, RED, 15, 6],
      [1, RED, 15, 6],
      [2, RED, 30, 8],
    ]);
    expect(steps(sameAlliance)).toEqual([[0, 30, 3, false, true]]);
    const switched = points([
      [0, RED, 0, 5],
      [1, RED, 15, 7],
      [1, BLUE, 17, 8],
      [2, BLUE, 30, 9],
    ]);
    expect(steps(switched)).toEqual([[0, 30, 4, true, true]]);
    const twoInARow = points([
      [0, RED, 0, 5],
      [1, RED, 15, 6],
      [1, BLUE, 16, 6],
      [2, RED, 30, 7],
      [2, BLUE, 31, 7],
      [3, BLUE, 45, 9],
    ]);
    expect(steps(twoInARow)).toEqual([[0, 45, 4, true, true]]);
  });

  it("still finds a fall that only a repeated listing shows", () => {
    const seen = points([
      [0, RED, 0, 5],
      [1, RED, 15, 9],
      [1, BLUE, 16, 9],
      [2, RED, 30, 8],
    ]);
    expect(steps(seen)).toEqual([]);
  });
});
