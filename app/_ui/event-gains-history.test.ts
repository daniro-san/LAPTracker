// D173 (issue 929, PR D6), with `D173_FIGURES_ON` forced on and off: the alliance and player histories take
// each event's kills change inside it from lib/kills.ts's gain from its Start to its End, with no kills
// percent, and a player's gain across a change of alliance marked. A joiner's lifetime kills, a leaver, an
// unknown value and a value that fell add nothing. Off, every figure is today's. Invented events on PGlite.
import { prerender } from "react-dom/static";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { textOf } from "@/lib/html.test-helpers";
import type { KillsReading } from "@/lib/kills";
import { allianceHistory } from "@/lib/queries/alliances";
import { eventKills } from "@/lib/queries/kills";
import { storeEvent } from "@/lib/queries/kills.test-helpers";
import { playerHistory } from "@/lib/queries/players";

import { READINGS, row, slot } from "./event-gains.test-helpers";

const holder = { on: true };
vi.mock("@/lib/kills-switch", () => ({
  get D173_FIGURES_ON() {
    return holder.on;
  },
  KILLS_GAINS_PAUSED: false,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ "accept-language": "en" }),
}));

const { PlayerAcrossEvents } = await import("./PlayerAcrossEvents");
const { makeClock } = await import("./format");

vi.setConfig({ testTimeout: 60_000 });

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  holder.on = true;
});

/** D4's readings, with 22's kills at 900 at 12:15, above their End's 760: a value that fell. */
const FELL: KillsReading[] = READINGS.map((r) =>
  r.key === slot(15)
    ? {
        ...r,
        rows: r.rows.map((x) =>
          x.unionId === 2
            ? row(2, 14, [
                [21, 3005],
                [22, 900],
              ])
            : x,
        ),
      }
    : r,
);

const store = (readings: readonly KillsReading[]) =>
  storeEvent(db, { day: 1, expected: [1, 2, 3], readings });

const inEvent = async (uid: number) => (await playerHistory(db, uid))?.rows[0]?.inEvent;

describe("the histories on D173's kills gained", () => {
  it("take an alliance's kills change inside each event from its gain, with no percent", async () => {
    const { eventId } = await store(READINGS);
    const truth = await eventKills(db, eventId, "start", "end");
    const gains = await Promise.all([1, 2, 3].map((u) => allianceHistory(db, u)));
    // 1: 11's +100 only; the joiner's 5M lifetime kills, the leaver, 14's unknown End and the switcher add
    // nothing.
    expect(gains.map((h) => [h[0]?.inEvent?.kills, h[0]?.inEvent?.fromKills])).toEqual([
      [100, null],
      [60, null],
      [30, null],
    ]);
    expect(gains.map((h) => h[0]?.inEvent?.kills)).toEqual(truth?.alliances.map((a) => a.gain));
  });

  it("take a player's own gain, unknown after a value fell, and mark one who changed alliance", async () => {
    const { eventId } = await store(FELL);
    const truth = await eventKills(db, eventId, "start", "end");
    expect(await inEvent(22)).toMatchObject({ kills: null, gained: { switched: false } });
    expect(truth?.members.find((m) => m.uid === 22)?.status).toBe("fell");
    expect(await inEvent(21)).toMatchObject({ kills: 10, gained: { switched: true } });
    expect(await inEvent(11)).toMatchObject({ kills: 100, gained: { switched: false } });
    const history = await playerHistory(db, 21);
    const clock = makeClock("en", "UTC");
    const node = await PlayerAcrossEvents({
      rows: history?.rows ?? [],
      clock,
      showAlliance: true,
      throughHref: () => null,
    });
    const text = textOf(await new Response((await prerender(node)).prelude).text());
    expect(text).toContain("+ 10 10 · changed alliance");
    expect(text).not.toContain("0.33%");
  });

  it("leave a kills change unknown across two windows", async () => {
    const two: KillsReading[] = [
      READINGS[0] as KillsReading,
      { key: "w1-end", window: 1, rows: [row(1, 44, [[11, 1010]]), row(2, 44, [[22, 701]])] },
      { key: "w2-start", window: 2, rows: [row(1, 600, [[11, 9000]]), row(2, 600, [[22, 900]])] },
      { key: "end", window: 2, rows: [row(1, 660, [[11, 9050]]), row(2, 660, [[22, 905]])] },
    ];
    await storeEvent(db, { day: 1, expected: [1, 2], readings: two });
    expect((await allianceHistory(db, 1))[0]?.inEvent?.kills ?? null).toBeNull();
    expect((await inEvent(11))?.kills ?? null).toBeNull();
  });

  it("keep today's figures while the switch is off", async () => {
    holder.on = false;
    await store(FELL);
    // Today: the stored totals' change with its base, and a player's End minus Start.
    const [h] = await allianceHistory(db, 1);
    expect([h?.inEvent?.kills, h?.inEvent?.fromKills]).toEqual([5_000_610, 3500]);
    expect(await inEvent(22)).toEqual(expect.objectContaining({ kills: 60 }));
    expect(await inEvent(21)).not.toHaveProperty("gained");
  });
});
