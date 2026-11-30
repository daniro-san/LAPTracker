// One alliance's readings of one event (D69, D163): only uid, x and y leave a stored answer, a null stays
// null (D15), the rows between windows (D160) are no reading, and each alliance has its own time. Against a
// real Postgres (PGlite). Invented names and places only.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import * as readings from "./event-readings";

const OURS = 900_001;
const THEIRS = 900_002;
const at = (time: string) => new Date(`2026-11-21T${time}:00.000Z`);

let db: Db;
let eventId = 0;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  const [event] = await db
    .insert(events)
    .values({
      name: "Saturday Event",
      eventAtUtc: at("12:00"),
      allianceIds: [OURS, THEIRS],
      beforeAt: at("10:00"),
      afterAt: at("14:00"),
    })
    .returning({ id: events.id });
  eventId = event?.id ?? 0;
});

async function run(o: Partial<typeof snapshots.$inferInsert>) {
  const [row] = await db
    .insert(snapshots)
    .values({
      eventId,
      phase: "before",
      startedAt: at("10:00"),
      finishedAt: at("10:01"),
      status: "complete",
      ...o,
    })
    .returning({ id: snapshots.id });
  return row?.id ?? 0;
}

async function alliance(snapshotId: number, o: Partial<typeof allianceSnapshots.$inferInsert>) {
  const [row] = await db
    .insert(allianceSnapshots)
    .values({ snapshotId, unionId: OURS, source: "v1", isFresh: true, ...o })
    .returning({ id: allianceSnapshots.id });
  return row?.id ?? 0;
}

const membersOf = (allianceSnapshotId: number) =>
  db
    .insert(memberSnapshots)
    .values([1, 2].map((uid) => ({ allianceSnapshotId, uid, name: `Invented ${uid}` })));

const SAMPLE = {
  memberUids: [1, 2],
  memberNames: ["Invented 1", "Invented 2"],
  memberX: [501, 502],
  memberY: [701, 702],
};

describe("an event's readings", () => {
  it("keep a null kills or might of a sample null, never 0", async () => {
    const id = await run({ phase: "sample", slotAt: at("10:15") });
    await alliance(id, {
      ...SAMPLE,
      memberKills: [7, null] as number[],
      memberPower: [null, 9] as number[],
    });
    const [sample] = await readings.eventReadings(db, OURS, eventId);
    expect(sample?.members?.map((m) => [m.kills, m.power])).toEqual([
      [7, null],
      [null, 9],
    ]);
  });

  it("take only uid, x and y from a stored answer", async () => {
    const id = await run({});
    const secret = {
      online: 1,
      last_online_at: 5,
      joined_at: 5,
      avatar_url: "https://x.test/a.png",
    };
    await alliance(id, {
      rawJson: {
        token: "whole",
        members: [{ uid: 1, x: 4, y: 6, nick_name: "Invented", ...secret }],
      },
    });
    const [row] = await db.select({ members: readings.placesOf }).from(allianceSnapshots);
    expect(row?.members).toEqual([{ uid: 1, x: 4, y: 6 }]);
  });

  it("leave out the Before and After between windows (D160)", async () => {
    const start = await run({});
    const middle = [
      await run({ phase: "after", betweenWindows: true, startedAt: at("11:00") }),
      await run({ windowN: 2, betweenWindows: true, startedAt: at("11:30") }),
    ];
    const end = await run({ phase: "after", windowN: 2, startedAt: at("14:00") });
    for (const id of [start, ...middle, end])
      await membersOf(
        await alliance(id, { sourceUpdatedAt: middle.includes(id) ? at("11:15") : at("10:00") }),
      );
    for (const list of [
      await readings.eventReadings(db, OURS, eventId),
      await readings.readingTimes(db, OURS, eventId),
      await readings.memberReadings(db, OURS, eventId, 1),
    ])
      expect(list.map((r) => [r.kind, r.readAt])).toEqual([
        ["start", at("10:00")],
        ["end", at("10:00")],
      ]);
  });

  it("are the same for one member as for everyone, with the same times, for every kind of row", async () => {
    const members = [1, 2].map((uid) => ({ uid, x: 400 + uid, y: uid === 2 ? null : 600 }));
    for (const o of [{}, { phase: "after" as const }]) {
      const id = await alliance(await run(o), {
        rawJson: { members },
        sourceUpdatedAt: at("10:00"),
      });
      await db.insert(memberSnapshots).values(
        [1, 2].map((uid) => ({
          allianceSnapshotId: id,
          uid,
          name: `Invented ${uid}`,
          kills: uid === 1 ? 5_000_000_000 : null,
          power: 9,
        })),
      );
    }
    const samples: Partial<typeof allianceSnapshots.$inferInsert>[] = [
      { ...SAMPLE, memberKills: [7, null] as number[], memberPower: [null, 9] as number[] },
      { ...SAMPLE, memberX: null, memberY: null, memberKills: [8, 9], memberPower: [1, 2] },
      { ...SAMPLE, memberUids: [2, 3], memberKills: [8, 9], memberPower: [1, 2] },
      { ...SAMPLE, isFresh: false },
      { ...SAMPLE, error: "upstream 500" },
      { ...SAMPLE, unionId: THEIRS },
      // A stored full answer (D170) on a sample does not replace its own arrays.
      { ...SAMPLE, memberKills: [1, 1], memberPower: [1, 1], rawJson: { members } },
    ];
    for (const [n, row] of samples.entries())
      await alliance(await run({ phase: "sample", slotAt: at(`11:${10 + n}`) }), row);
    const all = await readings.eventReadings(db, OURS, eventId);
    expect(all).toHaveLength(9);
    for (const uid of [1, 2, 3, 99])
      expect(await readings.memberReadings(db, OURS, eventId, uid)).toEqual(
        all.map((r) => ({
          ...r,
          members:
            r.members && r.members.filter((m) => m.uid === uid).map((m) => ({ ...m, name: "" })),
        })),
      );
    expect(await readings.readingTimes(db, OURS, eventId)).toEqual(
      all.map(({ members: _, ...time }) => time),
    );
  });

  it("never give a usable reading without its members when its rows change between two steps", async () => {
    const snapshot = await run({});
    const start = await alliance(snapshot, { rawJson: { members: [{ uid: 1, x: 4, y: 6 }] } });
    await membersOf(start);
    let selects = 0;
    const changing = new Proxy(db, {
      get(target, key) {
        // A re-run clears the rows as soon as the first statement has been answered.
        if (key === "select" && ++selects === 2) {
          void target.delete(memberSnapshots).execute();
          void target.delete(allianceSnapshots).execute();
        }
        const value = Reflect.get(target, key) as unknown;
        return typeof value === "function" ? (value.bind(target) as unknown) : value;
      },
    });
    const [got] = await readings.eventReadings(changing, OURS, eventId);
    expect([got?.usable, got?.members?.length]).toEqual([true, 2]);
    expect(selects).toBe(1);
  });

  it("are not usable when their members are missing or do not match, in all three reads", async () => {
    await alliance(await run({}), { rawJson: { members: [{ uid: 1, x: 4, y: 6 }] } });
    const broken: Partial<typeof allianceSnapshots.$inferInsert>[] = [
      { ...SAMPLE, memberUids: null },
      { ...SAMPLE, memberUids: [] },
      { ...SAMPLE, memberNames: null },
      { ...SAMPLE, memberNames: ["Invented 1"] },
      { ...SAMPLE, memberX: [501] },
      { ...SAMPLE, memberY: [701] },
      { ...SAMPLE, memberKills: [1] },
      { ...SAMPLE, memberPower: [1] },
    ];
    for (const [n, row] of broken.entries())
      await alliance(await run({ phase: "sample", slotAt: at(`11:${10 + n}`) }), {
        ...row,
        sourceUpdatedAt: at("11:00"),
      });
    const all = await readings.eventReadings(db, OURS, eventId);
    expect(all.map((r) => [r.usable, r.members, r.readAt])).toEqual(
      Array.from({ length: 9 }, () => [false, null, null]),
    );
    expect(await readings.memberReadings(db, OURS, eventId, 1)).toEqual(all);
    expect(await readings.readingTimes(db, OURS, eventId)).toEqual(
      all.map(({ members: _, ...time }) => time),
    );
  });
});

describe("an event's End", () => {
  it("has not run when only an After between windows has (D160)", async () => {
    await run({});
    await run({ phase: "after", betweenWindows: true, startedAt: at("11:00") });
    const ended = async () => (await readings.allianceEvents(db, OURS)).map((e) => e.endRan);
    expect(await ended()).toEqual([false]);
    await run({ phase: "after", windowN: 2, startedAt: at("14:00") });
    expect(await ended()).toEqual([true]);
  });
});
