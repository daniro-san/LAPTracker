// Test-only: generated event windows (fast-check). Each player has one true kills line over time, and every
// alliance row copies it at that row's own time, so a true change is read off that line.
import fc from "fast-check";

import type { KillsReading } from "./kills";
import { reading, row, slot } from "./kills.test-helpers";

const READINGS = 4;
const END = 110; // Minutes a true line covers: past the last row of the widest spacing.

export interface World {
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

export const world: fc.Arbitrary<World> = fc
  .record({
    alliances: fc.integer({ min: 1, max: 3 }),
    gap: fc.constantFrom(2, 4, 15, 28),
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
