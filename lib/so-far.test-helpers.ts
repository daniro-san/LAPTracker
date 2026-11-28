// The event and readings of the tests of what pages read while an event has no End (issue 931).
import type { Db } from "./db";
import { allianceSnapshots, events, eventWindows, memberSnapshots, snapshots } from "./schema";

/** Members of one alliance at one reading: [uid, kills]. */
type Roster = [number, number][];
export type Rosters = Record<number, Roster>;

export const START: Rosters = {
  1: [
    [11, 100],
    [12, 100],
  ],
  2: [[21, 50]],
};

/** The samples of `partial`. */
const PARTIAL = {
  "12:15": {
    1: [
      [11, 110],
      [13, 9000],
    ],
    2: [[21, 90]],
  },
  "12:30": {
    1: [
      [11, 130],
      [13, 9010],
    ],
  },
} satisfies Record<string, Rosters>;

/** One alliance's row; a sample's has its members' arrays. */
const allianceOf = (unionId: number, roster: Roster, sample: boolean) => ({
  unionId,
  tag: `T${unionId}`,
  source: "v1" as const,
  isFresh: true,
  memberCount: roster.length,
  totalPower: 1000 * roster.length,
  totalKills: roster.reduce((sum, [, kills]) => sum + kills, 0),
  rawJson: { members: [{ uid: 1, x: 1, y: 2, online: true }] },
  ...(sample && {
    memberUids: roster.map(([uid]) => uid),
    memberNames: roster.map(([uid]) => `m${uid}`),
    memberPower: roster.map(() => 1000),
    memberKills: roster.map(([, kills]) => kills),
    memberX: roster.map(() => 7),
    memberY: roster.map(() => 9),
  }),
});

/** Seeds on the test's database, with times by its clock (`at("12:15")`). */
export function eventSeed(database: () => Db, at: (hhmm: string) => Date) {
  async function newEvent(windows: [string, string][] = [["12:00", "16:00"]]) {
    const [ev] = await database()
      .insert(events)
      .values({
        name: "Saturday Event 2026-11-28",
        eventAtUtc: at("14:00"),
        allianceIds: [1, 2],
        beforeAt: at(windows[0]?.[0] ?? ""),
        afterAt: at(windows.at(-1)?.[1] ?? ""),
      })
      .returning({ id: events.id });
    const eventId = (ev as { id: number }).id;
    await database()
      .insert(eventWindows)
      .values(windows.map(([b, a], i) => ({ eventId, n: i + 1, beforeAt: at(b), afterAt: at(a) })));
    return eventId;
  }

  /** One reading, taken at `time`, with its alliances' members; every row also carries what must never be read. */
  async function reading(
    eventId: number,
    phase: "before" | "sample" | "after",
    time: string,
    rosters: Rosters,
    {
      window = 1,
      between = false,
      status = "complete" as (typeof snapshots.$inferInsert)["status"],
      callsUsed = 9,
    } = {},
  ) {
    const sample = phase === "sample";
    const [snap] = await database()
      .insert(snapshots)
      .values({
        eventId,
        phase,
        windowN: window,
        betweenWindows: between,
        slotAt: sample ? at(time) : null,
        startedAt: at(time),
        finishedAt: status === "running" ? null : at(time),
        status,
        callsUsed,
      })
      .returning({ id: snapshots.id });
    const snapshotId = (snap as { id: number }).id;
    for (const [union, roster] of Object.entries(rosters)) {
      const [row] = await database()
        .insert(allianceSnapshots)
        .values({
          snapshotId,
          ...allianceOf(Number(union), roster, sample),
        })
        .returning({ id: allianceSnapshots.id });
      const allianceSnapshotId = (row as { id: number }).id;
      if (!sample)
        await database()
          .insert(memberSnapshots)
          .values(
            roster.map(([uid, kills]) => ({
              allianceSnapshotId,
              uid,
              name: `m${uid}`,
              power: 1000,
              kills,
            })),
          );
    }
    return snapshotId;
  }

  /** Start at 12:00; 12:15 reads both alliances, 12:30 only alliance 1 (a partial sample). Member 12 left and
   * 13 joined by 12:15. */
  async function partial() {
    const id = await newEvent();
    const start = await reading(id, "before", "12:00", START);
    await reading(id, "sample", "12:15", PARTIAL["12:15"]);
    await reading(id, "sample", "12:30", PARTIAL["12:30"]);
    return { id, start };
  }

  return { newEvent, reading, partial };
}
