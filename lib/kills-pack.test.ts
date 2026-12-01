// The shared cache's compact copy of a kills result (D143, D173): nothing is lost, and it stays small.
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import type { KillsResult } from "./kills";
import { packKills, unpackKills } from "./kills-pack";
import { world } from "./kills-worlds.test-helpers";
import { between, reading, row, slot } from "./kills.test-helpers";
import { encode } from "./public-cache";

/** What Next stores for one entry: the cache's JSON text, as text inside Next's own JSON. */
const storedBytes = (value: unknown) => Buffer.byteLength(JSON.stringify(encode(value)));

/** Two readings of `alliances` × `members`, with real-size uids, kills, might and 12-letter names, some in
 * other scripts, nulls and switchers. */
function bigResult(alliances: number, members: number): KillsResult {
  const ids = Array.from({ length: alliances }, (_, i) => 67_110_000 + i);
  const names = ["Commander Ana", "ПобедаНадВсеми", "冬の嵐の騎士団長", "Ünïcödé Fïghtér"];
  const rows = (end: boolean) =>
    ids.map((id, a) => {
      const own = Array.from({ length: members }, (_, i) => a * members + i);
      // One in 50 is in the next alliance at the end.
      const listed = own.map((n) =>
        end && n % 50 === 7 ? (n + members) % (ids.length * members) : n,
      );
      const unique = [...new Set(listed)];
      const base = row(id, (end ? 15 : 0) + a / 100, {}, `T${a}`);
      return {
        ...base,
        members: unique.map((n) => ({
          uid: 460_000_000_000 + n,
          name: `${names[n % 4]} ${n}`,
          kills: n % 40 === 3 ? null : 80_000_000 + n * 1013 + (end ? n * 377 : 0),
          // Might, some unknown (issue 920): the copy keeps each member's change.
          might: n % 30 === 5 ? null : 2_000_000_000 + n * 7919 - (end ? n * 4111 : 0),
        })),
      };
    });
  return between(
    [reading(slot(0), rows(false)), reading(slot(1), rows(true))],
    ids,
    slot(0),
    slot(1),
  );
}

describe("packKills", () => {
  it("gives back exactly the same result, through JSON", () => {
    fc.assert(
      fc.property(world, ({ readings, expected, range }) => {
        const result = between(readings, expected, ...range);
        expect(unpackKills(JSON.parse(JSON.stringify(packKills(result))))).toEqual(result);
      }),
      { seed: 1737, numRuns: 1000 },
    );
  });

  it("keeps every member, alliance and order of a big result", () => {
    const result = bigResult(20, 100);
    expect(result.members.length).toBe(2000);
    expect(unpackKills(packKills(result))).toEqual(result);
  });

  it("keeps 2,000 members under 250 KB as stored, and three times as many far under Next's 2 MB", () => {
    expect(storedBytes(packKills(bigResult(20, 100)))).toBeLessThan(250_000);
    expect(storedBytes(packKills(bigResult(40, 150)))).toBeLessThan(1_000_000);
  });
});
