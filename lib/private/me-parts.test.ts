import { describe, expect, it } from "vitest";

import type { OwnDay } from "../repo/me";
import { zonedInstant } from "./calendar-time";
import { endOf } from "./calendar-words";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { nameMatches } from "./me-link";
import { lastKvkLine, neededLines, recoveryLine, seriesOf, weekCard } from "./me-parts";
import { reportSummary, type OwnReports } from "./self-report";

const t = WORKSPACE_DICTIONARIES.en;
const f = {
  compact: (n: number) => `${n}`,
  number: (n: number) => `${n}`,
  date: (day: string) => day,
  weekday: (day: string) => day.slice(8),
  dayOfMonth: (day: string) => String(Number(day.slice(8))),
  language: "en",
};

const day = (d: string, active: unknown, power: number | null = 1000, listed = true): OwnDay => ({
  day: d,
  listed,
  name: listed ? "Ana Invented" : null,
  power,
  kills: 5,
  at: null,
  daily: listed ? { active, daily_honor: active, daily_tech: active } : null,
});

describe("a member's own week (D142)", () => {
  it("says none, no data and no daily update yet apart, and puts their own last week beside it", () => {
    // Today is Thursday 2026-11-05; the newest read is Wednesday's. `active` is the running total since
    // Monday's reset (#739): 300 and 500 last Monday and Tuesday; 600, none and 400 this week.
    const days = [
      day("2026-10-26", 300),
      day("2026-10-27", 800),
      day("2026-11-02", 600),
      day("2026-11-03", 600),
      day("2026-11-04", 1000),
    ];
    const card = weekCard(days, "2026-11-05", t, f);
    const quests = card?.rows.find((r) => r.metric === "quests");
    expect(quests?.bars.map((b) => b.value)).toEqual(["600", "none", "400", "", "", "", ""]);
    expect(quests?.bars[3]?.said).toBe("2026-11-05: no daily update yet");
    // Owner, 2026-11-22 (#663): "none" counts as 0 and is named; days still to come never count.
    expect(quests?.average).toBe("This week: Average 333 · 3 days, of which 1 none");
    // Issue 914: the readout opens on Wednesday, the newest day with a read, not on an empty Sunday.
    expect(card?.initial).toBe(2);
    expect(quests?.last).toBe("Last week: Average 400 · 2 days");
    expect(weekCard([], "2026-11-05", t, f)).toBeNull();
    // Only "none" so far: said as such, never "Average 0"; last week stays a plain line, never a target.
    const early = weekCard([day("2026-10-26", 500), day("2026-11-02", null)], "2026-11-02", t, f);
    expect(early?.rows[0]).toMatchObject({
      average: "This week: None on 1 day",
      last: "Last week: Average 500 · 1 day",
    });
    // A day with no daily update is no average at all, not a "none".
    const noUpdate = { ...day("2026-11-02", 500), daily: null };
    const quiet = [day("2026-10-26", null), day("2026-10-27", null), noUpdate];

    expect(weekCard(quiet, "2026-11-02", t, f)?.rows[0]).toMatchObject({
      average: "This week: no average yet",
      last: "Last week: None on all 2 days",
    });
    expect(weekCard([day("2026-11-02", 500)], "2026-11-02", t, f)?.rows[0]?.last).toBe(
      "Last week: no average",
    );
  });

  it("draws might over the chosen 30 or 7 days, and the recovery since KvK against their own might before it", () => {
    const days = [day("2026-10-01", 1, 500), day("2026-11-02", 1, 900), day("2026-11-04", 1, 920)];
    // The read of 2026-10-01 is outside the 30 days.
    expect(seriesOf(days, "power", t, f, 30)).toMatchObject({
      line: "Might 920 · +20 since 2026-11-02",
      points: [{ day: "2026-11-02" }, { day: "2026-11-04" }],
    });
    // Issue 914: the 7 days chip keeps the player page's window, the 7 days before the newest read.
    const week = [day("2026-10-27", 1, 800), day("2026-10-28", 1, 850), ...days.slice(1)];
    expect(seriesOf(week, "power", t, f, 7)?.line).toBe("Might 920 · +70 since 2026-10-28");
    expect(recoveryLine(days, { day: "2026-10-31", power: 1000 }, t, f.date)).toBe(
      "Back to 92% of your might before KvK (2026-10-31).",
    );
    // A KvK after the newest read says nothing yet.
    expect(recoveryLine(days, { day: "2026-11-04", power: 1000 }, t, f.date)).toBeNull();
  });

  it("lists their team, seat and marks, the soonest first, each mark as a record with its times", () => {
    const asked: string[] = [];
    const lines = neededLines(
      {
        team: "B",
        seats: [{ movedTo: null, planned: "2026-10-29", minute: 840, coach: true, second: null }],
        marks: [
          {
            kind: "shield",
            variant: null,
            day: "2026-11-02",
            minute: null,
            part: "wall",
            mark: "yes",
          },
        ],
      },
      "2026-11-02",
      t,
      (d) => d,
      (kind, day, minute) => {
        asked.push(`${kind} ${day} ${minute}`);
        return { at: 1, end: 2 };
      },
      { now: Date.parse("2026-11-01T14:00:00Z"), zone: "Etc/GMT+2" }, // Sun 12:00 ST
    );
    expect(lines).toEqual([
      { line: "Elixir Scramble this week: Team B", when: null },
      { line: "Raid prep, 2026-11-02 · your mark: “Squads off the wall”", when: { at: 1, end: 2 } },
      { line: "Alliance Caravan, 2026-11-05: you are the Coachman.", when: { at: 1, end: 2 } },
    ]);
    // The Raid prep, dated Monday with no time, counts from its week's raid: KvK Saturday at 12:00 ST.
    expect(asked).toEqual(["caravan 2026-11-05 840", "shield 2026-11-07 720"]);
  });

  it("says a caravan standby like a seat (issue 1059)", () => {
    const seat = { movedTo: null, planned: "2026-10-29", minute: 840, coach: false, second: null };
    const lines = neededLines(
      { team: null, seats: [seat], marks: [] },
      "2026-11-02",
      t,
      (d) => d,
      () => ({ at: 1, end: 2 }),
      { now: Date.parse("2026-11-01T14:00:00Z"), zone: "Etc/GMT+2" },
    );
    expect(lines.map((l) => l.line)).toEqual([
      "Alliance Caravan, 2026-11-05: you are on standby, ready to step in for a seat.",
    ]);
  });

  // KvK Saturday 2026-11-21: the raid at the reset (00:00 ST), KvK at 12:00 ST, its End read at 16:15 ST.
  const SERVER = "Etc/GMT+2";
  const noMarks = (
    now: number,
    call: { kind?: string; day?: string; minute?: number | null } = {},
  ) =>
    neededLines(
      {
        team: null,
        seats: [],
        marks: (["main", "wall"] as const).map((part) => ({
          kind: call.kind ?? "shield",
          variant: null,
          day: call.day ?? "2026-11-21",
          minute: call.minute === undefined ? 12 * 60 : call.minute,
          part,
          mark: "no",
        })),
      },
      "2026-11-16",
      t,
      (d) => d,
      (kind, day, minute) => {
        const end = endOf(kind, day, minute, SERVER, "16:15");
        return { at: minute === null ? end : zonedInstant(day, minute, SERVER), end };
      },
      { now, zone: SERVER },
    );
  const steps = (now: number, call?: Parameters<typeof noMarks>[1]) =>
    noMarks(now, call).map((l) => l.step);

  it("tells a member marked ✗ on Raid prep what to do next, before the reset and then before KvK (D137)", () => {
    const friday = noMarks(Date.parse("2026-11-20T02:00:00Z")); // Fri 00:00 ST, the raid's eve
    expect(friday).toEqual(noMarks(Date.parse("2026-11-21T01:00:00Z"))); // Fri 23:00 ST
    expect(friday.map((l) => [l.line, l.step])).toEqual([
      [
        "Raid prep, 2026-11-21 · your mark: “No shield”",
        "Next step: turn on your shield before the reset (00:00 ST).",
      ],
      [
        "Raid prep, 2026-11-21 · your mark: “On the wall”",
        "Next step: take your squads off the wall before the reset (00:00 ST).",
      ],
    ]);
    const morning = noMarks(Date.parse("2026-11-21T12:30:00Z")); // Sat 10:30 ST
    expect(morning.map((l) => l.step)).toEqual([
      "Next step: turn on your shield before KvK starts at 12:00 ST.",
      "Next step: take your squads off the wall before KvK starts at 12:00 ST.",
    ]);
  });

  it("keeps only the neutral record of a Raid prep ✗ before the raid's eve and once KvK has started", () => {
    for (const now of [
      Date.parse("2026-11-20T01:00:00Z"), // Thu 23:00 ST: "the reset" would not be tonight's
      Date.parse("2026-11-21T17:00:00Z"), // Sat 15:00 ST
      Date.parse("2026-11-21T19:00:00Z"), // Sat 17:00 ST
    ]) {
      const lines = noMarks(now);
      expect(lines.map((l) => l.line)).toEqual([
        "Raid prep, 2026-11-21 · your mark: “No shield”",
        "Raid prep, 2026-11-21 · your mark: “On the wall”",
      ]);
      expect(lines.map((l) => l.step)).toEqual([undefined, undefined]);
    }
  });

  it("switches to the KvK step exactly at the reset and drops it exactly at KvK's start", () => {
    expect(steps(Date.parse("2026-11-21T02:00:00Z"))).toEqual([
      // Sat 00:00 ST, the reset
      "Next step: turn on your shield before KvK starts at 12:00 ST.",
      "Next step: take your squads off the wall before KvK starts at 12:00 ST.",
    ]);
    expect(steps(Date.parse("2026-11-21T14:00:00Z"))).toEqual([undefined, undefined]); // Sat 12:00 ST
  });

  it("gives a ✗ on another roll call no next step: it is the member's own answer (D75)", () => {
    const friday = Date.parse("2026-11-21T01:00:00Z"); // Fri 23:00 ST, the raid's eve
    for (const kind of ["raid", "elixir", "cheese"])
      expect(steps(friday, { kind, minute: 20 * 60 })).toEqual([undefined, undefined]);
  });

  it("counts a Raid prep added on another day of the week from that week's raid, as Raid prep's page does", () => {
    const reset = "Next step: turn on your shield before the reset (00:00 ST).";
    // Added by hand, with no time, on the game week's Friday and on its Wednesday.
    for (const day of ["2026-11-20", "2026-11-18"]) {
      expect(steps(Date.parse("2026-11-21T01:00:00Z"), { day, minute: null })[0]).toBe(reset); // Fri 23:00 ST
      expect(steps(Date.parse("2026-11-21T12:30:00Z"), { day, minute: null })[0]).toBe(
        "Next step: turn on your shield before KvK starts at 12:00 ST.", // Sat 10:30 ST
      );
    }
  });

  it("starts a Raid prep with no time of its own at KvK's start and ends it at the End read, not straight to Ended", () => {
    const [line] = noMarks(Date.parse("2026-11-21T17:00:00Z"), { minute: null }); // Sat 15:00 ST
    expect(line?.when).toEqual({
      at: Date.parse("2026-11-21T14:00:00Z"), // Sat 12:00 ST
      end: Date.parse("2026-11-21T18:15:00Z"), // Sat 16:15 ST
    });
  });
});

describe("“Tell your officers” in one line (issue 914)", () => {
  const sent = (value: unknown, at: string) => ({ version: 1, value, at, seen: false });
  const none = { adTech: null, timeZone: null, languages: null };
  const versions = { adTech: 1, timeZone: 1, languages: 1 };

  it("names what they sent and not took back, with the newest send's day; else nothing sent", () => {
    const reports: OwnReports = {
      ...none,
      timeZone: sent("Europe/London", "2026-11-18T10:00:00Z"),
      languages: sent(["pt"], "2026-11-20T10:00:00Z"),
      adTech: sent(null, "2026-11-21T10:00:00Z"),
      versions,
    };
    const date = (at: Date) => at.toISOString().slice(0, 10);
    expect(reportSummary(reports, t, "en", date)).toBe(
      "Sent: time zone and languages · last on 2026-11-21",
    );
    expect(reportSummary({ ...none, versions }, t, "en", date)).toBe("Nothing sent yet.");
  });
});

describe("the officer's name hint (D142)", () => {
  const roster = [
    { uid: 1, name: "Wren", rank: null, might: null },
    { uid: 2, name: "Wren•Fearne", rank: null, might: null },
    { uid: 3, name: "Fennel•Fearne", rank: null, might: null },
  ];
  it("says the name matches only on the matcher's one match by current name", () => {
    expect(nameMatches("wren", 1, roster)).toBe(true);
    expect(nameMatches("Wren", 2, roster)).toBe(false);
    // A part of a joined name (D74's segment match) is no match.
    expect(nameMatches("Fennel", 3, roster)).toBe(false);
    expect(nameMatches(null, 1, roster)).toBe(false);
  });
});

describe("the member's own last KvK line (issues 793, 1035)", () => {
  const words = { ...f, signed: (n: number) => (n > 0 ? `+${n}` : `−${-n}`) };
  const line = (kills: number | null, might: number | null) =>
    lastKvkLine({ day: "2026-10-31", kills, might }, t, words);

  it("thanks only for a known gain above 0, and shows their own kills and might change", () => {
    expect(line(800, -300)).toEqual({
      thanks: "Thanks for the kills you gained.",
      line: "Your last KvK (2026-10-31): kills gained 800, might change −300.",
    });
    expect(line(0, 50).thanks).toBeNull();
  });

  it("says an unknown figure is not known, never 0", () => {
    expect(line(null, null)).toEqual({
      thanks: null,
      line: "Your last KvK (2026-10-31): kills gained not known, might change not known.",
    });
  });
});
