// What the public pages read while an event's End is not there yet (its first run is going, failed or was
// killed), while it is run again, and for a player who moves while the event runs (PR 945 review).
import { and, eq, isNotNull } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { RUN_STALE_AFTER_MS } from "../compute";
import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { allianceSnapshots, events, snapshots } from "../schema";
import { eventSeed, START, type Rosters } from "../so-far.test-helpers";
import { getAllianceDetail } from "./alliances";
import { getEventPage } from "./event-page";
import { killsRange, pickRange, rangeReads } from "./kills-range";
import { eventProgress } from "./live";
import { playerEventReadings } from "./player-event";
import { playerHistory } from "./players";

// This file covers the rule kept behind D173's switch while it is off (lib/kills-switch.ts). Its fixtures carry
// no event list or newer tracker times, so with the switch on their kills gains are unknown, as D173 intends;
// the figures with it on are tested in app/_ui/event-gains*.test.ts and lib/queries/kvk.test.ts.
vi.mock("@/lib/kills-switch", () => ({ D173_FIGURES_ON: false, KILLS_GAINS_PAUSED: false }));

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

const at = (hhmm: string) => new Date(`2026-11-28T${hhmm}:00Z`);
const hhmm = (d: Date | null | undefined) => d?.toISOString().slice(11, 16) ?? null;
const OPTIONS = { everyMin: 15, windowMin: 45 };
const { newEvent, reading, partial } = eventSeed(() => db, at);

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

describe("an End that has not finished once", () => {
  const half: Rosters = { 1: [[11, 999]] };
  const cases = [
    ["running", "12:40", "12:41", half, { status: "running", callsUsed: 0 }, "running"],
    ["running at its time", "16:00", "16:01", half, { status: "running", callsUsed: 0 }, "running"],
    ["abandoned", "12:40", "12:50", half, { status: "running", callsUsed: 0 }, "stopped"],
    ["crashed", "12:40", "12:41", half, { status: "failed", callsUsed: 0 }, "stopped"],
    ["failed with nothing read", "12:40", "12:41", {}, { status: "failed" }, "stopped"],
  ] as const;
  for (const [name, time, now, rosters, run, endRun] of cases) {
    it(`${name}: every read keeps the figures so far, and an open page keeps asking`, async () => {
      const { id } = await partial();
      await reading(id, "after", time, rosters, run);

      const progress = await eventProgress(db, id, { now: at(now), ...OPTIONS });
      expect(progress).toMatchObject({ ended: false, endRun, next: null });
      expect(progress?.poll).not.toBeNull();
      expect(progress?.standings.map((s) => hhmm(s.at))).toEqual(["12:30", "12:15"]);
      const { members, turnout } = await moversPage(id);
      expect([members.killsGains[0]?.delta, turnout.soFar]).toEqual([40, true]);
      const { page, events: list } = await getEventPage(db, id, 45);
      expect(page?.detail.snapshots.map((s) => s.phase)).toEqual(["before"]);
      expect(list[0]?.snapshots.map((s) => s.phase)).toEqual(["before"]);
      expect(list[0]?.endRun?.status).toBe(run.status);
      expect([...(page?.ranks.values() ?? [])].some((r) => r.after)).toBe(false);
      expect((await detailOf(id, 1)).after).toBeNull();
      const { to } = await rangeAt(id, { kills_to: "end" });
      expect([to.key, hhmm(to.at)]).toEqual(["2026-11-28T12:30Z", "12:30"]);
      const readings = await playerEventReadings(db, id, 11);
      expect(readings?.some((r) => r.kind === "after")).toBe(false);
      expect((await playerHistory(db, 11))?.rows.map((r) => r.after)).toEqual([null]);
    });
  }
});

describe("an End that never finishes", () => {
  const poll = async (id: number, time: string) => {
    const p = await eventProgress(db, id, { now: at(time), ...OPTIONS });
    const everyS = p?.poll ? p.poll.everyMs / 1000 : null;
    return [time, p?.endMissing, everyS, hhmm(p?.poll?.refreshAt), p?.standings[0]?.change?.kills];
  };

  it("is asked for until the wait is over, then less often, then not at all; the figures stay", async () => {
    for (const row of [false, true]) {
      await truncateAll(db);
      const { id } = await partial();
      if (row) await reading(id, "after", "16:02", {}, { status: "failed", callsUsed: 0 });
      // Due 16:00; the tick can start it until 16:45, and one more tick passes by 17:00.
      expect(await poll(id, "16:50")).toEqual(["16:50", true, 45, "17:00", 40]);
      expect(await poll(id, "17:00")).toEqual(["17:00", true, 300, "18:00", 40]);
      expect(await poll(id, "17:59")).toEqual(["17:59", true, 300, "18:00", 40]);
      expect(await poll(id, "18:00")).toEqual(["18:00", true, null, null, 40]);

      // A late End, run by hand, shows on the next load.
      if (row) await db.delete(snapshots).where(eq(snapshots.phase, "after"));
      await reading(id, "after", "19:00", { 1: [[11, 160]] });
      const done = await eventProgress(db, id, { now: at("19:01"), ...OPTIONS });
      expect(done).toMatchObject({ ended: true, endMissing: false, poll: null });
    }
  });

  it("does not stay at Updating now when its run is killed: the page changes when the run counts as over", async () => {
    const { id } = await partial();
    await reading(id, "after", "16:02", {}, { status: "running", callsUsed: 0 });
    const p = await eventProgress(db, id, { now: at("16:03"), ...OPTIONS });
    expect([p?.endRun, p?.endMissing, p?.poll?.refreshAt]).toEqual([
      "running",
      false,
      new Date(at("16:02").getTime() + RUN_STALE_AFTER_MS),
    ]);
    const killed = await eventProgress(db, id, { now: p?.poll?.refreshAt as Date, ...OPTIONS });
    expect([killed?.endRun, killed?.endMissing]).toEqual(["stopped", true]);
  });

  it("is not called missing while it is still ahead, or on a manual round nothing has run", async () => {
    const { id } = await partial();
    expect((await poll(id, "15:00"))[1]).toBe(false);
    await db.update(events).set({ manual: true });
    expect((await poll(id, "20:00")).slice(1, 3)).toEqual([false, null]);
  });
});

describe("an End that has finished once", () => {
  const cases = [
    ["partial", { status: "partial" }],
    ["failed, with a usable row", { status: "failed" }],
    ["run again", { status: "running" }],
    ["run again, and crashed", { status: "failed" }],
  ] as const;
  for (const [name, run] of cases) {
    it(`${name}: it stays the End, never a step back to a sample`, async () => {
      const { id } = await partial();
      const end = await reading(id, "after", "12:40", { 1: [[11, 160]], 2: [[21, 95]] }, run);

      const progress = await eventProgress(db, id, { now: at("12:41"), ...OPTIONS });
      expect(progress).toMatchObject({ ended: true, endRun: null, poll: null, endMissing: false });
      const { members, turnout } = await moversPage(id);
      expect([members.killsGains[0]?.delta, turnout.soFar]).toEqual([60, false]);
      expect((await detailOf(id, 1)).after?.totalKills).toBe(160);
      const { from, to } = await rangeAt(id, { kills_to: "end" });
      expect(to.id).toBe(end);
      expect((await killsRange(db, id, from, to)).ranked[0]).toMatchObject({ uid: 11, kills: 60 });
      const readings = await playerEventReadings(db, id, 11);
      expect(readings?.at(-1)).toMatchObject({ kind: "after", kills: 160 });
    });
  }
});

describe("an End run early, then run again after its time", () => {
  it("keeps the time its figures were read, in a range and for a player", async () => {
    const id = await newEvent();
    await reading(id, "before", "12:00", START);
    const end = await reading(id, "after", "13:37", { 1: [[11, 160]], 2: [[21, 95]] });
    await db.update(allianceSnapshots).set({ sourceUpdatedAt: at("13:36") });
    await db
      .update(snapshots)
      .set({ startedAt: at("17:00"), finishedAt: at("17:01") })
      .where(eq(snapshots.id, end));

    expect(hhmm((await readsOf(id)).at(-1)?.at)).toBe("13:36");
    expect(hhmm((await playerEventReadings(db, id, 11))?.at(-1)?.at)).toBe("13:36");
    // Read at its time, a few minutes of data age do not move it.
    await db.update(allianceSnapshots).set({ sourceUpdatedAt: at("15:50") });
    expect(hhmm((await readsOf(id)).at(-1)?.at)).toBe("16:00");
  });
});

describe("a player in a running event", () => {
  it("is found in the alliance they switched to, and when only the samples list them", async () => {
    const id = await newEvent();
    await reading(id, "before", "12:00", START);
    await reading(id, "sample", "12:15", {
      1: [[12, 100]],
      2: [
        [11, 130],
        [31, 5],
      ],
    });
    const read = async (uid: number) =>
      (await playerEventReadings(db, id, uid))?.map((r) => [r.kind, r.read, r.kills]) ?? null;
    expect(await read(11)).toEqual([
      ["before", true, 100],
      ["sample", true, 130],
    ]);
    expect(await read(31)).toEqual([
      ["before", false, null],
      ["sample", true, 5],
    ]);
    expect(await read(99)).toBeNull();
    // A finished event stays as it was: a player in neither its Start nor its End has no readings.
    await reading(id, "after", "16:00", START);
    expect(await read(31)).toBeNull();
  });

  it("takes the fresh read of a slot when the old alliance's stale one still lists them", async () => {
    const id = await newEvent();
    await reading(id, "before", "12:00", START);
    await reading(id, "sample", "12:15", { 1: [[11, 100]], 2: [[11, 130]] });
    await db
      .update(allianceSnapshots)
      .set({ isFresh: false })
      .where(and(eq(allianceSnapshots.unionId, 1), isNotNull(allianceSnapshots.memberUids)));
    const last = (await playerEventReadings(db, id, 11))?.at(-1);
    expect([last?.isFresh, last?.kills]).toEqual([true, 130]);
  });
});
