// The game's placement rules for a map plan's spots (issue 1076), at their edges: 3 × 3 footprints may touch
// but not share a tile; the castle's square with its turrets (490–510), every 13 × 13 city and the grid's edge
// refuse a footprint that reaches them by one tile; the mud is allowed. Invented spots only.
import { describe, expect, it } from "vitest";

import { CITIES } from "@/config/kvk-cities";

import { blockedSpots, canPlace } from "./map-plan-rules";

describe("canPlace (issue 1076)", () => {
  it("lets spots touch, side by side or corner to corner, but not share one tile", () => {
    const spots = [{ x: 100, y: 100 }];
    expect(canPlace({ x: 103, y: 100 }, spots)).toBeNull();
    expect(canPlace({ x: 103, y: 103 }, spots)).toBeNull();
    expect(canPlace({ x: 102, y: 100 }, spots)).toBe("spot");
    expect(canPlace({ x: 102, y: 98 }, spots)).toBe("spot");
    expect(canPlace({ x: 100, y: 100 }, spots, 0)).toBeNull();
  });

  it("refuses the castle's square with its turrets, 490–510, from one tile of overlap", () => {
    expect(canPlace({ x: 488, y: 500 }, [])).toBeNull();
    expect(canPlace({ x: 489, y: 500 }, [])).toBe("castle");
    expect(canPlace({ x: 511, y: 511 }, [])).toBe("castle");
    expect(canPlace({ x: 512, y: 511 }, [])).toBeNull();
  });

  it("refuses every 13 × 13 city, from one tile of overlap", () => {
    expect(CITIES).toHaveLength(86);
    for (const c of CITIES) expect(canPlace(c, [])).toBe("city");
    // Sky Fortress at (421, 485) covers X 415–427: a spot at 429 touches it, one at 428 is on it.
    expect(canPlace({ x: 429, y: 485 }, [])).toBeNull();
    expect(canPlace({ x: 428, y: 485 }, [])).toBe("city");
    expect(canPlace({ x: 421, y: 477 }, [])).toBeNull();
    expect(canPlace({ x: 421, y: 478 }, [])).toBe("city");
  });

  it("keeps the whole footprint on the 1–1000 grid", () => {
    expect(canPlace({ x: 2, y: 500 }, [])).toBeNull();
    expect(canPlace({ x: 1, y: 500 }, [])).toBe("off");
    expect(canPlace({ x: 999, y: 300 }, [])).toBeNull();
    expect(canPlace({ x: 999, y: 1000 }, [])).toBe("off");
  });

  it("allows the mud", () => {
    expect(canPlace({ x: 460, y: 460 }, [])).toBeNull();
    expect(canPlace({ x: 540, y: 455 }, [])).toBeNull();
  });

  it("marks each spot of a saved plan that breaks a rule, both spots of an overlap included", () => {
    const saved = [
      { x: 100, y: 100 },
      { x: 101, y: 100 },
      { x: 500, y: 500 },
      { x: 200, y: 200 },
    ];
    expect(blockedSpots(saved)).toEqual(["spot", "spot", "castle", null]);
  });
});
