// The map planner's editing steps (issue 1029, D176): a tap with "Add spots" on places a free spot on the
// tapped tile and selects it; one that would overlap is refused with a notice; a tap on a spot selects it;
// keeping a member in a spot frees the one they had; spots are numbered in reading order. Invented values.
import { describe, expect, it } from "vitest";

import { hitAt, planStep, readingOrder, tileAt, type PlanState } from "./map-plan-edit";

const EMPTY: PlanState = { name: "Rows", spots: [], selected: null, adding: true, notice: null };
const CAM = { cx: 500, cy: 500, s: 10 };
const SIZE = { w: 400, h: 400 };

describe("map plan editing (issue 1029)", () => {
  it("places a free spot on the tapped tile and selects it", () => {
    const at = tileAt(CAM, SIZE, 231, 169);
    expect(at).toEqual({ x: 503, y: 503 });
    const next = planStep(EMPTY, { type: "tap", at, hit: null });
    expect(next.spots).toEqual([{ x: 503, y: 503, uid: null }]);
    expect(next.selected).toBe(0);
  });

  it("refuses a spot that would overlap another, and changes nothing", () => {
    const one = planStep(EMPTY, { type: "add", at: { x: 500, y: 500 } });
    const two = planStep(one, { type: "tap", at: { x: 502, y: 498 }, hit: null });
    expect([two.spots, two.notice]).toEqual([one.spots, "overlap"]);
    const row = planStep(one, { type: "add", at: { x: 503, y: 500 } });
    expect(row.spots).toHaveLength(2);
  });

  it("selects the spot a tap hits, and with Add spots off places nothing", () => {
    const state = { ...EMPTY, adding: false, spots: [{ x: 500, y: 500, uid: null }] };
    const hit = hitAt(state.spots, CAM, SIZE, 205, 195);
    expect(hit).toBe(0);
    expect(planStep(state, { type: "tap", at: { x: 520, y: 520 }, hit }).selected).toBe(0);
    const miss = planStep(state, { type: "tap", at: { x: 520, y: 520 }, hit: null });
    expect([miss.spots.length, miss.selected]).toEqual([1, null]);
  });

  it("keeps a member in one spot only", () => {
    const state = {
      ...EMPTY,
      spots: [
        { x: 500, y: 500, uid: 101 },
        { x: 503, y: 500, uid: null },
      ],
    };
    expect(planStep(state, { type: "keep", i: 1, uid: 101 }).spots.map((s) => s.uid)).toEqual([
      null,
      101,
    ]);
  });

  it("numbers spots from the top row down, left to right", () => {
    const spots = [
      { x: 506, y: 497, uid: null },
      { x: 503, y: 500, uid: null },
      { x: 500, y: 500, uid: null },
    ];
    expect(readingOrder(spots)).toEqual([2, 1, 0]);
  });
});
