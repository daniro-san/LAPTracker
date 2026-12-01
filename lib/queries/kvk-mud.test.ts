// Fighting in the mud on the public event page (issue 1005, D163 amendment 2026-11-29c), on a real Postgres
// (PGlite) with invented samples: shown only after the End, sample places only, D173's known kills for
// fighting outside, an alliance not read at the next sample as not known, no places as no place data, and
// nothing but tags, times and counts in the answer.
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { reading, row } from "../kills.test-helpers";
import { inTheMud, inTheMudSql } from "../kvk-mud";
import { encode } from "../public-cache";
import { findBlockedKeys } from "./blocked-keys";
import { storeEvent } from "./kills.test-helpers";
import { publicKvkMud } from "./kvk-mud";

const switched = vi.hoisted(() => ({ on: true }));
vi.mock("../kills-switch", () => ({
  get D173_FIGURES_ON() {
    return switched.on;
  },
  KILLS_GAINS_PAUSED: false,
}));

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  switched.on = true;
  await truncateAll(db);
});

const [RED, BLUE] = [1, 2];
/** The event's war time; samples every 15 minutes from it. */
const WAR = Date.UTC(2026, 0, 2, 12);
const key = (i: number) => `${new Date(WAR + i * 15 * 60_000).toISOString().slice(0, 16)}Z`;
const IN = [500, 500] as const;
const OUT = [100, 100] as const;

/** RED: 70011 in the mud; 70012 outside and gains; 70013 outside, no gain; 70014 outside, a fall; 70015
 * outside, kills unknown. BLUE: 70021 in the mud, and BLUE is not read at the next sample. */
async function store(endStatus: "complete" | "running" = "complete", places = true) {
  const red = (k: [number, number, number, number, number | null]) =>
    Object.fromEntries([70011, 70012, 70013, 70014, 70015].map((u, i) => [u, k[i] ?? null]));
  const { eventId, ids } = await storeEvent(db, {
    day: 1,
    expected: [RED, BLUE],
    values: { eventAtUtc: new Date(WAR), beforeAt: new Date(WAR - 3_600_000) },
    readings: [
      reading("start", [row(RED, 0, red([0, 0, 0, 0, 0])), row(BLUE, 0, { 70021: 0 })]),
      reading(key(0), [row(RED, 10, red([10, 5, 7, 9, null])), row(BLUE, 10, { 70021: 1 })]),
      reading(key(1), [row(RED, 25, red([15, 9, 7, 3, 4]))]),
      reading("end", [row(RED, 300, red([20, 9, 7, 3, 4])), row(BLUE, 300, { 70021: 9 })]),
    ],
    status: { end: endStatus },
  });
  const place = async (k: string, unionId: number, at: (readonly [number, number])[]) => {
    const xs = `{${at.map((p) => p[0]).join(",")}}`;
    const ys = `{${at.map((p) => p[1]).join(",")}}`;
    await db.execute(sql`update alliance_snapshots set member_x = ${xs}::int[], member_y = ${ys}::int[]
      where snapshot_id = ${ids.get(k)} and union_id = ${unionId}`);
  };
  if (places) {
    await place(key(0), RED, [IN, OUT, OUT, OUT, OUT]);
    await place(key(0), BLUE, [IN]);
    await place(key(1), RED, [IN, OUT, OUT, OUT, OUT]);
  } else {
    // Samples from before places were stored: no place at all.
    await db.execute(sql`update alliance_snapshots set member_x = null, member_y = null`);
  }
  return eventId;
}

describe("publicKvkMud", () => {
  it("counts in the mud and fighting outside per alliance and fight reading, from samples only", async () => {
    const mud = await publicKvkMud(db, await store());
    expect(mud).toEqual({
      kind: "counts",
      readings: [
        {
          at: new Date(WAR),
          alliances: [
            // Only 70012 has a known gain above 0 with a place outside: no gain, a fall or an unknown is
            // not fighting.
            { unionId: RED, tag: "T1", inMud: 1, outside: 1 },
            // Not read at the next sample: its step is not known, never 0.
            { unionId: BLUE, tag: "T2", inMud: 1, outside: null },
          ],
        },
        // The last sample has no next one: its step is not known.
        {
          at: new Date(WAR + 15 * 60_000),
          alliances: [{ unionId: RED, tag: "T1", inMud: 1, outside: null }],
        },
      ],
      fights: [
        [RED, 2],
        [BLUE, 1],
      ],
    });
  });

  it("says fighting outside is not known while D173's switch is off, and still counts the mud", async () => {
    switched.on = false;
    const mud = await publicKvkMud(db, await store());
    const all = mud?.kind === "counts" ? mud.readings.flatMap((r) => r.alliances) : [];
    expect(all.map((a) => [a.inMud, a.outside])).toEqual([
      [1, null],
      [1, null],
      [1, null],
    ]);
  });

  it("shows nothing until the End has finished", async () => {
    expect(await publicKvkMud(db, await store("running"))).toBeNull();
  });

  it("says there is no place data when the samples stored no place", async () => {
    expect(await publicKvkMud(db, await store("complete", false))).toEqual({ kind: "noPlaces" });
  });

  it("answers with tags, times and counts only: no uid, name or place", async () => {
    const text = encode(await publicKvkMud(db, await store()));
    expect(findBlockedKeys(JSON.parse(text))).toEqual([]);
    expect(text).not.toMatch(/700\d\d|Member|"uid"|"x"|"y"|:(500|100)[,}\]]/);
  });
});

describe("inTheMudSql", () => {
  it("decides every square around the zone as inTheMud does", async () => {
    const points = [];
    for (let x = 440; x <= 560; x += 3) for (let y = 440; y <= 560; y += 3) points.push([x, y]);
    const { rows } = await db.execute<{ x: number; y: number; mud: boolean }>(sql`
      select p.x, p.y, ${inTheMudSql(sql`p.x`, sql`p.y`)} as mud
      from unnest(${`{${points.map((p) => p[0]).join(",")}}`}::int[],
        ${`{${points.map((p) => p[1]).join(",")}}`}::int[]) as p(x, y)`);
    expect(rows).toHaveLength(points.length);
    for (const r of rows) expect(r.mud).toBe(inTheMud({ x: r.x, y: r.y }));
    expect(rows.some((r) => r.mud) && rows.some((r) => !r.mud)).toBe(true);
  });
});
