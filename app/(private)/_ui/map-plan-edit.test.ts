// The map planner's editing steps (issues 1029 and 1076, D176): a tap with "Add spots" on places a free spot
// on the tapped tile and selects it; one the game refuses changes nothing and shows its footprint red with the
// reason; a nudge stops at a blocked edge; "next to it" takes the nearest free tile; a selected spot moves with
// two taps on its new tile; a tap on a spot selects it; keeping a member in a spot frees the one they had;
// a spot keeps its number (issue 1118). Issue 1113: a drag drops the piece on the tile under it, by the same
// rule; "Add member" lists only those on no spot and places one near the view's centre. Issue 1135: a new spot
// never takes a removed number, the highest included, and the unused-numbers line names ten at most.
// Invented values.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import {
  absentMembers,
  dragTo,
  edgePan,
  gapsOf,
  hitAt,
  planStep,
  tileAt,
  type PlanState,
} from "./map-plan-edit";
import { planWordsOf } from "./map-plan-words";
import { MapPlanEditor } from "./MapPlanEditor";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => undefined }) }));

const EMPTY: PlanState = {
  name: "Rows",
  spots: [],
  top: 0,
  keys: [],
  selected: null,
  adding: true,
  ghost: null,
  aims: 0,
  notice: null,
};
const free = (x: number, y: number, n = 1) => ({ x, y, uid: null, n });
const CAM = { cx: 300, cy: 300, s: 10 };
const SIZE = { w: 400, h: 400 };

describe("map plan editing (issue 1029)", () => {
  it("places a free spot on the tapped tile and selects it", () => {
    const at = tileAt(CAM, SIZE, 231, 169);
    expect(at).toEqual({ x: 303, y: 303 });
    const next = planStep(EMPTY, { type: "tap", at, hit: null });
    expect(next.spots).toEqual([free(303, 303)]);
    expect(next.selected).toBe(0);
  });

  it("refuses a tap the game refuses: nothing placed, the footprint red with the reason", () => {
    const one = planStep(EMPTY, { type: "add", at: { x: 300, y: 300 } });
    const two = planStep(one, { type: "tap", at: { x: 302, y: 298 }, hit: null });
    expect([two.spots, two.notice]).toEqual([one.spots, "spot"]);
    expect(two.ghost).toMatchObject({ x: 302, y: 298, why: "spot" });
    const castle = planStep(EMPTY, { type: "tap", at: { x: 500, y: 500 }, hit: null });
    expect([castle.spots, castle.notice]).toEqual([[], "castle"]);
    const row = planStep(one, { type: "add", at: { x: 303, y: 300 } });
    expect(row.spots).toHaveLength(2);
  });

  it("stops a nudge at a blocked edge, and lets a blocked saved spot move off", () => {
    const state = { ...EMPTY, adding: false, spots: [free(488, 500)], keys: [0] };
    const stopped = planStep(state, { type: "move", i: 0, x: 489, y: 500 });
    expect([stopped.spots, stopped.notice]).toEqual([state.spots, "castle"]);
    // Each refusal is a new aim: the typed X and Y show the real place again, and the footprint shakes again.
    const again = planStep(stopped, { type: "move", i: 0, x: 489, y: 495 });
    expect([again.spots, again.aims, again.ghost?.n]).toEqual([state.spots, 2, 2]);
    const away = planStep(state, { type: "move", i: 0, x: 487, y: 500 });
    expect(away.spots).toEqual([free(487, 500)]);
    const onCastle = { ...state, spots: [free(495, 500)] };
    expect(planStep(onCastle, { type: "move", i: 0, x: 494, y: 500 }).spots).toEqual([
      free(494, 500),
    ]);
  });

  it("adds the next spot on the nearest free tile", () => {
    const state = { ...EMPTY, spots: [free(300, 300, 1), free(303, 300, 2)], keys: [0, 1] };
    const next = planStep(state, { type: "next", i: 0 });
    expect(next.spots[2]).toEqual(free(300, 297, 3));
    expect(next.selected).toBe(2);
    expect(planStep(state, { type: "next", i: 1 }).spots[2]).toEqual(free(306, 300, 3));
  });

  it("moves a selected spot with two taps on its new tile, like a piece on a board", () => {
    const state = { ...EMPTY, adding: false, selected: 0, spots: [free(300, 300)], keys: [0] };
    const aimed = planStep(state, { type: "tap", at: { x: 320, y: 310 }, hit: null });
    expect([aimed.spots, aimed.ghost?.why]).toEqual([state.spots, null]);
    const moved = planStep(aimed, { type: "tap", at: { x: 320, y: 310 }, hit: null });
    expect(moved.spots).toEqual([free(320, 310)]);
    const city = planStep(state, { type: "tap", at: { x: 421, y: 485 }, hit: null });
    expect([city.spots, city.notice]).toEqual([state.spots, "city"]);
    expect(planStep(state, { type: "tap", at: { x: 300, y: 300 }, hit: 0 }).selected).toBeNull();
  });

  it("selects the spot a tap hits, and with Add spots off places nothing", () => {
    const state = { ...EMPTY, adding: false, spots: [free(300, 300)], keys: [0] };
    const hit = hitAt(state.spots, CAM, SIZE, 205, 195);
    expect(hit).toBe(0);
    expect(planStep(state, { type: "tap", at: { x: 320, y: 320 }, hit }).selected).toBe(0);
    const miss = planStep(state, { type: "tap", at: { x: 320, y: 320 }, hit: null });
    expect([miss.spots.length, miss.selected]).toEqual([1, null]);
  });

  it("keeps a member in one spot only", () => {
    const state = {
      ...EMPTY,
      spots: [
        { x: 500, y: 500, uid: 101, n: 1 },
        { x: 503, y: 500, uid: null, n: 2 },
      ],
    };
    expect(planStep(state, { type: "keep", i: 1, uid: 101 }).spots.map((s) => s.uid)).toEqual([
      null,
      101,
    ]);
  });

  it("keeps each spot's number when spots move, are removed or added; Renumber closes the gaps", () => {
    const row = [free(300, 300, 1), free(303, 300, 2), free(306, 300, 3)];
    const state = { ...EMPTY, adding: false, spots: row, top: 3, keys: [0, 1, 2] };
    // Spot 1 moves below the row, where reading order would make it the last: it stays 1.
    const moved = planStep(state, { type: "move", i: 0, x: 300, y: 280 });
    expect(moved.spots.map((s) => s.n)).toEqual([1, 2, 3]);
    const removed = planStep(moved, { type: "remove", i: 1 });
    expect([removed.spots.map((s) => s.n), gapsOf(removed.spots, removed.top)]).toEqual([
      [1, 3],
      [2],
    ]);
    const added = planStep(removed, { type: "add", at: { x: 320, y: 320 } });
    expect(added.spots.map((s) => s.n)).toEqual([1, 3, 4]);
    const renumbered = planStep(added, { type: "renumber" });
    expect(renumbered.spots.map((s) => [s.x, s.y, s.n])).toEqual([
      [300, 280, 1],
      [306, 300, 2],
      [320, 320, 3],
    ]);
    expect(gapsOf(renumbered.spots, renumbered.top)).toEqual([]);
  });

  it("never gives a removed number again, the highest included, until Renumber (issue 1135)", () => {
    const row = [free(300, 300, 1), free(303, 300, 2), free(306, 300, 3)];
    const state = { ...EMPTY, adding: false, spots: row, top: 3, keys: [0, 1, 2] };
    const removed = planStep(state, { type: "remove", i: 2 });
    expect(gapsOf(removed.spots, removed.top)).toEqual([3]);
    const added = planStep(removed, { type: "add", at: { x: 320, y: 320 } });
    expect(added.spots.map((s) => s.n)).toEqual([1, 2, 4]);
    // A plan opened with spot 3 already removed and saved: its stored counter, not its spots, gives 4.
    const opened = { ...removed, spots: row.slice(0, 2), keys: [0, 1] };
    expect(planStep(opened, { type: "add", at: { x: 320, y: 320 } }).spots.at(-1)?.n).toBe(4);
    const renumbered = planStep(added, { type: "renumber" });
    expect(renumbered.top).toBe(3);
    expect(planStep(renumbered, { type: "add", at: { x: 330, y: 330 } }).spots.at(-1)?.n).toBe(4);
  });

  it("names ten unused numbers at most, then how many more (issue 1135)", () => {
    const t = WORKSPACE_DICTIONARIES.en;
    const map = { frame: { locale: "en" }, others: t["mapPlan.others"] };
    const words = { ...planWordsOf(t), kind: "KvK", expand: {}, map };
    const plan = { id: 1, name: "War", rev: 1, spots: [free(300, 300, 1)], top: 30 };
    const html = renderToStaticMarkup(
      createElement(MapPlanEditor, {
        slug: "nse",
        plan: { ...plan, castle: { x: 500, y: 500 } },
        members: [],
        start: null,
        others: null,
        words: words as never,
      }),
    );
    expect(html).toContain("Not in use: 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 and 19 more.");
  });

  it("drops a dragged piece on the tile under it where the game allows it, else leaves it", () => {
    const state = {
      ...EMPTY,
      adding: false,
      spots: [free(300, 300, 1), free(310, 300, 2)],
      keys: [0, 1],
      selected: 0,
    };
    // Grabbed 6 px right of its point: the finger at (266, 200) holds the piece over tile (306, 300).
    const grab = { dx: 6, dy: 0 };
    const ok = dragTo({ cam: CAM, size: SIZE }, state.spots, 0, grab, 266, 200);
    expect(ok).toEqual({ x: 306, y: 300, why: null });
    const moved = planStep(state, { type: "move", i: 0, x: ok.x, y: ok.y });
    expect(moved.spots[0]).toEqual(free(306, 300));
    // Over the other piece: refused, red with why, and the piece stays where it was.
    const bad = dragTo({ cam: CAM, size: SIZE }, state.spots, 0, grab, 286, 200);
    expect(bad).toEqual({ x: 308, y: 300, why: "spot" });
    const left = planStep(state, { type: "move", i: 0, x: bad.x, y: bad.y });
    expect([left.spots, left.notice, left.ghost?.why]).toEqual([state.spots, "spot", "spot"]);
  });

  it("pans the map along while a dragged piece is held near the plot's edge (issue 1118)", () => {
    expect(edgePan(200, 200, SIZE, 99)).toEqual({ dx: 0, dy: 0 });
    // Held a while: at the right edge, full speed rightwards; 20 px from the top, half speed upwards.
    expect(edgePan(400, 200, SIZE, 99)).toEqual({ dx: 8, dy: 0 });
    expect(edgePan(100, 20, SIZE, 99)).toEqual({ dx: 0, dy: -4 });
    expect(edgePan(0, 400, SIZE, 99)).toEqual({ dx: -8, dy: 8 });
    // Just arrived at the edge: a fifth of that, so a short hold moves the map a little.
    expect(edgePan(400, 200, SIZE, 0).dx).toBeCloseTo(1.6);
  });

  it("Add member lists only members on no spot, and places one near the view's centre", () => {
    const members = [
      { uid: 1, name: "Ash" },
      { uid: 2, name: "Birch" },
      { uid: 3, name: "Cedar" },
    ];
    const state = {
      ...EMPTY,
      adding: false,
      spots: [{ x: 300, y: 300, uid: 2, n: 1 }],
      keys: [0],
    };
    expect(absentMembers(members, state.spots).map((m) => m.uid)).toEqual([1, 3]);
    // The centre's own tile is taken: the nearest free tile beside it, kept for them and selected.
    const next = planStep(state, { type: "place", uid: 3, at: { x: 300.4, y: 299.6 } });
    expect(next.spots[1]).toEqual({ x: 303, y: 300, uid: 3, n: 2 });
    expect(next.selected).toBe(1);
    expect(absentMembers(members, next.spots).map((m) => m.uid)).toEqual([1]);
  });
});
