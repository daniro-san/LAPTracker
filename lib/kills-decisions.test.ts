// Kills gained (D173): the rules decided while it was built (issue 929, 2026-11-28). Times are minutes.
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  ownMembers,
  playerSteps,
  type KillsMember,
  type KillsReading,
  type PlayerStep,
} from "./kills";
import { world } from "./kills-worlds.test-helpers";
import {
  between,
  BLUE,
  BOTH,
  GREEN,
  member,
  MIN,
  reading,
  RED,
  row,
  slot,
  type Listed,
} from "./kills.test-helpers";

describe("an alliance's own list", () => {
  const HOUR = 60;
  /** RED was read at 10:00 and BLUE at `blueAt` for From, both at 14:00 for To. Gil (1) moved to BLUE. */
  const moved = (blueAt: number, from: Listed = { 2: 0 }, to: Listed = { 1: 5000, 2: 2000 }) =>
    between(
      [
        reading(slot(0), [row(RED, 10 * HOUR, { 1: 1000, 3: 0 }), row(BLUE, blueAt, from)]),
        reading(slot(1), [row(RED, 14 * HOUR, { 3: 1 }), row(BLUE, 14 * HOUR, to)]),
      ],
      BOTH,
      slot(0),
      slot(1),
    );

  it("never ranks a switcher's 4-hour gain against a 2-hour one, but keeps it with its times", () => {
    const own = ownMembers(moved(12 * HOUR), BLUE);
    expect(own.covers).toBe("both_lists");
    expect(own.members.map((m) => [m.uid, m.status, m.gain, m.place, m.fromAt, m.toAt])).toEqual([
      [2, "counted", 2000, [1, 1], 12 * HOUR * MIN, 14 * HOUR * MIN],
      [1, "switched", 4000, null, 10 * HOUR * MIN, 14 * HOUR * MIN],
    ]);
  });

  it("ranks the switcher too when the whole range is comparable", () => {
    const own = ownMembers(moved(10 * HOUR), BLUE);
    expect(own.covers).toBe("to_list");
    expect(own.members.map((m) => [m.uid, m.place])).toEqual([
      [1, [1, 1]],
      [2, [2, 2]],
    ]);
  });

  it("ranks only people in both lists in another range; the rest of its To list comes last", () => {
    // 4 (null → 9) is in both lists and widens 2's place. 1 switched, with data that isn't later; 5 and 6
    // joined, 6 with known kills; 8 left.
    const result = between(
      [
        reading(slot(0), [row(RED, 300, { 1: 900 }), row(BLUE, 0, { 2: 0, 4: null, 8: 1 })]),
        reading(slot(1), [
          row(RED, 310, {}),
          row(BLUE, 30, { 1: 800, 2: 5, 4: 9, 5: null, 6: 70 }),
        ]),
      ],
      BOTH,
      slot(0),
      slot(1),
    );
    expect(member(result, 1)).toMatchObject({ status: "not_newer", most: 900 - 800 });
    expect(ownMembers(result, BLUE).members.map((m) => [m.uid, m.status, m.place])).toEqual([
      [2, "counted", [1, 2]],
      [4, "unknown", null],
      [1, "not_newer", null],
      [5, "only_later", null],
      [6, "only_later", null],
      [8, "only_earlier", null],
    ]);
  });

  it("covers nobody when the alliance wasn't read at both readings", () => {
    const readings = [
      reading(slot(0), [row(RED, 0, { 1: 0 }), row(BLUE, 0, { 2: 0 })]),
      reading(slot(1), [row(RED, 15, { 1: 3 })]),
    ];
    const own = ownMembers(between(readings, BOTH, slot(0), slot(1)), BLUE);
    expect(own.covers).toBeNull();
    expect(own.members.map((m) => [m.uid, m.status, m.place, m.fromAt])).toEqual([
      [2, "not_read", null, null],
    ]);
  });
});

describe("someone also in a To row that has no newer data", () => {
  it.each([
    ["the first alliance's row", RED, BLUE],
    ["the second alliance's row", BLUE, RED],
  ])("is in two lists, whichever row it is: %s", (_name, stale, fresh) => {
    const lists = (at: number, withNine: boolean) => [
      row(stale, 10, { [stale]: 5, ...(withNine && { 9: 40 }) }),
      row(fresh, at, { [100 + fresh]: 1, 9: at }),
    ];
    const result = between(
      [reading(slot(0), lists(10, false)), reading(slot(1), lists(25, true))],
      BOTH,
      slot(0),
      slot(1),
    );
    expect(result.missing.to).toEqual([stale]);
    const nine = member(result, 9);
    expect([nine.status, nine.gain, nine.to]).toEqual(["two_lists", null, [RED, BLUE]]);
    // The removed row still gives nothing: its own member has no To value, and its alliance no figure.
    expect(member(result, stale).status).toBe("not_read");
    const other = result.alliances.find((a) => a.unionId === fresh);
    expect([other?.counted, other?.unresolved]).toEqual([1, 1]);
  });

  it("isn't listed at To when that row is their only one", () => {
    const result = between(
      [
        reading(slot(0), [row(RED, 0, { 9: 1 }), row(BLUE, 10, { 2: 0 })]),
        reading(slot(1), [row(RED, 15, { 1: 0 }), row(BLUE, 10, { 2: 0, 9: 4 })]),
      ],
      BOTH,
      slot(0),
      slot(1),
    );
    expect(member(result, 9)).toMatchObject({ status: "not_read", gain: null, to: [] });
  });
});

describe("a row of an alliance that isn't on the event's list", () => {
  it("changes no value, double listing, data time, reason or step", () => {
    // GREEN isn't expected. It lists member 1 again at both readings, with a value that would be a fall and a
    // time that would be too far apart and overlap.
    const own = [
      [row(RED, 0, { 1: 10 }), row(BLUE, 1, { 2: 0 })],
      [row(RED, 15, { 1: 14 }), row(BLUE, 16, { 2: 3 })],
    ];
    const green = [row(GREEN, 40, { 1: 900 }), row(GREEN, 2, { 1: 1 })];
    const make = (extra: boolean) =>
      own.map((rows, i) => reading(slot(i), extra ? [...rows, ...green.slice(i, i + 1)] : rows));
    const [without, withGreen] = [make(false), make(true)];
    const result = between(withGreen, BOTH, slot(0), slot(1));
    expect(result).toEqual(between(without, BOTH, slot(0), slot(1)));
    expect(member(result, 1)).toMatchObject({ status: "counted", gain: 4, to: [RED] });
    expect([result.why, result.fromAt, result.toAt]).toEqual([[], [0, MIN], [15 * MIN, 16 * MIN]]);
    const steps = (readings: KillsReading[]) =>
      playerSteps({ uid: 1, expected: BOTH, readings, shown: readings.map((r) => r.key) });
    expect(steps(withGreen)).toEqual(steps(without));
    expect(steps(withGreen)).toHaveLength(1);
  });
});

describe("the nearest complete readings", () => {
  /** Readings by their two alliances' times; null = not read. */
  const compare = (ats: [number, number | null][], from: number, to: number) => {
    const readings = ats.map(([red, blue], i) =>
      reading(slot(i), [
        row(RED, red, { 1: i }),
        ...(blue === null ? [] : [row(BLUE, blue, { 2: i })]),
      ]),
    );
    return between(readings, BOTH, slot(from), slot(to)).compare;
  };

  it("tries an earlier second reading inside, when the nearest range can't be compared", () => {
    // Reading 2 is complete, but RED's data in it is reading 0's.
    expect(
      compare(
        [
          [0, 0],
          [60, 60],
          [0, 3],
          [180, null],
        ],
        0,
        3,
      ),
    ).toEqual({
      inside: [slot(0), slot(1)],
      around: null,
    });
  });

  it("tries a later second reading around, when the nearest range can't be compared", () => {
    // From misses BLUE. The first complete reading at or after To shares too little time with reading 0.
    expect(
      compare(
        [
          [0, 4],
          [10, null],
          [12, 15],
          [60, 60],
        ],
        1,
        2,
      ),
    ).toEqual({
      inside: null,
      around: [slot(0), slot(3)],
    });
  });

  it("shows none when no second reading works", () => {
    expect(
      compare(
        [
          [0, 0],
          [0, 1],
          [0, 2],
          [180, null],
        ],
        0,
        3,
      ),
    ).toEqual({
      inside: null,
      around: null,
    });
  });
});

type Found = KillsMember | undefined;

describe("a player's timeline follows the event rule", () => {
  it("has no step where the tracker sent different members with the same time", () => {
    // BLUE's second row has its first row's time, but now lists the player: the event says not_read.
    const readings = [
      reading(slot(0), [row(RED, 0, { 1: 5 }), row(BLUE, 10, {})]),
      reading(slot(1), [row(RED, 20, {}), row(BLUE, 10, { 1: 9 })]),
    ];
    expect(member(between(readings, BOTH, slot(0), slot(1)), 1).status).toBe("not_read");
    const shown = readings.map((r) => r.key);
    expect(playerSteps({ uid: 1, expected: BOTH, readings, shown })).toEqual([]);
    // A longer step, to a row with newer data, follows the same rule and shows both real times.
    const later = [...readings, reading(slot(2), [row(RED, 30, {}), row(BLUE, 40, { 1: 12 })])];
    const steps = playerSteps({
      uid: 1,
      expected: BOTH,
      readings: later,
      shown: later.map((r) => r.key),
    });
    expect(steps.map((s) => [s.from, s.to, s.fromAt, s.toAt, s.gain])).toEqual([
      [slot(0), slot(2), 0, 40 * MIN, 7],
    ]);
  });

  it("has parts that add up to the known whole", () => {
    // 0 at 0, 4 at 12, then 3 at 11 in another alliance: the whole is +3, so there is no part of +4.
    const readings = [
      reading(slot(0), [row(RED, 0, { 1: 0 }), row(BLUE, 1, {})]),
      reading(slot(1), [row(RED, 12, { 1: 4 }), row(BLUE, 2, {})]),
      reading(slot(2), [row(RED, 13, {}), row(BLUE, 11, { 1: 3 })]),
    ];
    const shown = readings.map((r) => r.key);
    const steps = playerSteps({ uid: 1, expected: BOTH, readings, shown });
    expect(steps.map((x) => [x.from, x.to, x.gain])).toEqual([[slot(0), slot(2), 3]]);
    // With the last reading's data later than 12, both parts are there.
    const later = readings.with(2, reading(slot(2), [row(RED, 13, {}), row(BLUE, 14, { 1: 6 })]));
    const parts = playerSteps({ uid: 1, expected: BOTH, readings: later, shown });
    expect(parts.map((x) => [x.from, x.to, x.gain])).toEqual([
      [slot(0), slot(1), 4],
      [slot(1), slot(2), 2],
    ]);
  });

  it("starts again after a reading whose data is newer than all that follow it", () => {
    const readings = [
      reading(slot(0), [row(RED, 90, { 1: 50 }), row(BLUE, 5, {}), row(GREEN, 1, {})]),
      reading(slot(1), [row(RED, 91, {}), row(BLUE, 30, { 1: 10 }), row(GREEN, 2, {})]),
      reading(slot(2), [row(RED, 92, {}), row(BLUE, 45, { 1: 25 }), row(GREEN, 3, {})]),
    ];
    const shown = readings.map((r) => r.key);
    const steps = playerSteps({ uid: 1, expected: [RED, BLUE, GREEN], readings, shown });
    expect(steps.map((s) => [s.from, s.to, s.gain])).toEqual([[slot(1), slot(2), 15]]);
  });

  it("matches the event result on every step, misses none, and adds up to a known whole", () => {
    const seen = { steps: 0, wholes: 0, none: new Set<string>() };
    const rekeyed = (readings: readonly KillsReading[], window: number): KillsReading[] =>
      readings.map((r, i) => ({ ...r, key: slot(window * 10 + i), window }));

    /** Each pair of one window's readings: its event result, and the step between them if there is one. */
    const checkPairs = (
      keys: string[],
      steps: PlayerStep[],
      of: (a: string, b: string) => Found,
    ) => {
      const at = (key: string) => keys.indexOf(key);
      for (const [i, from] of keys.entries())
        for (const to of keys.slice(i + 1)) {
          const m = of(from, to);
          const step = steps.find((s) => s.from === from && s.to === to);
          const status = step && (step.switched ? "switched" : "counted");
          if (step) expect([m?.gain, m?.status]).toEqual([step.gain, status]);
          if (m?.gain === null) seen.none.add(m.status);
          const covered = steps.some((s) => at(s.from) < at(to) && at(from) < at(s.to));
          expect(covered || typeof m?.gain !== "number").toBe(true);
        }
    };
    /** A window with a known gain: its parts go from its first reading to its last, and add up to it. */
    const checkWhole = (keys: string[], steps: PlayerStep[], whole: number) => {
      seen.wholes++;
      expect([steps[0]?.from, steps.at(-1)?.to]).toEqual([keys[0], keys.at(-1)]);
      expect(steps.slice(1).map((s) => s.from)).toEqual(steps.slice(0, -1).map((s) => s.to));
      expect(steps.reduce((t, s) => t + s.gain, 0)).toBe(whole);
    };
    fc.assert(
      fc.property(world, world, (one, two) => {
        const expected = one.expected.length > two.expected.length ? one.expected : two.expected;
        const windows = [rekeyed(one.readings, 1), rekeyed(two.readings, 2)];
        const readings = windows.flat();
        const shown = readings.map((r) => r.key);
        for (const uid of [0, 1, 2, 3, 4, 5, 6]) {
          const steps = playerSteps({ uid, expected, readings, shown });
          const inWindow = windows.map((_, w) => steps.filter((s) => s.window === w + 1));
          expect(inWindow.flat()).toEqual(steps);
          windows.forEach((own, w) => {
            const keys = own.map((r) => r.key);
            const result = (a: string, b: string) =>
              between(own, expected, a, b).members.find((x) => x.uid === uid);
            const mine = inWindow[w] ?? [];
            expect(mine.every((s) => keys.includes(s.from) && s.toAt > s.fromAt)).toBe(true);
            checkPairs(keys, mine, result);
            const whole = result(keys[0] ?? "", keys.at(-1) ?? "")?.gain;
            if (typeof whole === "number") checkWhole(keys, mine, whole);
            seen.steps += mine.length;
          });
        }
      }),
      { seed: 1736, numRuns: 1000 },
    );
    expect(seen.steps).toBeGreaterThan(1000);
    expect(seen.wholes).toBeGreaterThan(1000);
    for (const status of ["two_lists", "unknown", "not_newer", "not_read", "never"])
      expect(seen.none, status).toContain(status);
  }, 120_000);
});

describe("why two readings can't be compared", () => {
  type At = number | null;
  const i1 = 7;
  const compare = (from: [At, At], to: [At, At]) => {
    const rows = (ats: [At, At], plus: number) =>
      ats.flatMap((at, i) => (at === null ? [] : [row(i + 1, at, { [i + 1]: plus })]));
    const readings = [reading(slot(0), rows(from, 0)), reading(slot(1), rows(to, i1))];
    const result = between(readings, BOTH, slot(0), slot(1));
    expect(result.comparable).toBe(result.why.length === 0);
    return result;
  };
  const why = (from: [At, At], to: [At, At]) => compare(from, to).why;

  it("names every reason that applies, in order, from the rows there are", () => {
    expect(why([0, 1], [15, 16])).toEqual([]);
    expect(why([0, 6], [100, 101])).toEqual(["times_apart"]);
    expect(why([0, 1], [100, 106])).toEqual(["times_apart"]);
    expect(why([0, 4], [10, 14])).toEqual(["overlap"]);
    expect(why([0, 20], [15, 21])).toEqual(["times_apart", "overlap"]);
    expect(why([0, null], [15, 16])).toEqual(["not_read"]);
    expect(why([0, 20], [15, null])).toEqual(["not_read", "times_apart", "overlap"]);
    // A To row with no newer data isn't a reading, so its time is no reason: To is 15 alone.
    expect(why([0, 2], [15, 2])).toEqual(["not_read"]);
    expect(why([null, null], [null, null])).toEqual(["not_read"]);
  });

  it("needs all alliances to share at least 80% of the whole time, exactly", () => {
    // Shared 8 of 10 minutes is enough; one millisecond less is not.
    expect(why([0, 2], [10, 10])).toEqual([]);
    expect(why([0, 2 + 1 / MIN], [10, 10])).toEqual(["overlap"]);
    // Nothing shared: the times touch, or are the wrong way round.
    expect(why([0, 4], [4, 8])).toEqual(["overlap"]);
    // RED 5 → 6 and BLUE 0 → 11: each reading is within 5 minutes, but they share 1 minute of 11.
    expect(why([5, 0], [6, 11])).toEqual(["overlap"]);
    expect(compare([5, 0], [6, 11]).alliances.every((x) => x.place === null)).toBe(true);
  });

  it("is only the missing list when an event has no alliances", () => {
    const readings = [reading(slot(0), [row(RED, 0, {})]), reading(slot(1), [row(RED, 15, {})])];
    expect(between(readings, [], slot(0), slot(1)).why).toEqual(["no_alliances"]);
  });

  it("adds no gains across alliances over different times, but keeps each alliance's own", () => {
    for (const [from, to] of [
      [
        [0, 6],
        [100, 101],
      ],
      [
        [0, 4],
        [10, 14],
      ],
    ] as [At, At][][] as [[At, At], [At, At]][]) {
      const result = compare(from, to);
      expect(result.server).toEqual({ gain: null, alliances: 2, expected: 2 });
      expect(result.alliances.map((x) => [x.gain, x.fromAt, x.toAt])).toEqual(
        [0, 1].map((i) => [i1, (from[i] ?? 0) * MIN, (to[i] ?? 0) * MIN]),
      );
    }
    // A missing alliance alone doesn't hide the known sum, which says how many alliances it is from.
    expect(compare([0, null], [15, 16]).server).toEqual({ gain: i1, alliances: 1, expected: 2 });
  });
});
