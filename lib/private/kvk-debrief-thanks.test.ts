// The debrief's Thanks on D173 (issue 1031, D159 amendment 2026-12-01): the alliance's own totals, members with
// a known gain above 0 in name order (D75), a member who changed alliance thanked, marked and left out of the
// totals, and the top-5 share only from TURNOUT_MIN_GAINERS gainers. Pure, on invented readings.
import { describe, expect, it } from "vitest";

import { killsBetween, type KillsReading } from "../kills";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { thanksOf, type KvkDebrief } from "./kvk-debrief";
import { debriefCard } from "./kvk-debrief-card";

const [OURS, THEIRS] = [900_001, 900_002];

describe("thanksOf", () => {
  const [A, B] = [OURS, THEIRS];
  type Listed = [uid: number, kills: number | null][];
  const reading = (key: string, at: number, ours: Listed, theirs: Listed): KillsReading => ({
    key,
    window: 1,
    rows: [
      [A, ours],
      [B, theirs],
    ].map(([unionId, members]) => ({
      unionId: unionId as number,
      tag: null,
      name: null,
      at,
      totalKills: null,
      members: (members as Listed).map(([uid, kills]) => ({ uid, name: `Invented ${uid}`, kills })),
    })),
  });
  /** D173's result from `from` to `to` (one window, both alliances read at the same times). */
  const result = (from: [Listed, Listed], to: [Listed, Listed]) =>
    killsBetween({
      expected: [A, B],
      labels: new Map(),
      from: reading("start", 1_000, ...from),
      to: reading("end", 9_000, ...to),
      nearby: [],
      complete: [],
      history: new Map(),
    });

  it("gives the top-5 share only from TURNOUT_MIN_GAINERS gainers, as the event page does", () => {
    /** `n` members who each gained 10 × their uid. */
    const ours = (n: number, k: (uid: number) => number): Listed =>
      Array.from({ length: n }, (_, i) => [i + 1, k(i + 1)]);
    const of = (n: number) =>
      thanksOf(result([ours(n, () => 0), []], [ours(n, (u) => u * 10), []]), A);
    expect(of(9).top).toBeNull();
    // 10 gainers: the 5 biggest are 100 + 90 + 80 + 70 + 60.
    expect(of(10)).toMatchObject({ gained: 550, top: 400 });
  });

  it("thanks a member who changed alliance, marked, in name order, and leaves them out of the totals", () => {
    // Invented 9 moved from Bravo to us with 50 kills gained; Invented 1 stayed and gained 20.
    const r = result(
      [[[1, 100]], [[9, 100]]],
      [
        [
          [1, 120],
          [9, 150],
        ],
        [],
      ],
    );
    const t = thanksOf(r, A);
    expect(t.thanks).toEqual([
      { uid: 1, name: "Invented 1", gain: 20, switched: false },
      { uid: 9, name: "Invented 9", gain: 50, switched: true },
    ]);
    expect([t.gained, t.gainers, t.counted]).toEqual([20, 1, 1]);
    const card = debriefCard(
      {
        ...({} as KvkDebrief),
        ...t,
        thanks: t.thanks.map((p) => ({ ...p, might: null, mud: null })),
        rollCall: null,
        recovery: null,
        opponent: null,
        raid: null,
        day: "2026-11-21",
      },
      { t: WORKSPACE_DICTIONARIES.en, language: "en" },
      "UTC",
    );
    expect(card.sections[0]?.rows.map((r) => r.label)).toEqual([
      "Invented 1",
      "Invented 9 (changed alliance)",
    ]);
  });

  it("the download card says under Thanks' lead when the Start was read after the KvK began (issue 1123)", () => {
    const at = new Date("2026-11-21T14:00:00Z");
    const card = (startAt: number) =>
      debriefCard(
        {
          ...({} as KvkDebrief),
          ...{ at, startAt, gained: 30, gainers: 1, counted: 2, thanks: [], day: "2026-11-21" },
          ...{ rollCall: null, recovery: null, opponent: null, raid: null },
        },
        { t: WORKSPACE_DICTIONARIES.en, language: "en" },
        "Etc/GMT+2",
      ).sections[0]?.lines;
    expect(card(at.getTime() + 21 * 60_000)?.[1]).toBe(
      "The KvK began at 12:00; its Start data is from 12:21 ST, 21 min later. Kills from before then are not counted.",
    );
    expect(card(at.getTime() - 60_000)).toHaveLength(2);
  });
});
