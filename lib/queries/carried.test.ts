import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { allianceSnapshots, events, eventWindows, memberSnapshots, snapshots } from "../schema";
import { findBlockedKeys } from "./blocked-keys";
import { whoCarried } from "./carried";
import { getEventPage } from "./event-page";
import { getEventDetail } from "./events";

// This file covers the rule kept behind D173's switch while it is off (lib/kills-switch.ts). Its fixtures carry
// no event list or newer tracker times, so with the switch on their kills gains are unknown, as D173 intends;
// the figures with it on are tested in app/_ui/event-gains*.test.ts and lib/queries/kvk.test.ts.
vi.mock("@/lib/kills-switch", () => ({ D173_FIGURES_ON: false, KILLS_GAINS_PAUSED: false }));

interface Side {
  unionId: number;
  might: number;
  kills: number;
  fresh?: boolean;
  /** A member who is only in this roster, with these lifetime kills (on top of `kills`). */
  joiner?: number;
}

let db: Db;
let day = 0;

/** One event with a Start and an End; each alliance has one member who holds its `kills`, and a joiner
 * when given. Returns the event's id. */
async function seedEvent(before: Side[], after: Side[]): Promise<number> {
  const at = new Date(Date.UTC(2026, 9, 1 + day++, 14));
  const [event] = await db
    .insert(events)
    .values({ name: `Event ${day}`, eventAtUtc: at, allianceIds: [1], beforeAt: at, afterAt: at })
    .returning({ id: events.id });
  const eventId = (event as { id: number }).id;
  for (const [phase, rows] of [
    ["before", before],
    ["after", after],
  ] as const) {
    const [snap] = await db
      .insert(snapshots)
      .values({ eventId, phase, startedAt: at, status: "complete" })
      .returning({ id: snapshots.id });
    const ids = await db
      .insert(allianceSnapshots)
      .values(
        rows.map((r) => ({
          snapshotId: (snap as { id: number }).id,
          unionId: r.unionId,
          tag: `T${r.unionId}`,
          source: "v1" as const,
          isFresh: r.fresh ?? true,
          totalPower: r.might,
          totalKills: r.kills + (r.joiner ?? 0),
          rawJson: { members: [{ uid: 1, x: 1, y: 2, online: true }] },
        })),
      )
      .returning({ id: allianceSnapshots.id });
    await db.insert(memberSnapshots).values(
      rows.flatMap((r, i) => {
        const allianceSnapshotId = (ids[i] as { id: number }).id;
        const own = { allianceSnapshotId, uid: r.unionId * 100, name: "m", kills: r.kills };
        const joined = { allianceSnapshotId, uid: r.unionId * 100 + 1, name: "j", kills: r.joiner };
        return r.joiner === undefined ? [own] : [own, joined];
      }),
    );
  }
  return eventId;
}

/** Two alliances: 1 holds a quarter of the might and gains three quarters of the kills (ratio 3). */
const start = (extra: Side[] = []): Side[] => [
  { unionId: 1, might: 100, kills: 0 },
  { unionId: 2, might: 300, kills: 0 },
  ...extra,
];
const end = (extra: Side[] = []): Side[] => [
  { unionId: 1, might: 100, kills: 300 },
  { unionId: 2, might: 300, kills: 100 },
  ...extra,
];

async function carriedOf(eventId: number) {
  const detail = await getEventDetail(db, eventId);
  return whoCarried(db, detail as NonNullable<typeof detail>, null);
}

beforeEach(async () => {
  await truncateAll(db);
});

beforeAll(async () => {
  db = await openTestDb();
});

describe("whoCarried (#280)", () => {
  it("sets each alliance's share of the kills gained against its share of the might at Start", async () => {
    const carried = await carriedOf(await seedEvent(start(), end()));
    expect(carried?.rows[0]).toMatchObject({ unionId: 1, mightShare: 0.25, killShare: 0.75 });
    expect(carried?.rows.map((r) => r.unionId)).toEqual([1, 2]);
    expect(carried?.totals).toEqual({ alliances: 2, killsGained: 400, might: 400 });
    expect(findBlockedKeys(carried)).toEqual([]);
  });

  it("gives an alliance with a stale Start or End no figure and leaves it out of the totals", async () => {
    const carried = await carriedOf(
      await seedEvent(
        start([{ unionId: 3, might: 900, kills: 0 }]),
        end([{ unionId: 3, might: 900, kills: 5000, fresh: false }]),
      ),
    );
    expect(carried?.rows.map((r) => r.unionId)).toEqual([1, 2]);
    expect(carried?.totals.might).toBe(400);
  });

  it("leaves a joiner's lifetime kills out of the kills gained and the shares", async () => {
    const carried = await carriedOf(
      await seedEvent(start(), [
        { unionId: 1, might: 100, kills: 300 },
        { unionId: 2, might: 300, kills: 100, joiner: 5_000 },
      ]),
    );
    expect(carried?.rows[0]).toMatchObject({ unionId: 1, killShare: 0.75 });
    expect(carried?.totals.killsGained).toBe(400);
  });

  it("is null until the event has an End", async () => {
    const detail = await getEventDetail(db, await seedEvent(start(), end()));
    const startOnly = {
      ...detail,
      snapshots: detail?.snapshots.filter((s) => s.phase === "before"),
    };
    expect(await whoCarried(db, startOnly as NonNullable<typeof detail>, null)).toBeNull();
  });

  it("shows the ratio with its range from the third event, and only the two shares before", async () => {
    // Alliance 1 has ratio 3 in the first two events, 1 in the third and 3 in the fourth.
    await seedEvent(start(), end());
    const second = await carriedOf(await seedEvent(start(), end()));
    expect(second?.rows.find((r) => r.unionId === 1)).toMatchObject({ spread: null });
    await seedEvent(start(), [
      { unionId: 1, might: 100, kills: 100 },
      { unionId: 2, might: 300, kills: 300 },
    ]);
    const third = await carriedOf(await seedEvent(start(), end()));
    expect(third?.rows.find((r) => r.unionId === 1)).toMatchObject({
      spread: { n: 4, low: 1, high: 3 },
    });
  });
});

describe("the ratio's range and events with several windows (D83)", () => {
  const spreadOf = async (id: number) =>
    (await carriedOf(id))?.rows.map((r) => [r.unionId, r.spread]);
  const even = (): Side[] => [
    { unionId: 1, might: 100, kills: 100 },
    { unionId: 2, might: 300, kills: 300 },
  ];
  /** Gives the event `n` windows, as the tick stores them. */
  const windows = (eventId: number, n: number) => {
    const at = { beforeAt: new Date(0), afterAt: new Date(1) };
    return db
      .insert(eventWindows)
      .values(Array.from({ length: n }, (_, i) => ({ eventId, n: i + 1, ...at })));
  };

  it("leaves them out of a later event's range, where they take no place, and changes no earlier one", async () => {
    // The oldest event alone has ratio 1. The later event reads the 12 before it, whatever is between.
    const ids = [await seedEvent(start(), even())];
    for (let i = 0; i < 11; i++) ids.push(await seedEvent(start(), end()));
    for (const id of ids) await windows(id, 1);
    const earlier = await Promise.all(ids.map(spreadOf));
    const several = await seedEvent(start(), [
      { unionId: 1, might: 100, kills: 900 },
      { unionId: 2, might: 300, kills: 1 },
    ]);
    await windows(several, 2);
    const later = await spreadOf(await seedEvent(start(), end()));
    expect(later?.[0]).toEqual([1, { n: 13, low: 1, high: 3 }]);
    expect(await carriedOf(several)).toBeNull();
    expect(await Promise.all(ids.map(spreadOf))).toEqual(earlier);
  });
});

describe("getEventPage's war sections (D91)", () => {
  it("reads neither kill share vs might share nor the war turnout while their flags are off", async () => {
    const id = await seedEvent(start(), end());
    const on = await getEventPage(db, id, 45);
    expect(on.page?.carried).not.toBeNull();
    const off = await getEventPage(db, id, 45, undefined, { turnout: false, carried: false });
    expect([off.page?.turnout, off.page?.carried]).toEqual([null, null]);
  });
});
