// What changed between an event's two windows is in no figure (D160, issue 954), on PGlite with the real
// readers. Each member gains 1 + 2 + 4 = 7 kills in window 1, 1,000 between the windows and 10 + 20 + 40 = 70
// in window 2, and loses 2 might per kill in the windows but gains 50,000 between them: a wrong sum says
// which period it counted.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { getAllianceDetail } from "@/lib/queries";
import { getEventPage } from "@/lib/queries/event-page";
import { eventPulses } from "@/lib/queries/fight-clock";
import { eventProgress, progressRows } from "@/lib/queries/live";
import { playerEventReadings, throughEvent } from "@/lib/queries/player-event";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "@/lib/schema";

import { comparisonRows } from "./event-rows";
import { change, filterMembers, mightSteps, plainFilter, viewsOf } from "./member-views";
import { toRow } from "./MembersExplorer";

let db: Db;
beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(() => truncateAll(db));

// Origin of Chaos: windows 00:00–00:45 and 12:15–13:15 ST, in UTC (server time is UTC−2).
const utc = (hhmm: string) => new Date(`2026-12-05T${hhmm}:00Z`);
const READINGS = [
  { time: "02:00", phase: "before", window: 1, between: false, gained: 0 },
  { time: "02:15", phase: "sample", window: 1, between: false, gained: 1 },
  { time: "02:30", phase: "sample", window: 1, between: false, gained: 3 },
  { time: "02:45", phase: "after", window: 1, between: true, gained: 7 },
  { time: "14:15", phase: "before", window: 2, between: true, gained: 1007 },
  { time: "14:30", phase: "sample", window: 2, between: false, gained: 1017 },
  { time: "14:45", phase: "sample", window: 2, between: false, gained: 1037 },
  { time: "15:00", phase: "sample", window: 2, between: false, gained: 1077 },
  // The same data as the last sample, so the figures so far and the End's must agree.
  { time: "15:15", phase: "after", window: 2, between: false, gained: 1077 },
] as const;

type Rosters = Record<number, number[]>;

/** Between the windows, 24 switches from alliance 2 to 1, 22 leaves and 23 joins with 5M lifetime kills. */
const rostersOf = (time: string): Rosters =>
  time < "14:00" ? { 1: [11, 12], 2: [21, 22, 24] } : { 1: [11, 12, 24], 2: [21, 23] };

const killsOf = (uid: number, gained: number) => (uid === 23 ? 5_000_000 : uid * 100) + gained;
const mightOf = (uid: number, gained: number) =>
  uid * 1_000_000 - 2 * gained + (gained >= 1007 ? 50_000 + 2000 : 0);

interface Options {
  /** The newest reading stored. */
  upTo?: string;
  /** Readings never taken. */
  skip?: string[];
  /** `time:alliance`: a failed read. */
  failed?: string[];
  /** `time:uid`: kills not sent. */
  noKills?: string[];
  /** When the End ran, if not at its own time. */
  endAt?: string;
  rosters?: (time: string) => Rosters;
}

const sum = (xs: (number | null)[]) => xs.reduce<number>((t, x) => t + (x ?? 0), 0);

async function storeAlliance(
  snapshotId: number,
  unionId: number,
  uids: number[],
  { time, phase, gained }: (typeof READINGS)[number],
  o: Options,
) {
  const failed = o.failed?.includes(`${time}:${unionId}`) === true;
  const kills = uids.map((u) => (o.noKills?.includes(`${time}:${u}`) ? null : killsOf(u, gained)));
  const might = uids.map((u) => mightOf(u, gained));
  const [row] = await db
    .insert(allianceSnapshots)
    .values({
      snapshotId,
      unionId,
      tag: `T${unionId}`,
      source: "v1",
      isFresh: !failed,
      error: failed ? "v1 503" : null,
      memberCount: uids.length,
      ...(!failed && { totalKills: sum(kills), totalPower: sum(might) }),
      ...(phase === "sample" &&
        !failed && {
          memberUids: uids,
          memberNames: uids.map(String),
          memberKills: kills as number[],
          memberPower: might,
        }),
    })
    .returning({ id: allianceSnapshots.id });
  if (phase === "sample" || failed) return;
  await db.insert(memberSnapshots).values(
    uids.map((uid, i) => ({
      allianceSnapshotId: (row as { id: number }).id,
      uid,
      name: String(uid),
      power: might[i] ?? null,
      kills: kills[i] ?? null,
    })),
  );
}

/** The event with its readings up to `upTo`; its id. */
async function seed(o: Options = {}) {
  const [ev] = await db
    .insert(events)
    .values({
      name: "Origin of Chaos 2026-12-05",
      eventAtUtc: utc("02:10"),
      allianceIds: [1, 2],
      beforeAt: utc("02:00"),
      afterAt: utc("15:15"),
    })
    .returning({ id: events.id });
  const eventId = (ev as { id: number }).id;
  for (const r of READINGS) {
    if (o.skip?.includes(r.time) || (o.upTo !== undefined && r.time > o.upTo)) continue;
    const ranAt = utc(r.time === "15:15" ? (o.endAt ?? r.time) : r.time);
    const [snap] = await db
      .insert(snapshots)
      .values({
        eventId,
        phase: r.phase,
        windowN: r.window,
        betweenWindows: r.between,
        slotAt: r.phase === "sample" ? utc(r.time) : null,
        startedAt: ranAt,
        finishedAt: ranAt,
        status: "complete",
      })
      .returning({ id: snapshots.id });
    for (const [union, uids] of Object.entries((o.rosters ?? rostersOf)(r.time)))
      await storeAlliance((snap as { id: number }).id, Number(union), uids, r, o);
  }
  return eventId;
}

/** Each alliance's change so far, as `[kills, might]`. */
async function standingsAt(eventId: number, now: string) {
  const p = await eventProgress(db, eventId, { now: utc(now), everyMin: 15 });
  return new Map(
    p?.standings.map((s) => [s.unionId, s.change && [s.change.kills, s.change.power]]),
  );
}

/** War turnout per alliance, as `gainers/members gained`. */
async function turnoutAt(eventId: number) {
  const { page } = await getEventPage(db, eventId, 45);
  return Object.fromEntries(
    (page?.turnout?.withKills ?? []).map((t) => [t.unionId, `${t.gainers}/${t.n} ${t.gained}`]),
  );
}

/** Might and Kills changes per alliance on the ledger (the End's), with each Kills split's "Without them". */
async function ledgerOf(eventId: number) {
  const { page } = await getEventPage(db, eventId, 45);
  if (!page) throw new Error("no event page");
  const { detail, changes, names, ranks } = page;
  const rows = comparisonRows(detail.snapshots, changes, names, ranks, en, detail.between);
  return new Map(
    rows.map(({ unionId, metrics: [might, kills] }) => {
      const { delta = null, split } = kills ?? {};
      const without =
        split && delta !== null ? delta - split.joined.value + split.left.value : null;
      return [unionId, { might: might?.delta, kills: delta, split, without }];
    }),
  );
}

describe("live standings and War turnout with two windows (issue 954)", () => {
  // Alliance 1 has 2 members in window 1 and 3 in window 2; alliance 2 has 3, then 2. A window's result stays
  // in the total when its members leave. Turnout counts the members in the Start and the newest reading.
  it.each<[string, string, Options, [number, number], [string, string]]>([
    ["during window 1", "02:35", { upTo: "02:30" }, [2 * 3, 3 * 3], ["2/2 6", "3/3 9"]],
    ["between the windows", "08:00", { upTo: "02:45" }, [2 * 7, 3 * 7], ["2/2 14", "3/3 21"]],
    [
      "between the windows, window 1's last sample missing",
      "08:00",
      { upTo: "02:45", skip: ["02:30"] },
      [2 * 7, 3 * 7],
      ["2/2 14", "3/3 21"],
    ],
    ["after window 2's Start", "14:20", { upTo: "14:15" }, [2 * 7, 3 * 7], ["2/2 14", "3/3 21"]],
    [
      "during window 2",
      "14:50",
      { upTo: "14:45" },
      [2 * 7 + 3 * 30, 3 * 7 + 2 * 30],
      ["2/2 74", "1/1 37"],
    ],
    [
      "during window 2, a sample missing",
      "14:50",
      { upTo: "14:45", skip: ["14:30"] },
      [2 * 7 + 3 * 30, 3 * 7 + 2 * 30],
      ["2/2 74", "1/1 37"],
    ],
    [
      "during window 2, alliance 2 not read in it: window 1's result stays",
      "14:50",
      { upTo: "14:45", failed: ["14:30:2", "14:45:2"] },
      [2 * 7 + 3 * 30, 3 * 7],
      ["2/2 74", "3/3 21"],
    ],
    ["after the last End", "15:30", {}, [2 * 7 + 3 * 70, 3 * 7 + 2 * 70], ["2/2 154", "1/1 77"]],
    [
      "after an early End, the standings at the last sample",
      "14:55",
      { skip: ["15:00"], endAt: "14:50" },
      [2 * 7 + 3 * 30, 3 * 7 + 2 * 30],
      ["2/2 154", "1/1 77"],
    ],
  ])("%s", async (_, now, options, [one, two], [turnoutOne, turnoutTwo]) => {
    const id = await seed(options);
    expect(await standingsAt(id, now)).toEqual(
      new Map([
        [1, [one, -2 * one]],
        [2, [two, -2 * two]],
      ]),
    );
    expect(await turnoutAt(id)).toEqual({ 1: turnoutOne, 2: turnoutTwo });
  });

  it.each(["02:45:2", "14:15:2"])(
    "gives an alliance not read at %s no figure in window 2, never the gap",
    async (failed) => {
      const id = await seed({ upTo: "14:45", failed: [failed] });
      expect((await standingsAt(id, "14:50")).get(2)).toBeNull();
      expect(await turnoutAt(id)).toEqual({ 1: "2/2 74" });
    },
  );

  it("gives no figure in window 2 when neither reading between the windows has a row", async () => {
    const id = await seed({ upTo: "14:45", skip: ["02:45", "14:15"] });
    expect([...(await standingsAt(id, "14:50")).values()]).toEqual([null, null]);
    expect(await turnoutAt(id)).toEqual({});
  });

  it("agrees with the End's figures when the last sample has the same data", async () => {
    const soFar = await seed({ upTo: "15:00" });
    const standings = await standingsAt(soFar, "15:05");
    const turnout = await turnoutAt(soFar);
    await truncateAll(db);
    const ended = await seed();
    const ledger = await ledgerOf(ended);
    for (const union of [1, 2])
      expect(standings.get(union)).toEqual([ledger.get(union)?.kills, ledger.get(union)?.might]);
    expect(await turnoutAt(ended)).toEqual(turnout);
  });

  it("divides the busiest share by the windows' kills, the same on the event page and the fight clock", async () => {
    const clockOf = async (id: number) => {
      const [pulse] = await eventPulses(db, [{ id, done: false }], {
        everyMin: 15,
        serverTz: "Etc/GMT+2",
        rowsOf: (eventId) => progressRows(db, eventId),
      });
      return pulse?.clock;
    };
    // Between the windows, window 1's After is the newest reading on both: 5 × 7.
    const between = await seed({ upTo: "02:45" });
    const early = await eventProgress(db, between, { now: utc("08:00"), everyMin: 15 });
    expect([early?.killsTotal, (await clockOf(between))?.kills]).toEqual([35, 35]);
    await truncateAll(db);
    const id = await seed();
    const p = await eventProgress(db, id, { now: utc("15:30"), everyMin: 15 });
    const clock = await clockOf(id);
    // 5 members: 14:30–15:00 is 5 × (20 + 40), of 5 × (7 + 70).
    expect(p).toMatchObject({ killsTotal: 385, windows: 2, busiest: { kills: 300 } });
    expect(p?.busiest?.share).toBeCloseTo(300 / 385);
    expect(clock?.kills).toBe(385);
    expect(clock?.busiest?.share).toBe(p?.busiest?.share);
  });
});

describe("the alliance page's member changes with two windows (issue 954)", () => {
  async function views(eventId: number, unionId: number) {
    const detail = await getAllianceDetail(db, eventId, unionId);
    if (!detail) throw new Error("no alliance detail");
    return viewsOf(detail);
  }

  it("adds up each window's change, and gives one who joined or switched between them none", async () => {
    const members = await views(await seed(), 1);
    expect(
      members.map((m) => [m.uid, m.status, change(m, "kills", true), change(m, "power", true)]),
    ).toEqual([
      [11, "", 77, -154],
      [12, "", 77, -154],
      [24, "joined", null, null],
    ]);
  });

  it("gives no change to a member missing from a reading between the windows", async () => {
    const rosters = (time: string): Rosters => ({ 1: time === "14:15" ? [11] : [11, 12] });
    const id = await seed({ rosters });
    const members = await views(id, 1);
    expect(members.map((m) => [m.uid, change(m, "kills", true)])).toEqual([
      [11, 77],
      [12, null],
    ]);
    expect(await turnoutAt(id)).toEqual({ 1: "1/1 77" });
  });

  it("keeps unknown kills between the windows unknown, and orders them from 0 as War turnout counts them (D15)", async () => {
    // 11's kills are not sent at window 1's After: from 0 there, the gap is more than 11 gained, a fall.
    const id = await seed({ noKills: ["02:45:11"], rosters: () => ({ 1: [11, 12] }) });
    const members = await views(id, 1);
    const steps = mightSteps(members);
    const sorted = filterMembers(
      members,
      { ...plainFilter(steps), sort: "killsDelta" },
      steps,
      true,
    );
    expect(sorted.map((m) => [m.uid, change(m, "kills", true), change(m, "power", true)])).toEqual([
      [12, 77, -154],
      [11, null, -154],
    ]);
    expect(await turnoutAt(id)).toEqual({ 1: "1/2 77" });
    const unknown = sorted.map(
      (m) =>
        toRow(m, { canDelta: true, compared: true, sort: "killsDelta" }, en).metrics[1]?.unknown,
    );
    expect(unknown).toEqual([undefined, en.members.countedAsZero]);
  });
});

describe("a member's readings through a two-window event (issue 954)", () => {
  const time = (at: Date | null) => at?.toISOString().slice(11, 16);
  async function steps(options: Options, uid = 11) {
    const readings = (await playerEventReadings(db, await seed(options), uid)) ?? [];
    return throughEvent(readings).map((l) =>
      l.kind === "reading"
        ? [time(l.reading.at), l.reading.dKills, l.reading.dMight, time(l.reading.since)]
        : [l.kind, time(l.from), time(l.to)],
    );
  }

  it("measures window 2's first step from its own Before, never from window 1", async () => {
    expect(await steps({})).toEqual([
      ["02:00", null, null, undefined],
      ["02:15", 1, -2, "02:00"],
      ["02:30", 2, -4, "02:15"],
      ["14:30", 10, -20, "14:15"],
      ["14:45", 20, -40, "14:30"],
      ["15:00", 40, -80, "14:45"],
      ["15:15", 0, 0, "15:00"],
    ]);
  });

  it("shows no change on window 2's first reading when its Before was not read", async () => {
    const lines = await steps({ failed: ["14:15:1"] });
    expect(lines.slice(3, 5)).toEqual([
      ["14:30", null, null, undefined],
      ["14:45", 20, -40, "14:30"],
    ]);
  });

  it("folds no run of readings across the two windows", async () => {
    expect((await steps({ failed: ["02:30:1", "14:30:1"] })).slice(2, 5)).toEqual([
      ["missing", "02:30", "02:30"],
      ["missing", "14:30", "14:30"],
      ["14:45", 30, -60, "14:15"],
    ]);
  });
});

describe("the End's split and Movers with two windows (issue 954)", () => {
  it("shows no split for members who joined or left between the windows: the total does not count them", async () => {
    const ledger = await ledgerOf(await seed());
    expect(ledger.get(1)).toMatchObject({ kills: 224, split: undefined });
    expect(ledger.get(2)).toMatchObject({ kills: 161, split: undefined });
  });

  it("takes what joiners brought and leavers took from their own window", async () => {
    // In window 2, 12 leaves and 23 joins (first read in it at 14:30; a short stay in window 1 is not counted).
    const window1 = (t: string) => (t === "02:15" ? [11, 12, 23] : [11, 12]);
    const rosters = (t: string): Rosters => ({ 1: t <= "14:15" ? window1(t) : [11, 23] });
    const ledger = (await ledgerOf(await seed({ rosters }))).get(1);
    expect(ledger?.split).toEqual({
      joined: { n: 1, value: killsOf(23, 1017) },
      left: { n: 1, value: killsOf(12, 1007) },
    });
    // 11's 77, 12's 7 in window 1, and 23's 60 after joining.
    expect(ledger?.without).toBe(77 + 7 + 60);
  });

  it("shows no split when someone who moved the total is not counted Start to End", async () => {
    // 23 joins in window 1 and leaves between the windows: neither joined nor left from Start to End.
    const rosters = (t: string): Rosters => ({ 1: t === "02:45" ? [11, 23] : [11] });
    expect((await ledgerOf(await seed({ rosters }))).get(1)?.split).toBeUndefined();
  });

  it("takes Movers' percent of the real Start, not of the Start with the gap added", async () => {
    const { page } = await getEventPage(db, await seed(), 45);
    const base = (rows: { delta: number; base: number | null }[] | undefined) =>
      rows?.map((m) => [m.delta, m.base]);
    expect(base(page?.movers.alliances?.killsGains)).toEqual([
      [224, killsOf(11, 0) + killsOf(12, 0)],
      [161, killsOf(21, 0) + killsOf(22, 0) + killsOf(24, 0)],
    ]);
    expect(base(page?.movers.members?.killsGains)?.[0]).toEqual([77, killsOf(11, 0)]);
  });
});
