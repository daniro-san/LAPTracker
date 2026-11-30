import { describe, expect, it } from "vitest";

import { suggest, type Candidate, type Role } from "./caravan-suggest";

/** The caravan being filled: Monday 2026-11-23, week key "1:2026-11-23", no KvK in reach. */
const caravan = {
  key: "1:2026-11-23",
  day: "2026-11-23",
  seated: [] as number[],
  standby: [] as number[],
  kvk: null as string | null,
};
const member = (uid: number, active: number | null, more: Partial<Candidate> = {}): Candidate => ({
  uid,
  name: `P${uid}`,
  active,
  tech: null,
  coins: null,
  lost: null,
  usual: null,
  away: false,
  ...more,
});
const role = (uid: number, day: string, key = `2:${day}`): Role => ({ uid, day, key });
const uids = (list: { uid: number }[]) => list.map((s) => s.uid);

describe("caravan suggestions (issues 354, 1059)", () => {
  it("leaves out the away, a role in the last 7 days and the seated; who waited longest comes first", () => {
    const members = [member(1, 80, { away: true }), member(2, 80), member(3, 80), member(4, 80)];
    const roles = [
      role(2, "2026-11-16"), // 7 days before: left out
      role(3, "2026-11-15"), // 8 days before: suggested, after a member with no role yet
      role(4, "2026-11-23", caravan.key), // this caravan's own seat
    ];
    const got = suggest([...members, member(5, 80)], roles, { ...caravan, seated: [4] }, "second");
    expect(uids(got)).toEqual([5, 3]);
    expect(got[1]?.reasons).toEqual([{ kind: "quests" }, { kind: "wait", days: 8 }]);
  });

  it("compares each signal as a percentile, so one huge figure does not outweigh the rest", () => {
    const members = [
      member(1, 1000, { tech: 0, coins: 0 }),
      member(2, 900, { tech: 50, coins: 50 }),
      member(3, 10, { tech: 5, coins: 5 }),
    ];
    const got = suggest(members, [], caravan, "second");
    expect(uids(got)).toEqual([2, 1, 3]);
    expect(got[0]?.reasons).toEqual([{ kind: "quests" }, { kind: "tech" }]);
  });

  it("skips a missing signal: never counted as zero, never a reason", () => {
    // Counted as zero, 1's missing tech and coins would put 2 first.
    const members = [
      member(1, 100),
      member(2, 90, { tech: 10, coins: 10 }),
      member(3, 10, { tech: 5, coins: 5 }),
    ];
    const got = suggest(members, [], caravan, "second");
    expect(uids(got)).toEqual([1, 2, 3]);
    expect(got[0]?.reasons.map((r) => r.kind)).toEqual(["quests", "wait"]);
  });

  it("weighs might lost at a KvK more for the Coachman, and only in the 7 days after it", () => {
    const members = [member(1, 50, { lost: 100 }), member(2, 60, { lost: 0 })];
    const after = { ...caravan, kvk: "2026-11-21" };
    const coach = suggest(members, [], after, "coach");
    expect(uids(coach)).toEqual([1, 2]);
    expect(coach[0]?.reasons[0]).toEqual({ kind: "lost" });
    expect(uids(suggest(members, [], after, "second"))).toEqual([2, 1]);
    const late = suggest(members, [], { ...caravan, kvk: "2026-11-14" }, "coach");
    expect(uids(late)).toEqual([2, 1]);
    expect(late.flatMap((s) => s.reasons).some((r) => r.kind === "lost")).toBe(false);
  });

  it("suggests two standby, usual hours first, never someone seated or already on standby", () => {
    const members = [
      member(1, 10, { usual: true }),
      member(2, 90, { usual: null }),
      member(3, 80, { usual: false }),
      member(4, 100, { usual: true }),
      member(5, 100, { usual: true }),
    ];
    const got = suggest(members, [], { ...caravan, seated: [4], standby: [5] }, "standby");
    expect(uids(got)).toEqual([1, 2]);
    expect(got[0]?.reasons[0]).toEqual({ kind: "usual" });
    expect(got[1]?.reasons[0]).toEqual({ kind: "quests" });
  });
});
