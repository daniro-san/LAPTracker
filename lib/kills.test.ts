// Kills gained (D173): whose kills count, one test per example of issue 929's spec. Times are minutes. The
// generated histories are in lib/kills-properties.test.ts.
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import type { KillsRow } from "./kills";
import {
  answerTo,
  asReference,
  between,
  BLUE,
  BOTH,
  every15,
  member,
  of,
  reading,
  RED,
  referenceCases,
  row,
  slot,
  historyOf,
  type Listed,
} from "./kills.test-helpers";

describe("killsBetween: whose kills count", () => {
  it("counts members at both readings only, and the split explains the rest of the total's change", () => {
    const readings = every15(
      [{ 1: 1000, 2: 500, 3: null, 4: 800 }],
      [{ 1: 1400, 2: 500, 3: 60, 5: 9000 }],
    );
    const red = of(between(readings, [RED], slot(0), slot(1)), RED);
    expect(red).toMatchObject({ gain: 400, counted: 2, unresolved: 1, most: 460, joined: 1 });
    expect(red).toMatchObject({ left: 1, gainers: 1, top5: 400 });
    expect(red.split).toEqual({
      gained: 400,
      joined: 1,
      joinedKills: 9000,
      left: 1,
      leftKills: 800,
      other: 60,
    });
  });

  it("keeps a gain unknown while kills are missing, and lets it widen another alliance's place", () => {
    const readings = every15(
      [{ 1: 5 }, null],
      [{ 1: null }, { 2: 0 }],
      [{ 1: null }, { 2: 1 }],
      [{ 1: 9 }, null],
    );
    const result = between(readings, BOTH, slot(1), slot(2));
    expect(of(result, RED)).toMatchObject({ gain: null, most: 4, place: null });
    expect(of(result, BLUE)).toMatchObject({ gain: 1, place: [1, 2] });
  });

  it("gives both alliances the same range when an unknown gain could put either first", () => {
    const readings = every15([{ 1: 0, 3: 5 }, { 2: 0 }], [{ 1: 1, 3: null }, { 2: 2 }]);
    const result = between(readings, BOTH, slot(0), slot(1));
    expect([of(result, RED).place, of(result, BLUE).place]).toEqual([
      [1, 2],
      [1, 2],
    ]);
  });

  it("doesn't let one small new account hide who gained the most", () => {
    const readings = every15([{ 1: 0, 9: null }, { 2: 0 }], [{ 1: 1, 9: 1 }, { 2: 50 }]);
    expect(of(between(readings, BOTH, slot(0), slot(1)), BLUE).place).toEqual([1, 1]);
  });

  it("counts someone in two lists nowhere, and keeps everyone else's figures and places", () => {
    const readings = every15(
      [{ 1: 0, 9: 7 }, { 2: 0 }],
      [
        { 1: 1, 9: 7 },
        { 2: 50, 9: 7 },
      ],
    );
    const result = between(readings, BOTH, slot(0), slot(1));
    expect(member(result, 9)).toMatchObject({ status: "two_lists", gain: null, most: 0 });
    expect(member(result, 9).to).toEqual([RED, BLUE]);
    expect([of(result, RED).place, of(result, BLUE).place]).toEqual([
      [2, 2],
      [1, 1],
    ]);
  });

  it("doesn't use a value that a later one contradicts, even when later kills look normal again", () => {
    const start: Listed = { 2: 0 };
    const readings = every15([{ 1: 1 }, start], [{ 1: 9 }, { 2: 7 }], [{ 1: 2 }, { 2: 7 }]);
    const atNine = between(readings, BOTH, slot(0), slot(1));
    expect(member(atNine, 1)).toMatchObject({ status: "fell", gain: null });
    expect(of(atNine, RED).gain).toBeNull();
    expect(of(atNine, BLUE).place).toEqual([1, 2]);
    const later = [...readings, reading(slot(3), [row(RED, 45, { 1: 10 })])];
    expect(member(between(later, [RED], slot(0), slot(3)), 1)).toMatchObject({
      status: "counted",
      gain: 9,
    });
  });

  it("sees a fall across two alliances", () => {
    const readings = every15([{ 1: 100 }, { 2: 0 }], [[], { 1: 90, 2: 0 }]);
    expect(member(between(readings, BOTH, slot(0), slot(1)), 1).status).toBe("fell");
  });

  it("marks someone who switched, with their own gain, and keeps them out of every total", () => {
    const readings = every15([{ 1: 0, 7: 2000 }, { 2: 0 }], [{ 1: 5 }, { 2: 6, 7: 2700 }]);
    const result = between(readings, BOTH, slot(0), slot(1));
    expect(member(result, 7)).toMatchObject({ status: "switched", gain: 700, place: [1, 1] });
    expect([of(result, RED).gain, of(result, BLUE).gain, result.server.gain]).toEqual([5, 6, 11]);
  });

  it("calls kills never sent in the window apart from kills missing at one reading", () => {
    const readings = every15([{ 1: 0, 8: null }], [{ 1: 3, 8: null }]);
    const result = between(readings, [RED], slot(0), slot(1));
    expect(member(result, 8)).toMatchObject({ status: "never", most: null, place: null });
    expect(of(result, RED)).toMatchObject({ never: 1, unresolved: 0, place: [1, 1] });
  });

  it("calculates each window alone, and refuses a range across two windows or backwards", () => {
    const one = [
      reading("start", [row(RED, 0, { 1: 100 })]),
      reading("w1-end", [row(RED, 15, { 1: 180 })]),
    ];
    const two = [
      reading("w2-start", [row(RED, 700, { 1: 300 })], 2),
      reading("end", [row(RED, 715, { 1: 350 })], 2),
    ];
    expect(between(one, [RED], "start", "w1-end").server.gain).toBe(80);
    expect(between(two, [RED], "w2-start", "end").server.gain).toBe(50);
    expect(() => between([...one, ...two], [RED], "start", "end")).toThrow(RangeError);
    expect(() => between(one, [RED], "w1-end", "start")).toThrow(RangeError);
    expect(() => between(one, [RED], "start", "start")).toThrow(RangeError);
  });

  it("ignores alliances the event doesn't expect, whatever rows exist", () => {
    const readings = every15([{ 1: 0 }, null, { 7: 10 }], [{ 1: 3 }, null, { 1: 3, 7: 90 }]);
    const result = between(readings, [RED], slot(0), slot(1));
    expect(result.members.map((m) => [m.uid, m.status])).toEqual([[1, "counted"]]);
    expect(result.server).toEqual({ gain: 3, alliances: 1, expected: 1 });
  });

  it("gives each member's might change over the same two readings, never 0 for an unknown one (issue 920)", () => {
    // 1 was hit and fought back; 2 has no might at the End; 3 is listed twice at the End.
    const withMight = (r: KillsRow, m: Record<number, number | null>): KillsRow => ({
      ...r,
      members: r.members.map((x) => ({ ...x, might: m[x.uid] ?? null })),
    });
    const readings = [
      reading(slot(0), [
        withMight(row(RED, 0, { 1: 100, 2: 50, 3: 10 }), { 1: 9_000_000, 2: 400, 3: 70 }),
        withMight(row(BLUE, 0, { 4: 0 }), { 4: 5 }),
      ]),
      reading(slot(1), [
        withMight(row(RED, 15, { 1: 140, 2: 60, 3: 10 }), { 1: 3_800_000, 2: null, 3: 70 }),
        withMight(row(BLUE, 15, { 3: 10, 4: 0 }), { 3: 70, 4: 5 }),
      ]),
    ];
    const result = between(readings, BOTH, slot(0), slot(1));
    const might = (uid: number) => member(result, uid).might;
    expect([might(1), might(2), might(3), might(4)]).toEqual([-5_200_000, null, null, 0]);
  });
});

describe("the reference code", () => {
  it("agrees on every counterexample and on generated histories", () => {
    const cases = referenceCases(join(import.meta.dirname, "kills-reference.jsonl"));
    expect(cases.length).toBeGreaterThan(0);
    for (const c of cases) expect(asReference(answerTo(c)), c.name).toEqual(c.final);
  });

  it("gets the whole window's history: without it, a known fall would be a gain", () => {
    const readings = every15([{ 1: 1 }], [{ 1: 9 }], [{ 1: 2 }]);
    expect([...historyOf(readings).keys()]).toEqual([1]);
  });
});
