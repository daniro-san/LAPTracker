import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";
import type { Ranks } from "@/lib/queries";

import {
  comparisonRows,
  emptyLine,
  formerlyOf,
  nextUpdateAt,
  nextUpdateFrom,
  withSinceLast,
  type Snap,
} from "./event-rows";

const cell = (unionId: number, tag: string, power: number, failed = false) => ({
  unionId,
  tag,
  name: tag,
  totalPower: failed ? null : power,
  totalKills: failed ? null : 1,
  memberCount: failed ? null : 1,
  isFresh: !failed,
  failed,
});

const snap = (phase: "before" | "after", alliances: ReturnType<typeof cell>[]) =>
  ({ phase, alliances }) as unknown as Snap;

/** `kills`: what the members who joined came in with and what those who left took (RosterChange). */
const killsRow = (
  before: number,
  after: number,
  left: number,
  kills = { joined: 0, left: 0 },
  joined = 0,
) => {
  const at = (phase: "before" | "after", total: number) =>
    snap(phase, [{ ...cell(1, "OGs", 10), totalKills: total }]);
  const rows = comparisonRows(
    [at("before", before), at("after", after)],
    new Map([[1, { joined, left, kills, power: { joined: 0, left: 0 } }]]),
    new Map(),
    new Map(),
    en,
  );
  return rows[0]?.metrics.find((m) => m.label === "Kills");
};

describe("member mark", () => {
  it("marks a falling Kills total only when members left", () => {
    expect(killsRow(100, 80, 2)?.memberMark).toBe(true);
    expect(killsRow(100, 80, 0)?.memberMark).toBe(false);
    expect(killsRow(100, 120, 2)?.memberMark).toBe(false);
  });

  it("keeps the total and gives the split when members who joined or left moved it (D69 amendment)", () => {
    // +6,100 in all: 5,340 came in with 3 who joined, 1,680 went with 1 who left.
    const m = killsRow(10_000, 16_100, 1, { joined: 5_340, left: 1_680 }, 3);
    expect(m?.delta).toBe(6_100);
    expect(m?.memberMark).toBeUndefined();
    expect(m?.split).toEqual({ joined: { n: 3, value: 5_340 }, left: { n: 1, value: 1_680 } });
  });
});

describe("comparisonRows", () => {
  it("gives an alliance whose after fetch failed no rank and puts it after the ranked ones (07c S8)", () => {
    // Event 1 of the seed: IMPA (#12 before) fails after; PSY moves 13 → 12.
    const ranks = new Map<number, Partial<Record<"before" | "after", Ranks>>>([
      [1, { before: { might: 12, kills: 12 } }],
      [2, { before: { might: 13, kills: 13 }, after: { might: 12, kills: 12 } }],
    ]);
    const rows = comparisonRows(
      [
        snap("before", [cell(1, "IMPA", 20), cell(2, "PSY", 10)]),
        snap("after", [cell(1, "IMPA", 0, true), cell(2, "PSY", 11)]),
      ],
      new Map(),
      new Map(),
      ranks,
      en,
    );
    expect(rows.map((r) => [r.tag, r.rank])).toEqual([
      ["PSY", 12],
      ["IMPA", null],
    ]);
    expect(rows[1]?.ranks.might.before).toBe(12);
  });

  it("orders rows without a rank by might, biggest first, then by tag (panel PD-3)", () => {
    // Start only, so nothing is ranked yet; BBB was not read.
    const rows = comparisonRows(
      [
        snap("before", [
          cell(1, "AAA", 10),
          cell(2, "BBB", 0, true),
          cell(3, "ZZZ", 30),
          cell(4, "MMM", 30),
        ]),
      ],
      new Map(),
      new Map(),
      new Map(),
      en,
    );
    expect(rows.map((r) => r.tag)).toEqual(["MMM", "ZZZ", "AAA", "BBB"]);
  });
});

describe("nextUpdateFrom", () => {
  const afterAt = new Date("2026-10-31T17:00:00Z");
  const early = new Date("2026-10-31T14:00:00Z");

  it("skips the event's own End once a run of it stopped: the tick never runs it again", () => {
    expect(nextUpdateFrom({ afterAt, endRun: { phase: "after" } }, early)).toEqual(afterAt);
    const late = new Date("2026-10-31T18:00:00Z");
    expect(nextUpdateFrom({ afterAt, endRun: { phase: "after" } }, late)).toEqual(late);
  });

  it("is now while no run of the End began", () => {
    expect(nextUpdateFrom({ afterAt }, early)).toEqual(early);
  });
});

describe("nextUpdateAt", () => {
  const at = (iso: string) => new Date(iso);
  const event = { beforeAt: at("2026-10-31T12:00:00Z"), afterAt: at("2026-10-31T16:00:00Z") };
  const scheduled = { beforeAt: at("2026-11-07T12:00:00Z"), afterAt: at("2026-11-07T16:00:00Z") };

  it("names this event's next snapshot while it is still ahead", () => {
    expect(nextUpdateAt(["before"], event, scheduled, at("2026-10-31T13:00:00Z"))).toEqual(
      event.afterAt,
    );
  });

  it("names the schedule's next snapshot once this event's snapshots have run or are past", () => {
    expect(nextUpdateAt(["before", "after"], event, scheduled, at("2026-11-02T00:00:00Z"))).toEqual(
      scheduled.beforeAt,
    );
    expect(nextUpdateAt([], event, scheduled, at("2026-11-02T00:00:00Z"))).toEqual(
      scheduled.beforeAt,
    );
  });
});

describe("withSinceLast", () => {
  const metric = (value: number) => ({ label: "x", value, delta: 0 });
  const now = [metric(2_000_000), metric(500), metric(1)];

  it("adds the change since the previous event when Might or Members moved by a quarter or more (issue 473)", () => {
    const lines = withSinceLast(
      now,
      { power: 9_000_000, kills: 500, members: 93 },
      true,
      "since Nov 7",
    );
    expect(lines.map((m) => m.vs)).toEqual([
      { label: "since Nov 7", delta: -7_000_000, base: 9_000_000 },
      { label: "since Nov 7", delta: 0, base: 500 },
      { label: "since Nov 7", delta: -92, base: 93 },
    ]);
  });

  it("adds nothing for a small change, a stale row or an alliance the previous event did not read", () => {
    const close = { power: 2_100_000, kills: 400, members: 4 };
    expect(withSinceLast(now, close, true, "since").some((m) => m.vs)).toBe(false);
    expect(withSinceLast(now, { ...close, members: 93 }, false, "since")).toBe(now);
    expect(withSinceLast(now, undefined, true, "since")).toBe(now);
  });
});

describe("emptyLine", () => {
  it("tells a manual round with snapshots but no rows that the admin runs it again, never that the kettle is on", () => {
    expect(emptyLine(true, 1, en)).toBe(
      "The run produced nothing. The admin runs it again by hand.",
    );
    expect(emptyLine(true, 0, en)).toContain("has not been run yet");
    expect(emptyLine(false, 1, en)).toContain("kettle");
  });
});

describe("formerlyOf", () => {
  const at = (day: number) => new Date(Date.UTC(2026, 9, day));
  const entry = (tag: string, name: string, day: number) => ({
    tag,
    name,
    firstSeen: at(day),
    lastSeen: at(day + 1),
  });
  const history = [entry("A", "One", 1), entry("B", "Two", 10), entry("C", "Three", 20)];

  it("returns the newest name before the one the row shows, and null for the first name", () => {
    expect(formerlyOf(history, "C", "Three")?.name).toBe("Two");
    expect(formerlyOf(history, "B", "Two")?.name).toBe("One");
    expect(formerlyOf(history, "A", "One")).toBeNull();
    expect(formerlyOf(undefined, "A", "One")).toBeNull();
  });
});
