// Generated histories for lib/kills.ts (D173). Each player has one true kills line over time, and every
// alliance row copies it at that row's own time, so a true change is always read off that line, never worked
// out as a stored To value minus a stored From value. Fixed seeds; 1,000 cases each.
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  ownMembers,
  placesOf,
  type KillsMember,
  type KillsReading,
  type KillsResult,
  type Place,
} from "./kills";
import { between, historyOf, MIN, reading, row, slot } from "./kills.test-helpers";

const READINGS = 4;
const END = 110; // Minutes a true line covers: past the last row of the widest spacing.
const runs = (seed: number) => ({ seed, numRuns: 1000 });

interface World {
  expected: number[];
  readings: KillsReading[];
  /** A player's true kills at a minute. */
  truth: (uid: number, at: number) => number;
  range: [string, string];
}

const line = fc
  .tuple(
    fc.constantFrom<number[]>(0, 0, 1, 5, 90),
    fc.array(fc.tuple(fc.nat(END), fc.integer({ min: 1, max: 9 })), { maxLength: 12 }),
  )
  .map(
    ([start, rises]) =>
      (at: number) =>
        rises.reduce((kills, [when, n]) => kills + (when <= at ? n : 0), start),
  );

/** Mostly true; `n` times out of 100 the other way. */
const rarely = (n: number) => fc.nat(99).map((x) => x < n);

/** Where one player is at one reading: 0 nowhere, else an alliance; `also` a second list; `twice` repeated. */
const listing = fc.record({
  at: fc.oneof({ weight: 3, arbitrary: fc.constant(-1) }, fc.nat(3)),
  also: rarely(4),
  twice: rarely(2),
  missing: rarely(8),
});

const world: fc.Arbitrary<World> = fc
  .record({
    alliances: fc.integer({ min: 1, max: 3 }),
    gap: fc.constantFrom(2, 4, 15, 25),
    lines: fc.array(fc.record({ line, never: rarely(5), home: fc.nat(2) }), {
      minLength: 1,
      maxLength: 7,
    }),
    offsets: fc.array(fc.constantFrom(0, 0, 1, 2, 4, 9), { minLength: 3, maxLength: 3 }),
    rows: fc.array(fc.record({ unread: rarely(5), late: rarely(6), repeated: rarely(4) }), {
      minLength: READINGS * 3,
      maxLength: READINGS * 3,
    }),
    listings: fc.array(listing, { minLength: READINGS * 7, maxLength: READINGS * 7 }),
    range: fc.constantFrom([0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]),
  })
  .map(({ alliances, gap, lines, offsets, rows, listings, range }) => {
    const expected = Array.from({ length: alliances }, (_, i) => i + 1);
    const times = new Map<string, number>();
    const readings = Array.from({ length: READINGS }, (_, r) => {
      const present = expected.flatMap((id) => {
        const how = rows[r * 3 + id - 1];
        if (!how || how.unread) return [];
        const before = times.get(`${r - 1}:${id}`);
        const now = r * gap + (offsets[id - 1] ?? 0) + (how.late ? 7 : 0);
        // The tracker sent no newer data: the same time as the reading before.
        const at = how.repeated && before !== undefined ? before : now;
        times.set(`${r}:${id}`, at);
        const members = lines.flatMap((player, uid): [number, number | null][] => {
          const l = listings[r * 7 + uid];
          if (!l) return [];
          const home = l.at === -1 ? (player.home % alliances) + 1 : l.at;
          const second = l.also && id === (home % alliances) + 1;
          if (home !== id && !second) return [];
          const kills = player.never || l.missing ? null : player.line(at);
          return l.twice
            ? [
                [uid, kills],
                [uid, kills],
              ]
            : [[uid, kills]];
        });
        return [row(id, at, members)];
      });
      return reading(slot(r), present);
    });
    const [from = 0, to = 1] = range;
    return {
      expected,
      readings,
      truth: (uid: number, at: number) => lines[uid]?.line(at) ?? 0,
      range: [slot(from), slot(to)] as [string, string],
    };
  });

const run = ({ readings, expected, range }: World) => between(readings, expected, ...range);

/** The minutes at which the two readings list this player, as the result sees them. */
function listedAt(w: World, result: KillsResult, uid: number) {
  const at = (key: string, read: (a: KillsResult["alliances"][number]) => boolean) =>
    (w.readings.find((r) => r.key === key)?.rows ?? [])
      .filter((r) => result.alliances.some((a) => a.unionId === r.unionId && read(a)))
      .filter((r) => r.members.some((m) => m.uid === uid))
      .map((r) => r.at / MIN);
  return [
    at(result.from, (a) => a.fromAt !== null),
    at(result.to, (a) => a.toAt !== null),
  ] as const;
}

/** A player's true change over the whole period of their listings: what an unknown gain can reach. */
function trueChange(w: World, result: KillsResult, uid: number): number {
  const ats = listedAt(w, result, uid).flat();
  return w.truth(uid, Math.max(...ats)) - w.truth(uid, Math.min(...ats));
}

const inPlace = (place: Place, value: number, others: readonly number[]) => {
  const real = 1 + others.filter((v) => v > value).length;
  return place[0] <= real && real <= place[1];
};

/** Every placed row's true place is in its range. */
function expectTruePlaces(rows: readonly { place: Place | null; real: number }[]) {
  rows.forEach(({ place, real }, i) => {
    const others = rows.filter((_, j) => j !== i).map((r) => r.real);
    if (place) expect(inPlace(place, real, others)).toBe(true);
  });
}

const open = (m: KillsMember) => ["two_lists", "unknown", "fell", "not_newer"].includes(m.status);

/** Everything that must be true of a result, against the true lines. */
function expectTrue(w: World, result: KillsResult) {
  for (const m of result.members) {
    const [from, to] = listedAt(w, result, m.uid);
    const [a = 0, b = 0] = [from[0], to[0]];
    if (m.gain !== null) {
      // A known gain is exact over its own two times, which are in order, so it is never negative.
      expect(b).toBeGreaterThan(a);
      expect(m.gain).toBe(w.truth(m.uid, b) - w.truth(m.uid, a));
      expect(m.gain).toBeGreaterThanOrEqual(0);
    } else if (open(m) && m.most !== null)
      expect(m.most).toBeGreaterThanOrEqual(trueChange(w, result, m.uid));
  }
  const alliances = result.alliances.map((a) => {
    const both = result.members.filter(
      (m) => m.from.includes(a.unionId) && m.to.includes(a.unionId) && m.status !== "never",
    );
    const [f, t] = [(a.fromAt ?? 0) / MIN, (a.toAt ?? 0) / MIN];
    const change = (m: KillsMember) => w.truth(m.uid, t) - w.truth(m.uid, f);
    const known = both.filter((m) => m.status === "counted");
    const real = both.reduce((s, m) => s + change(m), 0);
    if (a.nearby === null) {
      expect(a.gain ?? 0).toBe(known.reduce((s, m) => s + change(m), 0));
      if (a.most !== null) expect(a.most).toBeGreaterThanOrEqual(real);
    } else expect([a.gain, a.most, a.place]).toEqual([null, null, null]);
    return { place: a.place, real };
  });
  expect(result.server.gain ?? 0).toBe(
    result.members.reduce((s, m) => s + (m.status === "counted" ? (m.gain ?? 0) : 0), 0),
  );
  if (!result.comparable) return;
  expectTruePlaces(alliances);
  const placed = (members: readonly KillsMember[]) =>
    members
      .filter((m) => m.gain !== null || open(m))
      .map((m) => ({ place: m.place, real: m.gain ?? trueChange(w, result, m.uid) }));
  expectTruePlaces(placed(result.members));
  for (const a of result.alliances)
    expectTruePlaces(placed(ownMembers(result, a.unionId).filter((m) => m.to.includes(a.unionId))));
}

describe("killsBetween against a true line per player", () => {
  it("gives exact known gains, high enough limits, true sums and true places", () => {
    const seen: Record<string, number> = {};
    let comparable = 0;
    fc.assert(
      fc.property(world, (w) => {
        const result = run(w);
        for (const m of result.members) seen[m.status] = (seen[m.status] ?? 0) + 1;
        comparable += Number(result.comparable);
        expectTrue(w, result);
      }),
      runs(1729),
    );
    // The histories reach every status that true values can have, and both kinds of range.
    for (const status of ["counted", "switched", "not_newer", "two_lists", "unknown", "never"])
      expect(seen[status], status).toBeGreaterThan(0);
    for (const status of ["not_read", "only_earlier", "only_later"])
      expect(seen[status], status).toBeGreaterThan(0);
    expect(comparable).toBeGreaterThan(100);
  });

  it("still does with one wrong value that another stored value contradicts", () => {
    let fell = 0;
    const wrong = fc.tuple(world, fc.nat(), fc.constantFrom(-20, -3, 3, 20, 200));
    fc.assert(
      fc.property(wrong, ([w, pick, by]) => {
        const known = w.readings.flatMap((r) =>
          r.rows.flatMap((x) => x.members.filter((m) => m.kills !== null)),
        );
        const target = known[pick % Math.max(1, known.length)];
        fc.pre(target !== undefined);
        const kills = Math.max(0, (target?.kills ?? 0) + by);
        const readings = w.readings.map((r) => ({
          ...r,
          rows: r.rows.map((x) => ({
            ...x,
            members: x.members.map((m) => (m === target ? { ...m, kills } : m)),
          })),
        }));
        // Contradicted: the wrong value itself conflicts with another stored one.
        const at = readings
          .flatMap((r) => r.rows)
          .find((x) => x.members.some((m) => m.kills === kills && m.uid === target?.uid))?.at;
        const points = historyOf(readings).get(target?.uid ?? -1) ?? [];
        const contradicted = points.some(
          (p) =>
            p.kills !== null &&
            at !== undefined &&
            ((p.at < at && p.kills > kills) ||
              (p.at > at && p.kills < kills) ||
              (p.at === at && p.kills !== kills)),
        );
        fc.pre(kills !== target?.kills && contradicted);
        const result = run({ ...w, readings });
        fell += result.members.filter((m) => m.status === "fell").length;
        expectTrue(w, result);
      }),
      { ...runs(1730), maxSkipsPerRun: 1000 },
    );
    expect(fell).toBeGreaterThan(0);
  });

  it("gives one answer whatever the order of rows, members, readings and history", () => {
    fc.assert(
      fc.property(world, (w) => {
        const backwards = w.readings
          .map((r) => ({
            ...r,
            rows: r.rows.map((x) => ({ ...x, members: x.members.toReversed() })).toReversed(),
          }))
          .toReversed();
        expect(run({ ...w, readings: backwards, expected: w.expected.toReversed() })).toEqual(
          run(w),
        );
      }),
      runs(1731),
    );
  });

  it("survives JSON unchanged: no limit is null, never Infinity", () => {
    fc.assert(
      fc.property(world, (w) => {
        const result = run(w);
        expect(JSON.parse(JSON.stringify(result))).toEqual(result);
      }),
      runs(1732),
    );
  });

  it("compares only ranges whose rows are within 5 minutes, newer, and not overlapping", () => {
    fc.assert(
      fc.property(world, (w) => {
        const result = run(w);
        const rows = [result.from, result.to].map((key) =>
          (w.readings.find((r) => r.key === key)?.rows ?? []).map((r) => r.at / MIN),
        );
        const [from = [], to = []] = rows;
        const full = from.length === w.expected.length && to.length === w.expected.length;
        const together = [from, to].every((ats) => Math.max(...ats) - Math.min(...ats) <= 5);
        // When no To time is at or before any From time, every alliance's data is newer too.
        expect(result.comparable).toBe(full && together && Math.min(...to) > Math.max(...from));
      }),
      runs(1733),
    );
  });

  it("explains every split's total change, and hides one only for a repeated uid", () => {
    let shown = 0;
    fc.assert(
      fc.property(world, (w) => {
        const result = run(w);
        for (const a of result.alliances.filter((x) => x.nearby === null)) {
          const [f, t] = [result.from, result.to].map((key) =>
            w.readings.find((r) => r.key === key)?.rows.find((r) => r.unionId === a.unionId),
          );
          const repeated = [f, t].some(
            (r) => new Set(r?.members.map((m) => m.uid)).size !== r?.members.length,
          );
          expect(a.split === null).toBe(repeated);
          if (!a.split) continue;
          shown++;
          const { gained, joinedKills, leftKills, other } = a.split;
          expect(gained).toBe(a.gain ?? 0);
          expect(gained + joinedKills - leftKills + other).toBe(
            (t?.totalKills ?? 0) - (f?.totalKills ?? 0),
          );
        }
      }),
      runs(1734),
    );
    expect(shown).toBeGreaterThan(0);
  });

  it("lets no one account hide which alliance gained the most", () => {
    const gains = fc.uniqueArray(fc.integer({ min: 5, max: 500 }), { minLength: 5, maxLength: 5 });
    fc.assert(
      fc.property(gains, fc.boolean(), (xs, twice) => {
        const ids = xs.map((_, i) => i + 1);
        const extra = (id: number, end: boolean): [number, number | null][] =>
          id === 1 || (twice && end && id === 2) ? [[99, twice ? 7 : end ? 1 : null]] : [];
        const at = (end: boolean) =>
          ids.map((id) =>
            row(id, (end ? 15 : 0) + id / 10, [
              [id, 100 + (end ? (xs[id - 1] ?? 0) : 0)],
              ...extra(id, end),
            ]),
          );
        const readings = [reading(slot(0), at(false)), reading(slot(1), at(true))];
        const first = between(readings, ids, slot(0), slot(1)).alliances[0];
        expect(first).toMatchObject({ gain: Math.max(...xs), place: [1, 1] });
      }),
      runs(1735),
    );
  });
});

describe("small cases, every one of them", () => {
  it("gives the exact range of places over every possible value of three gains", () => {
    const ranges = [0, 1, 2, 3].flatMap((low) =>
      [null, ...[0, 1, 2, 3].filter((high) => high >= low)].map((high) => ({ low, high })),
    );
    const values = ({ low, high }: { low: number; high: number | null }) =>
      [0, 1, 2, 3, 4, 5].filter((v) => v >= low && v <= (high ?? 5));
    const product = <T>(xs: T[], ys: T[], zs: T[]) =>
      xs.flatMap((x) => ys.flatMap((y) => zs.map((z) => [x, y, z])));
    let checked = 0;
    for (const three of product(ranges, ranges, ranges)) {
      const [a = [], b = [], c = []] = three.map(values);
      const worlds = product(a, b, c);
      const places = placesOf(three.map((r, id) => ({ id, ...r })));
      for (const i of [0, 1, 2]) {
        const seen = worlds.map((w) => 1 + w.filter((v) => v > (w[i] ?? 0)).length);
        const real = [Math.min(...seen), Math.max(...seen)];
        checked++;
        // One plain comparison each, so 8,232 of them stay fast.
        if (places.get(i)?.join() !== real.join())
          expect({ three, i, place: places.get(i) }).toEqual({ three, i, place: real });
      }
    }
    expect(checked).toBe(8232);
  });

  it("keeps true places for every pattern of missing kills with a known value", () => {
    let checked = 0;
    const levels = [0, 1, 2];
    const lines = levels.flatMap((a) =>
      levels.flatMap((b) => levels.flatMap((c) => levels.map((d) => [a, b, c, d]))),
    );
    for (const red of lines.filter((l) => l.every((v, i) => i === 0 || v >= (l[i - 1] ?? 0))))
      for (let mask = 1; mask < 16; mask++)
        for (const gain of levels) {
          const readings = [0, 1, 2, 3].map((r) =>
            reading(slot(r), [
              row(1, r * 15, [[1, mask & (1 << r) ? (red[r] ?? 0) : null]]),
              row(2, r * 15, [[2, r >= 2 ? gain : 0]]),
            ]),
          );
          const result = between(readings, [1, 2], slot(1), slot(2));
          expectTruePlaces(
            result.alliances.map((a) => ({
              place: a.place,
              real: a.unionId === 1 ? (red[2] ?? 0) - (red[1] ?? 0) : gain,
            })),
          );
          checked++;
        }
    expect(checked).toBe(675);
  });
});
