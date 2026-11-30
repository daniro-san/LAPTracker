// The busiest 30 minutes' share of the kills in a one-window event (issues 963 and 999), on PGlite with the
// real readers: the bars count only the people in the total (each alliance's members at its latest fresh
// reading), and the share is shown unless someone's kills went unknown or down, else "—", with the bars, the
// busiest time and its kills kept. The live page, the final page, the fight clock (and compare's pulse, which reads
// the same `eventPulses`) and their sentences must agree. All data is invented.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { eventPulses } from "@/lib/queries/fight-clock";
import { eventProgress, eventProgressOf, progressPlan, progressRows } from "@/lib/queries/live";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "@/lib/schema";

import { makeClock } from "./format";
import { busiestText, clockHeadline } from "./PulseStrip";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const at = (hhmm: string) => new Date(`2026-11-21T${hhmm}:00Z`);
/** The Start, then six samples: six 15-minute intervals. */
const TIMES = ["12:00", "12:15", "12:30", "12:45", "13:00", "13:15", "13:30"];
/** Per reading, each alliance's members as `[uid, kills]`; a member who is not listed is not in it. */
type Roster = Record<number, (readonly [number, number | null])[]>;

/** Member `uid` with `from` kills at the Start, gaining `gains[i]` in interval `i`. */
const member = (uid: number, from: number, gains: number[]) =>
  [0, ...gains].map((_, i) => [uid, from + gains.slice(0, i).reduce((t, g) => t + g, 0)] as const);

/** A one-window event 12:00–13:45 with the rosters of each reading (`skip`: readings never taken; `stale`:
 * `reading:alliance` rows read stale). */
async function seed(rosterAt: (i: number) => Roster, skip: number[] = [], stale: string[] = []) {
  const [ev] = await db
    .insert(events)
    .values({
      name: "Saturday Event 2026-11-21",
      eventAtUtc: at("12:01"),
      allianceIds: [1, 2],
      beforeAt: at("12:00"),
      afterAt: at("13:45"),
    })
    .returning({ id: events.id });
  const eventId = (ev as { id: number }).id;
  for (const [i, time] of TIMES.entries()) {
    if (skip.includes(i)) continue;
    const phase = i === 0 ? "before" : "sample";
    const [snap] = await db
      .insert(snapshots)
      .values({
        eventId,
        phase,
        slotAt: phase === "sample" ? at(time) : null,
        startedAt: at(time),
        finishedAt: at(time),
        status: "complete",
      })
      .returning({ id: snapshots.id });
    for (const [union, members] of Object.entries(rosterAt(i))) {
      const kills = members.map(([, k]) => k);
      const [row] = await db
        .insert(allianceSnapshots)
        .values({
          snapshotId: (snap as { id: number }).id,
          unionId: Number(union),
          totalPower: 1000,
          totalKills: kills.reduce<number>((t, k) => t + (k ?? 0), 0),
          source: "v1",
          isFresh: !stale.includes(`${i}:${union}`),
          ...(phase === "sample" && {
            memberUids: members.map(([uid]) => uid),
            memberNames: members.map(([uid]) => String(uid)),
            memberKills: kills as number[],
            memberPower: members.map(() => 10),
          }),
        })
        .returning({ id: allianceSnapshots.id });
      if (phase === "before" && members.length > 0)
        await db.insert(memberSnapshots).values(
          members.map(([uid, k]) => ({
            allianceSnapshotId: (row as { id: number }).id,
            uid,
            name: String(uid),
            kills: k,
          })),
        );
    }
  }
  return eventId;
}

/** A member's row at reading `i`. */
const row = (m: readonly (readonly [number, number | null])[], i: number) =>
  m[i] as readonly [number, number | null];

/** Rosters from each member's readings (`member`); `gone[uid]`: the readings they are not in. */
function rosters(
  of: Record<number, (readonly [number, number | null])[][]>,
  gone: Record<number, number[]> = {},
) {
  return (i: number): Roster =>
    Object.fromEntries(
      Object.entries(of).map(([union, members]) => [
        union,
        members.flatMap((m) => {
          const r = row(m, i);
          return gone[r[0]]?.includes(i) ? [] : [r];
        }),
      ]),
    );
}

const zone = makeClock("en", "UTC");

/** The event's busiest time and share as each view gives it: live, then after the End, and the fight clock. */
async function views(eventId: number) {
  const live = await eventProgress(db, eventId, { now: at("13:31"), everyMin: 15, windowMin: 45 });
  await db.insert(snapshots).values({
    eventId,
    phase: "after",
    startedAt: at("13:45"),
    finishedAt: at("13:45"),
    status: "complete",
  });
  const final = await eventProgress(db, eventId, { now: at("14:00"), everyMin: 15, windowMin: 45 });
  const [pulse] = await eventPulses(db, [{ id: eventId, done: true }], {
    everyMin: 15,
    serverTz: "UTC",
    rowsOf: (id) => progressRows(db, id),
  });
  const clock = pulse?.clock;
  if (!live?.live || final?.live !== false || !clock) throw new Error("no views");
  const { from, to, kills, share } = live.busiest ?? {};
  expect(final.busiest).toEqual(live.busiest);
  expect(clock.busiest).toMatchObject({ from, to, kills, share });
  // A slot's share is there exactly when the busiest time's is.
  expect(
    clock.slots
      .filter((s) => s.kills !== null)
      .every((s) => (s.share === null) === (share === null)),
  ).toBe(true);
  return {
    bars: live.pulse.map((s) => s.kills),
    busiest: { from, kills, share },
    total: live.killsTotal,
    text: busiestText(clock, 15, zone, en, "en"),
    headline: clockHeadline(clock, 15, zone, en, "en"),
  };
}

describe("the busiest time's share of the kills in one window (issues 963, 999)", () => {
  it("is shown when nobody moves, over the kills since Start with a reading missed (issue 902), and the same on every view", async () => {
    const id = await seed(
      rosters({
        1: [member(11, 100, [10, 10, 20, 20, 10, 10]), member(12, 200, [5, 5, 10, 10, 40, 40])],
        2: [member(21, 500, [0, 0, 0, 0, 0, 0])],
        // An alliance with nobody in it adds nothing to either part.
        3: [],
      }),
      [3],
    );
    const v = await views(id);
    expect(v.bars).toEqual([15, 15, null, null, 50, 50]);
    expect(v.total).toBe(190);
    expect(v.busiest).toEqual({ from: at("13:00"), kills: 100, share: 100 / 190 });
    expect(v.text).toContain("53%");
    expect(v.headline).toContain("53%");
  });

  it("is shown when someone left with kills, as in issue 963 (3,220 in the bars against 510, 100 % before): their kills leave the bars too", async () => {
    const id = await seed(
      rosters(
        {
          1: [
            member(11, 1000, [1525, 1525, 0, 0, 0, 0]),
            member(12, 200, [85, 85, 85, 85, 85, 85]),
          ],
        },
        { 11: [3, 4, 5, 6] },
      ),
    );
    const v = await views(id);
    expect(v.bars).toEqual([85, 85, 85, 85, 85, 85]);
    expect(v.total).toBe(510);
    expect(v.busiest).toEqual({ from: at("12:00"), kills: 170, share: 170 / 510 });
    expect(v.text).toContain("33%");
    expect(v.headline).toContain("170 kills, 33% of");
  });

  it("is shown when someone left with kills outside the busiest time (below 100 %)", async () => {
    const id = await seed(
      rosters(
        { 1: [member(11, 100, [0, 0, 0, 0, 300, 0]), member(12, 200, [500, 500, 10, 10, 10, 10])] },
        { 11: [6] },
      ),
    );
    const v = await views(id);
    expect(v.bars).toEqual([500, 500, 10, 10, 10, 10]);
    expect(v.total).toBe(1040);
    expect(v.busiest).toEqual({ from: at("12:00"), kills: 1000, share: 1000 / 1040 });
  });

  it("is shown when someone switched alliance after gaining kills in the first: those leave the bars", async () => {
    const eleven = member(11, 100, [200, 0, 50, 50, 50, 0]);
    const id = await seed((i) => ({
      1: [
        row(member(12, 200, [100, 100, 100, 100, 100, 100]), i),
        ...(i < 3 ? [row(eleven, i)] : []),
      ],
      2: i >= 3 ? [row(eleven, i)] : [],
    }));
    const v = await views(id);
    expect(v.bars).toEqual([100, 100, 100, 150, 150, 100]);
    // Alliance 1: 12's 600. Alliance 2: 11's 100 since joining it.
    expect(v.total).toBe(700);
    expect(v.busiest).toEqual({ from: at("12:45"), kills: 300, share: 300 / 700 });
  });

  it("is — when an alliance in the bars is not in the total: it was stale at the Start", async () => {
    const id = await seed(
      rosters({
        1: [member(11, 100, [10, 10, 10, 10, 10, 10])],
        2: [member(21, 500, [0, 0, 90, 90, 0, 0])],
      }),
      [],
      ["0:2"],
    );
    const v = await views(id);
    expect(v.bars).toEqual([10, 10, 100, 100, 10, 10]);
    expect(v.total).toBe(60);
    expect(v.busiest).toEqual({ from: at("12:30"), kills: 200, share: null });
  });

  it("is shown when someone joins: their lifetime kills are in neither part", async () => {
    const id = await seed(
      rosters(
        {
          1: [
            member(11, 100, [10, 10, 10, 10, 10, 10]),
            member(12, 200, [20, 20, 20, 20, 20, 20]),
            member(13, 9000, [0, 0, 0, 30, 30, 30]),
          ],
        },
        { 13: [0, 1, 2] },
      ),
    );
    const v = await views(id);
    expect(v.bars).toEqual([30, 30, 30, 60, 60, 60]);
    expect(v.total).toBe(270);
    expect(v.busiest).toEqual({ from: at("12:45"), kills: 120, share: 120 / 270 });
  });

  it("is shown when someone is missing from one reading and returns: they are in the total and the bars", async () => {
    const id = await seed(
      rosters(
        {
          1: [member(11, 100, [10, 10, 10, 10, 10, 10]), member(12, 200, [20, 20, 20, 20, 20, 20])],
        },
        { 12: [3] },
      ),
    );
    const v = await views(id);
    expect(v.bars).toEqual([30, 30, 10, 10, 30, 30]);
    expect(v.total).toBe(180);
    expect(v.busiest).toEqual({ from: at("12:00"), kills: 60, share: 60 / 180 });
  });

  it("is shown when someone who gained nothing leaves", async () => {
    const id = await seed(
      rosters(
        { 1: [member(11, 100, [10, 10, 30, 30, 10, 10]), member(13, 700, [0, 0, 0, 0, 0, 0])] },
        { 13: [3, 4, 5, 6] },
      ),
    );
    const v = await views(id);
    expect(v.total).toBe(100);
    expect(v.busiest).toEqual({ from: at("12:30"), kills: 60, share: 0.6 });
  });

  it("is — when someone's kills go unknown and come back", async () => {
    const twelve = member(12, 200, [20, 20, 20, 20, 20, 20]);
    const id = await seed((i) => ({
      1: [row(member(11, 100, [10, 10, 10, 10, 10, 10]), i), i === 3 ? [12, null] : row(twelve, i)],
    }));
    const v = await views(id);
    // A null counts as 0 in one window (D15), so 12's 240 kills fall and come back in the bars.
    expect(v.bars).toEqual([30, 30, -230, 290, 30, 30]);
    expect(v.busiest).toEqual({ from: at("12:45"), kills: 320, share: null });
  });

  it("counts the people of the latest fresh reading: a stale one after it changes nobody", async () => {
    const id = await seed(
      rosters(
        { 1: [member(11, 100, [10, 10, 30, 30, 0, 0]), member(12, 200, [20, 20, 20, 20, 0, 0])] },
        { 12: [6] },
      ),
      [],
      ["6:1"],
    );
    const v = await views(id);
    expect(v.bars).toEqual([30, 30, 50, 50, 0, null]);
    expect(v.total).toBe(160);
    expect(v.busiest).toEqual({ from: at("12:30"), kills: 100, share: 100 / 160 });
  });

  it("is shown when someone whose kills went unknown leaves: they are in neither part", async () => {
    const twelve = member(12, 200, [20, 20, 20, 20, 20, 20]);
    const id = await seed((i) => ({
      1: [
        row(member(11, 100, [10, 10, 30, 30, 10, 10]), i),
        ...(i === 2 ? [[12, null] as const] : i < 4 ? [row(twelve, i)] : []),
      ],
    }));
    const v = await views(id);
    expect(v.bars).toEqual([10, 10, 30, 30, 10, 10]);
    expect(v.total).toBe(100);
    expect(v.busiest).toEqual({ from: at("12:30"), kills: 60, share: 0.6 });
  });

  it("is — when someone's kills go down", async () => {
    const id = await seed(
      rosters({
        1: [member(11, 100, [10, 10, -40, 50, 10, 10]), member(12, 200, [20, 20, 20, 20, 20, 20])],
      }),
    );
    const v = await views(id);
    expect(v.bars).toEqual([30, 30, -20, 70, 30, 30]);
    expect(v.busiest).toEqual({ from: at("12:45"), kills: 100, share: null });
  });

  it("is — for rows cached before the proof existed, which carry no `sure`", async () => {
    const id = await seed(rosters({ 1: [member(11, 100, [10, 10, 20, 20, 10, 10])] }));
    const rows = (await progressRows(db, id)).map(({ sure: _, ...r }) => r);
    const plan = await progressPlan(db, id);
    const p = eventProgressOf(rows, { now: at("13:31"), everyMin: 15, windowMin: 45, ...plan });
    expect(p?.busiest).toMatchObject({ kills: 40, share: null });
  });
});
