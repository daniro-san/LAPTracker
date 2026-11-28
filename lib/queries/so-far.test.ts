// What the public pages read while an event has no End (issue 931), in its four states: only the Start, a
// partial sample, after the last sample, and an End run early.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { soFarOf } from "../live";
import { allianceSnapshots, events, eventWindows, memberSnapshots, snapshots } from "../schema";
import { getAllianceDetail } from "./alliances";
import { findBlockedKeys } from "./blocked-keys";
import { getEventPage } from "./event-page";
import { killsRange, pickRange, rangeReads } from "./kills-range";
import { eventProgress } from "./live";
import { memberMovers, memberMoversSoFar } from "./movers";
import { playerEventReadings, throughEvent } from "./player-event";
import { gapsBefore, latestSamples, withLatest } from "./so-far";
import { memberTurnout, memberTurnoutSoFar } from "./turnout";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const at = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00Z`);
const hhmm = (d: Date | null | undefined) => d?.toISOString().slice(11, 16) ?? null;
const OPTIONS = { everyMin: 15, windowMin: 45 };

/** Members of one alliance at one reading: [uid, kills]. */
type Roster = [number, number][];
type Rosters = Record<number, Roster>;

async function newEvent(windows: [string, string][] = [["12:00", "16:00"]]) {
  const [ev] = await db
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
  await db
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
  { window = 1, between = false } = {},
) {
  const sample = phase === "sample";
  const [snap] = await db
    .insert(snapshots)
    .values({
      eventId,
      phase,
      windowN: window,
      betweenWindows: between,
      slotAt: sample ? at(time) : null,
      startedAt: at(time),
      finishedAt: at(time),
      status: "complete",
    })
    .returning({ id: snapshots.id });
  const snapshotId = (snap as { id: number }).id;
  for (const [union, roster] of Object.entries(rosters)) {
    const [row] = await db
      .insert(allianceSnapshots)
      .values({
        snapshotId,
        unionId: Number(union),
        tag: `T${union}`,
        source: "v1",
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
      })
      .returning({ id: allianceSnapshots.id });
    const allianceSnapshotId = (row as { id: number }).id;
    if (!sample)
      await db.insert(memberSnapshots).values(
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

const START: Rosters = {
  1: [
    [11, 100],
    [12, 100],
  ],
  2: [[21, 50]],
};

/** Start at 12:00; 12:15 reads both alliances, 12:30 only alliance 1 (a partial sample). Member 12 left and
 * 13 joined by 12:15. */
async function partial() {
  const id = await newEvent();
  const start = await reading(id, "before", "12:00", START);
  await reading(id, "sample", "12:15", {
    1: [
      [11, 110],
      [13, 9000],
    ],
    2: [[21, 90]],
  });
  await reading(id, "sample", "12:30", {
    1: [
      [11, 130],
      [13, 9010],
    ],
  });
  return { id, start };
}

const killsOf = (lists: Awaited<ReturnType<typeof memberMoversSoFar>>) =>
  lists?.killsGains.map((m) => [m.row.uid, m.delta, hhmm(m.row.at)]) ?? null;

async function readsOf(id: number, unionId?: number) {
  const reads = await rangeReads(db, id, unionId);
  if (!reads) throw new Error("a public event");
  return reads;
}

/** The range the address names, its two readings read. */
async function rangeAt(id: number, search: Record<string, string> = {}) {
  const range = pickRange(await readsOf(id), search);
  if (!range) throw new Error("a range");
  return range;
}

/** The alliance's page with its sample at `time` in the End's place. */
async function shownAt(id: number, unionId: number, time: string) {
  const [latest] = await latestSamples(db, id, { unionId, at: at(time) });
  if (!latest) throw new Error("a sample");
  const gaps = await gapsBefore(db, id, latest.window);
  return withLatest(await detailOf(id, unionId), latest, gaps(latest.window));
}

async function moversPage(id: number) {
  const { page } = await getEventPage(db, id, 45);
  if (!page?.movers.members || !page.turnout) throw new Error("the event's movers and turnout");
  return { members: page.movers.members, turnout: page.turnout };
}

async function detailOf(id: number, unionId: number) {
  const detail = await getAllianceDetail(db, id, unionId);
  if (!detail) throw new Error("an alliance of the event");
  return detail;
}

describe("only the Start is stored", () => {
  it("has no figures so far, says when the first reading is due, and offers no range", async () => {
    const id = await newEvent();
    const start = await reading(id, "before", "12:00", START);

    const progress = await eventProgress(db, id, { now: at("12:05"), ...OPTIONS });
    expect(progress).toMatchObject({ live: true, ended: false, standings: [] });
    expect(hhmm(progress?.next?.at)).toBe("12:15");
    expect(await memberMoversSoFar(db, id, start)).toBeNull();
    expect(await memberTurnoutSoFar(db, id, start)).toBeNull();
    expect(pickRange(await readsOf(id), {})).toBeNull();
    // The End is still ahead: it is not a reading that was missed.
    expect((await playerEventReadings(db, id, 11))?.map((r) => r.kind)).toEqual(["before"]);
  });
});

describe("a partial latest sample", () => {
  it("runs each alliance's members to its own latest usable reading, with its time", async () => {
    const { id, start } = await partial();
    // 13 has no Start and 12 no reading since: neither is ranked (D53). Alliance 2 is from 12:15.
    expect(killsOf(await memberMoversSoFar(db, id, start))).toEqual([
      [21, 40, "12:15"],
      [11, 30, "12:30"],
    ]);
    expect(killsOf(await memberMoversSoFar(db, id, start, 1))).toEqual([[11, 30, "12:30"]]);
    const { page } = await getEventPage(db, id, 45);
    expect(killsOf(page?.movers.members ?? null)).toEqual([
      [21, 40, "12:15"],
      [11, 30, "12:30"],
    ]);
    const turnout = await memberTurnoutSoFar(db, id, start);
    expect(turnout?.withKills.map((t) => [t.unionId, t.gained, hhmm(t.at)]).sort()).toEqual([
      [1, 30, "12:30"],
      [2, 40, "12:15"],
    ]);
  });

  it("names the alliances whose figures are older, and those with none since the Start", async () => {
    const id = await newEvent();
    await reading(id, "before", "12:00", { ...START, 3: [[31, 5]] });
    await reading(id, "sample", "12:15", { 1: [[11, 110]], 2: [[21, 90]] });
    await reading(id, "sample", "12:30", { 1: [[11, 130]] });
    const progress = await eventProgress(db, id, { now: at("12:40"), ...OPTIONS });
    const soFar = soFarOf(progress?.standings ?? []);
    expect(hhmm(soFar.at)).toBe("12:30");
    expect(soFar.older).toEqual([{ unionId: 2, at: at("12:15") }]);
    expect(soFar.missing).toEqual([3]);
    // Missing is no figure, never 0 (D75).
    expect(progress?.standings.find((s) => s.unionId === 3)?.change).toBeNull();
  });

  it("runs a range to the newest reading of the server, and to an alliance's own latest one", async () => {
    const { id } = await partial();
    const server = pickRange(await readsOf(id), {});
    expect([hhmm(server?.to.at), server?.toKey]).toEqual(["12:30", "end"]);
    expect(hhmm(pickRange(await readsOf(id, 2), {})?.to.at)).toBe("12:15");
    if (!server) throw new Error("a range");
    const range = await killsRange(db, id, server.from, server.to);
    expect(range.ranked.map((m) => [m.uid, m.kills])).toEqual([[11, 30]]);
    expect(range.unread.map((a) => a.unionId)).toEqual([2]);
  });

  it("puts the latest reading in the End's place on the alliance page, keeping the Start's level", async () => {
    const { id } = await partial();
    await db.update(memberSnapshots).set({ lv: 25 });
    expect((await detailOf(id, 1)).after).toBeNull();
    const shown = await shownAt(id, 1, "12:15");
    expect(shown.after).toMatchObject({ totalKills: 9110, memberCount: 2, isFresh: true });
    expect(hhmm(shown.after?.sourceUpdatedAt)).toBe("12:15");
    expect(shown.membersAfter.map((m) => [m.uid, m.kills, m.lv])).toEqual([
      [11, 110, 25],
      [13, 9000, null],
    ]);
  });
});

describe("after the last sample, before the End", () => {
  it("keeps the figures so far while the End is late, says it is due, and stops waiting in the end", async () => {
    const id = await newEvent();
    await reading(id, "before", "12:00", START);
    await reading(id, "sample", "15:45", { 1: [[11, 130]], 2: [[21, 90]] });
    const progressAt = (time: string) => eventProgress(db, id, { now: at(time), ...OPTIONS });

    expect(hhmm((await progressAt("15:50"))?.next?.at)).toBe("16:00");
    const late = await progressAt("16:20");
    expect(late).toMatchObject({ live: true, ended: false, overdue: at("16:00") });
    expect(late?.standings.map((s) => s.change?.kills)).toEqual([40, 30]);
    const closed = await progressAt("16:45");
    expect(closed).toMatchObject({ live: false, ended: false, next: null });
    expect(closed?.standings.map((s) => s.change?.kills)).toEqual([40, 30]);
  });
});

describe("an End run early", () => {
  it("replaces the figures so far at its own time, and a link to a time that never came still opens", async () => {
    const { id } = await partial();
    const live = { kills_from: "2026-11-28T12:15Z", kills_to: "2026-11-28T14:00Z" };
    const before = await rangeAt(id, live);
    expect([hhmm(before.to.at), before.toKey]).toEqual(["12:30", live.kills_to]);

    const end = await reading(id, "after", "12:40", { 1: [[11, 160]], 2: [[21, 95]] });

    const progress = await eventProgress(db, id, { now: at("12:41"), ...OPTIONS });
    expect(progress).toMatchObject({ live: false, ended: true, next: null });
    const { members, turnout } = await moversPage(id);
    expect(members.killsGains.map((m) => [m.row.uid, m.delta, m.row.at])).toEqual([
      [11, 60, undefined],
      [21, 45, undefined],
    ]);
    expect(turnout.soFar).toBe(false);
    expect((await detailOf(id, 1)).after?.totalKills).toBe(160);
    expect((await readsOf(id)).map((r) => [r.key, hhmm(r.at)]).at(-1)).toEqual(["end", "12:40"]);
    const readings = await playerEventReadings(db, id, 11);
    expect(readings?.map((r) => hhmm(r.at))).toEqual(["12:00", "12:15", "12:30", "12:40"]);
    for (const kills_to of [live.kills_to, "end"]) {
      const after = await rangeAt(id, { ...live, kills_to });
      expect([after.from.key, after.to.id, after.toKey]).toEqual([live.kills_from, end, "end"]);
    }
  });
});

it("gives the same figures so far and at the End when the latest sample equals the End", async () => {
  const id = await newEvent();
  const rosters: Rosters = {
    1: [
      [11, 130],
      [12, 105],
    ],
    2: [[21, 90]],
  };
  const start = await reading(id, "before", "12:00", START);
  await reading(id, "sample", "15:45", rosters);
  const turnout = async (soFar: boolean, end?: number) =>
    (soFar
      ? await memberTurnoutSoFar(db, id, start)
      : await memberTurnout(
          db,
          [
            { id: start, phase: "before" },
            { id: end ?? 0, phase: "after" },
          ],
          [],
        )
    )?.withKills.map((t) => [t.unionId, t.n, t.gainers, t.gained]);
  const gains = (lists: Awaited<ReturnType<typeof memberMovers>>) =>
    lists?.killsGains.map((m) => [m.row.uid, m.delta]);
  const rangeOf = async () => {
    const range = await rangeAt(id);
    return (await killsRange(db, id, range.from, range.to)).ranked;
  };
  const live = {
    movers: gains(await memberMoversSoFar(db, id, start)),
    turnout: await turnout(true),
    range: await rangeOf(),
  };

  const end = await reading(id, "after", "16:00", rosters);

  const phases = [
    { id: start, phase: "before" as const },
    { id: end, phase: "after" as const },
  ];
  expect(live).toEqual({
    movers: gains(await memberMovers(db, phases, [])),
    turnout: await turnout(false, end),
    range: await rangeOf(),
  });
  expect(live.movers).toEqual([
    [21, 40],
    [11, 30],
    [12, 5],
  ]);
});

describe("a two-window event (D160)", () => {
  it("never counts what changed between the windows, in any figure so far", async () => {
    const id = await newEvent([
      ["02:00", "02:45"],
      ["14:15", "15:15"],
    ]);
    // Member 11: 30 in window 1, 1,000 between the windows, 7 in window 2.
    const start = await reading(id, "before", "02:00", { 1: [[11, 100]] });
    await reading(id, "sample", "02:30", { 1: [[11, 120]] });
    await reading(id, "after", "02:45", { 1: [[11, 130]] }, { between: true });
    expect(await eventProgress(db, id, { now: at("08:05"), ...OPTIONS })).toMatchObject({
      next: { at: at("14:15") },
      overdue: null,
    });
    await reading(id, "before", "14:15", { 1: [[11, 1130]] }, { window: 2, between: true });
    await reading(id, "sample", "14:30", { 1: [[11, 1137]] }, { window: 2 });

    expect(await eventProgress(db, id, { now: at("14:40"), ...OPTIONS })).toMatchObject({
      standings: [{ change: { power: 0, kills: 37 } }],
      next: { at: at("14:45") },
    });
    expect(killsOf(await memberMoversSoFar(db, id, start))).toEqual([[11, 37, "14:30"]]);
    expect(await memberTurnoutSoFar(db, id, start)).toMatchObject({ withKills: [{ gained: 37 }] });
    const range = await rangeAt(id);
    expect(await killsRange(db, id, range.from, range.to)).toMatchObject({ total: 37 });
    const between = new Map([[11, { power: 0, kills: 1000 }]]);
    expect((await shownAt(id, 1, "14:30")).gaps).toEqual(between);
    // The first reading of window 2 has no change: the one before it is from window 1.
    const lines = throughEvent((await playerEventReadings(db, id, 11)) ?? []);
    expect(lines.map((l) => (l.kind === "reading" ? l.reading.dKills : l.kind))).toEqual([
      null,
      20,
      null,
    ]);

    await reading(id, "after", "15:15", { 1: [[11, 1140]] }, { window: 2 });
    expect((await detailOf(id, 1)).gaps).toEqual(between);
  });
});

it("returns no private field: no blocked key or map place, none of their columns in the source", async () => {
  const { id, start } = await partial();
  const read = {
    latest: await latestSamples(db, id),
    shown: await shownAt(id, 1, "12:30"),
    movers: await memberMoversSoFar(db, id, start),
    turnout: await memberTurnoutSoFar(db, id, start),
    progress: await eventProgress(db, id, { now: at("12:40"), ...OPTIONS }),
  };
  expect(findBlockedKeys(read)).toEqual([]);
  expect(JSON.stringify(read)).not.toMatch(/"(x|y|memberX|memberY|member_x|member_y)"/);
  for (const file of ["so-far.ts", "movers.ts", "turnout.ts", "live.ts", "windows.ts"]) {
    const source = readFileSync(join(import.meta.dirname, file), "utf8");
    expect(source, file).not.toMatch(/memberX|memberY|member_x|member_y|rawJson|avatarUrl/);
  }
});
