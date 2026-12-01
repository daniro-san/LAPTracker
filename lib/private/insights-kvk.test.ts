// Issue 489: the Insights page's KvK cost and recovery, squads seen and Raid Shield history, pure. Invented
// names and values only.
import { describe, expect, it } from "vitest";

import type { SquadSighting } from "../repo/squads";
import type { EventMight, RosterMember, RosterRead } from "../repo/workspace-rosters";
import { addDays } from "./calendar-time";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { kvkOf } from "./insights-kvk";
import { kvkWords, shieldWords } from "./insights-more-words";
import { shieldFridays, shieldWeeksOf } from "./insights-shield";
import { squadsCoverageOf } from "./insights-squads";

const ZONE = "Etc/GMT+2";
/** KvK Saturday, 22:35 ST: after the End, before the 23:30 ST daily read. */
const SAT_EVENING = new Date("2026-11-22T00:35:00Z");
const member = (uid: number, power: number | null, name = `Invented ${uid}`) =>
  ({ uid, name, power }) as RosterMember;
const read = (day: string, members: RosterMember[]): RosterRead => ({
  day,
  at: new Date(`${day}T23:30:00Z`),
  members,
});
const event = (day: string, before: [number, number][], after: [number, number][]): EventMight => ({
  id: Date.parse(day),
  at: new Date(`${day}T14:00:00Z`),
  afterAt: new Date(`${day}T16:00:00Z`),
  before: new Map(before),
  after: new Map(after),
  tracker: { before: null, after: null },
});

describe("KvK cost and recovery (issue 489)", () => {
  it("counts only members in both event reads and the newest, and shows the loss back day by day", () => {
    // 1 and 2 fought; 3 left after; 4 joined after; 5 has no might in the newest read.
    const kvk = event(
      "2026-11-14",
      [
        [1, 100],
        [2, 100],
        [3, 50],
        [5, 10],
      ],
      [
        [1, 60],
        [2, 100],
        [3, 40],
        [5, 5],
      ],
    );
    const reads = [
      read("2026-11-14", [member(1, 70), member(2, 100), member(3, 40), member(5, 5)]),
      read("2026-11-15", [member(1, 80), member(2, 100), member(5, 6)]),
      read("2026-11-16", [member(1, 90), member(2, 101), member(4, 30), member(5, null)]),
    ];

    const [e] = kvkOf([kvk], reads, ZONE, new Set(), SAT_EVENING).events;

    // 4 (joined) and 5 (no might now) are the other current members; 3 left.
    expect(e).toMatchObject({ day: "2026-11-14", members: 2, others: 2, left: 1 });
    expect([e?.before, e?.after, e?.now]).toEqual([200, 160, 191]);
    // From the day after the event, over the members each read lists: 20 of 40 back, then 31. The event
    // day's own read (10 of 40 back) is not a recovery day.
    expect(e?.days.map((d) => d.share)).toEqual([0.5, 31 / 40]);
  });

  it("lists who lost more than a quarter and is still under 80% as shown, in name order, without members on a break", () => {
    const first = event(
      "2026-11-07",
      [
        [1, 100],
        [2, 100],
        [3, 100],
        [4, 100],
      ],
      [
        [1, 70],
        [2, 74],
        [3, 50],
        [4, 60],
      ],
    );
    const second = event(
      "2026-11-14",
      [
        [1, 100],
        [2, 100],
        [3, 100],
        [4, 100],
        [5, 1000],
        [6, 100],
      ],
      [
        [1, 70],
        [2, 74],
        [3, 50],
        [4, 60],
        [5, 600],
        [6, 50],
      ],
    );
    const newest = [
      // At 79.6%, shown as "80%": not under 80%. Dale is on a break.
      member(5, 796, "Eryn"),
      member(6, 50, "Dale"),
      member(1, 79, "Wren"),
      member(2, 75, "Ash"),
      member(3, 70, "Bryn"),
      member(4, 85, "Cael"),
    ];
    const reads = [read("2026-11-08", newest), read("2026-11-15", newest)];

    const [last, before] = kvkOf([first, second], reads, ZONE, new Set([6]), SAT_EVENING).events;

    // Wren lost 30% and is at 79%, Ash 26% and 75%, Bryn 50% and 70%. Cael lost 40% and is back to 85%.
    expect(last?.help.map((p) => p.name)).toEqual(["Ash", "Bryn", "Wren"]);
    expect(last?.people.map((p) => p.name)).toEqual([
      "Ash",
      "Bryn",
      "Cael",
      "Dale",
      "Eryn",
      "Wren",
    ]);
    // The older event's recovery reads stop before the next event, and its "now" is its last one there;
    // its members are not listed again.
    expect(before?.days.map((d) => d.day)).toEqual(["2026-11-08"]);
    expect(before?.nowDay).toBe("2026-11-08");
    expect(before?.people).toEqual([]);
    expect(kvkOf([], reads, ZONE, new Set(), SAT_EVENING).events).toEqual([]);
  });

  it('takes an older event\'s "now" from its own night read when no later day before the next event has one', () => {
    const older = event("2026-11-07", [[1, 100]], [[1, 60]]);
    const next = event("2026-11-14", [[1, 100]], [[1, 50]]);
    // Only the two KvK nights were read: 70 after the first, 55 after the second.
    const reads = [read("2026-11-07", [member(1, 70)]), read("2026-11-14", [member(1, 55)])];
    const [, before] = kvkOf([older, next], reads, ZONE, new Set(), SAT_EVENING).events;
    expect([before?.nowDay, before?.now, before?.days]).toEqual(["2026-11-07", 70, []]);
  });

  it('gives an older event with no read before the next event no "now", never the next one\'s (#1013)', () => {
    const older = event("2026-11-07", [[1, 100]], [[1, 60]]);
    const next = event("2026-11-14", [[1, 100]], [[1, 50]]);
    // Read on 6 Nov, before the first KvK, and on 14 Nov, after the second: 55 is the second KvK's.
    const reads = [read("2026-11-06", [member(1, 100)]), read("2026-11-14", [member(1, 55)])];
    const view = kvkOf([older, next], reads, ZONE, new Set(), SAT_EVENING);
    const [, before] = view.events;
    expect([before?.nowDay, before?.now, before?.days]).toEqual([null, null, []]);
    expect([before?.members, before?.before, before?.after]).toEqual([1, 100, 60]);
    // The page and the debrief (which passes this event alone) show the loss and the "now" as missing.
    const f = { t: WORKSPACE_DICTIONARIES.en, language: "en" } as const;
    const words = kvkWords(view, "2026-11-14", f, "23:30").events[1];
    expect(words?.line).toBe("KvK Sat, Nov 7 · lost 40% · recovery not known");
    expect(words?.might.at(-1)).toEqual({
      label: "No daily update before the next KvK",
      value: "—",
      share: null,
    });
    expect(words?.days).toEqual([]);
    const alone = kvkWords(
      { events: before ? [before] : [], waiting: null, readsFrom: null },
      null,
      f,
      "",
    );
    expect(alone.based[0]).toBe(
      "Last KvK, Sat, Nov 7: the alliance lost 40% of its might. No daily update came before the next KvK, so its recovery is not known.",
    );
  });

  // The server is at UTC−2: KvK Saturday's Start at 12:00 ST, its End at 16:15 ST, the daily read at 23:30 ST.
  const f = { t: WORKSPACE_DICTIONARIES.en, language: "en" } as const;
  const nightRead = (day: string, members: RosterMember[]): RosterRead => ({
    day,
    at: new Date(`${addDays(day, 1)}T01:30:00Z`),
    members,
  });
  const kvkOn = (day: string, before: number, after: number): EventMight => ({
    id: Date.parse(day),
    at: new Date(`${day}T14:00:00Z`),
    afterAt: new Date(`${day}T18:15:00Z`),
    before: new Map([[1, before]]),
    after: new Map([[1, after]]),
    tracker: { before: null, after: null },
  });
  // A daily read every night from KvK Saturday 14 to Friday 20.
  const reads = [14, 15, 16, 17, 18, 19, 20].map((d) => nightRead(`2026-11-${d}`, [member(1, 90)]));
  const events = [kvkOn("2026-11-14", 100, 80), kvkOn("2026-11-21", 90, 60)];

  it("on KvK day between the End and the 23:30 ST daily read, says today's KvK is recorded and waits for that read", () => {
    const kvk = kvkOf(events, reads, ZONE, new Set(), SAT_EVENING);

    expect(kvk.waiting).toEqual({ day: "2026-11-21", today: true });
    // Last week's KvK still shows below it.
    expect(kvk.events.map((e) => e.day)).toEqual(["2026-11-14"]);
    expect(kvkWords(kvk, "2026-11-20", f, "23:30").based).toEqual([
      "Today's KvK is recorded: its Start and End reads are in. Its cost and recovery show here after tonight's daily update at 23:30 ST.",
      "Last KvK, Sat, Nov 14: the alliance lost 20% of its might, and 50% of that is back.",
    ]);
  });

  it("when KvK night's daily read is missed, names the KvK's date the next day and waits for the next read", () => {
    // Sunday 22, 14:00 ST: Saturday's 23:30 ST read never came, so the newest read is still Friday's.
    const kvk = kvkOf(events, reads, ZONE, new Set(), new Date("2026-11-22T16:00:00Z"));

    expect(kvk.waiting).toEqual({ day: "2026-11-21", today: false });
    expect(kvkWords(kvk, "2026-11-20", f, "23:30").based[0]).toBe(
      "The KvK of Sat, Nov 21 is recorded: its Start and End reads are in. Its cost and recovery show here after the next daily update at 23:30 ST.",
    );
  });

  it("after the 23:30 ST daily read, shows today's KvK and no longer says it waits", () => {
    const night = [...reads, nightRead("2026-11-21", [member(1, 60)])];
    const kvk = kvkOf(events, night, ZONE, new Set(), new Date("2026-11-22T01:45:00Z"));

    expect(kvk.waiting).toBeNull();
    expect(kvk.events.map((e) => e.day)).toEqual(["2026-11-21", "2026-11-14"]);
    expect(kvkWords(kvk, "2026-11-21", f, "23:30").based).toEqual([
      "Last KvK, Sat, Nov 21: the alliance lost 33% of its might, and 0% of that is back.",
    ]);
  });

  it("draws each recovery day against 100 % or the highest day, with the 100 % tick, and a day that lost more below zero (D158)", () => {
    // KvK of Saturday 14 cost 20 (100 → 80); the nights after: 82 (10 % back), 104 (120 %), 78 (−10 %).
    const after = [
      nightRead("2026-11-14", [member(1, 80)]),
      nightRead("2026-11-15", [member(1, 82)]),
      nightRead("2026-11-16", [member(1, 104)]),
      nightRead("2026-11-17", [member(1, 78)]),
    ];
    const kvk = kvkOf([kvkOn("2026-11-14", 100, 80)], after, ZONE, new Set(), SAT_EVENING);
    const days = kvkWords(kvk, "2026-11-17", f, "23:30").events[0]?.days ?? [];

    expect(days.map((d) => d.value)).toEqual(["10%", "120%", "-10%"]);
    // The scale is 120 %, so 120 % fills the column and 100 % sits at five sixths of it on every day.
    expect(days.map((d) => d.share)).toEqual([0.1 / 1.2, 1, -0.1 / 1.2]);
    expect(days.map((d) => d.reference)).toEqual([1 / 1.2, 1 / 1.2, 1 / 1.2]);
  });

  it("with the reads starting after the last KvK, says when they start instead of claiming no KvK happened", () => {
    // The daily reads start on Tuesday 17; the KvK of Saturday 14 has both reads but no read covers it.
    const late = reads.filter((r) => r.day >= "2026-11-17");
    const kvk = kvkOf(events.slice(0, 1), late, ZONE, new Set(), new Date("2026-11-20T15:00:00Z"));

    expect(kvk).toEqual({ events: [], waiting: null, readsFrom: "2026-11-17" });
    expect(kvkWords(kvk, "2026-11-19", f, "23:30").based).toEqual([
      "This page's daily updates start on Tue, Nov 17, so earlier KvKs are not shown here. The next KvK shows here after the daily update at 23:30 ST on its day.",
    ]);
    // With no KvK at all, the line says none has both reads yet.
    expect(
      kvkWords(kvkOf([], late, ZONE, new Set(), SAT_EVENING), "2026-11-20", f, "23:30").based,
    ).toEqual([
      "No KvK in these weeks has both a Start and an End read yet. This fills in after the next one.",
    ]);
  });

  it("leaves an Origin of the Curse out: the newest event shown is the KvK before it (#806)", () => {
    const kvk = event("2026-11-28", [[1, 100]], [[1, 60]]);
    const ooc = event("2026-12-05", [[1, 90]], [[1, 50]]);
    const later = [read("2026-11-29", [member(1, 70)]), read("2026-12-06", [member(1, 80)])];

    const view = kvkOf([kvk, ooc], later, ZONE, new Set(), new Date("2026-12-06T15:00:00Z"));

    expect(view.events.map((e) => e.day)).toEqual(["2026-11-28"]);
    expect(view.waiting).toBeNull();
  });
});

describe("squads seen (issue 489)", () => {
  it("counts squads seen per member with 3 or more as one row, how fresh each is, and strongest-squad groups", () => {
    const now = new Date("2026-11-21T12:00:00Z");
    const ago = (h: number) => new Date(now.getTime() - h * 3_600_000);
    const s = (uid: number, squad: number, power: number, seenAt: Date | null): SquadSighting => ({
      uid,
      squad,
      power,
      seenAt,
    });
    const sightings = [
      ...[1, 2, 3, 4].map((n) => s(1, n, 18_000_000 - n, ago(2))),
      s(2, 1, 9_000_000, ago(30)),
      s(2, 3, 4_000_000, ago(100)),
      s(3, 1, 20_000_000, null),
      s(5, 2, 6_000_000, ago(200)),
      // A former member's squads are not counted.
      s(9, 1, 50_000_000, ago(1)),
    ];

    const c = squadsCoverageOf([1, 2, 3, 4, 5], sightings, now);

    expect(c).toMatchObject({
      members: 5,
      counts: [2, 1, 1],
      none: 1,
      fresh: [1, 1, 1],
      noTime: 1,
    });
    // Four equal groups by strongest squad, the highest first: 20M, 18M, 9M and 6M.
    expect(c.bands.map((b) => [b.low, b.high, b.n])).toEqual([
      [20_000_000, 20_000_000, 1],
      [17_999_999, 17_999_999, 1],
      [9_000_000, 9_000_000, 1],
      [6_000_000, 6_000_000, 1],
    ]);
  });
});

describe("Raid Shield history (issue 489)", () => {
  it("shows the last 8 Fridays, and a check with no reading as no reading, never 0 %", () => {
    // Friday 2026-11-20 22:00 ST: that night's window (23:00 ST) has not opened, so last week leads.
    expect(shieldFridays("2026-11-20", new Date("2026-11-21T00:00:00Z"), ZONE)).toEqual([
      "2026-11-13",
      "2026-11-06",
      "2026-10-30",
      "2026-10-23",
      "2026-10-16",
      "2026-10-09",
      "2026-10-02",
      "2026-09-25",
    ]);
    const fridays = shieldFridays("2026-11-21", new Date("2026-11-21T14:00:00Z"), ZONE);
    expect(fridays.slice(0, 2)).toEqual(["2026-11-20", "2026-11-13"]);

    const weeks = shieldWeeksOf(fridays.slice(0, 3), [
      // This week: both checks, 2 of 40 not read in the morning.
      { day: "2026-11-20", pass: "night", roster: 40, read: 40, seen: 16, running: false },
      { day: "2026-11-20", pass: "morning", roster: 40, read: 38, seen: 35, running: false },
      // Last week: the night check read 15 of 40; its morning finished and read nobody.
      { day: "2026-11-13", pass: "night", roster: 40, read: 15, seen: 12, running: false },
      { day: "2026-11-13", pass: "morning", roster: 40, read: 0, seen: 0, running: false },
    ]);
    expect(weeks.map((w) => [w.friday, !!w.night, !!w.morning])).toEqual([
      ["2026-11-20", true, true],
      ["2026-11-13", true, false],
      ["2026-11-06", false, false],
    ]);

    const f = { t: WORKSPACE_DICTIONARIES.en, language: "en" } as const;
    const words = shieldWords(weeks, f);
    expect(words.headline).toBe(
      "Last raid, Sat, Nov 21: 92% seen with a shield at the morning check (night check: 40%).",
    );
    expect(words.weeks[0]?.rows.map((r) => [r.label, r.value, r.note])).toEqual([
      ["Night check", "40%", "16 seen of 40 read"],
      ["Morning check", "92%", "35 seen of 38 read · 2 not read"],
    ]);
    // 25 not read against 15 read: a partial reading.
    expect(words.weeks[1]?.rows.map((r) => [r.label, r.value, r.note])).toEqual([
      ["Night check · partial reading", "80%", "12 seen of 15 read · 25 not read"],
      ["Morning check", "—", "no reading"],
    ]);
    expect(words.weeks[2]?.rows).toEqual([]);
    expect(shieldWords(weeks.slice(2), f).headline).toBe(
      "No Raid Shield check has a reading in the last 8 weeks. This fills in after the next night check, on Friday from 23:30 ST.",
    );

    // A morning check still running is under way, with no share yet, even before its first answer.
    const running = shieldWeeksOf(
      ["2026-11-20"],
      [
        { day: "2026-11-20", pass: "night", roster: 40, read: 40, seen: 16, running: false },
        { day: "2026-11-20", pass: "morning", roster: 40, read: 0, seen: 0, running: true },
      ],
    );
    const live = shieldWords(running, f);
    expect(live.headline).toBe(
      "Last raid, Sat, Nov 21: the morning check is under way (night check: 40%).",
    );
    expect(live.weeks[0]?.rows[1]).toMatchObject({ value: "under way", share: null });
  });
});
