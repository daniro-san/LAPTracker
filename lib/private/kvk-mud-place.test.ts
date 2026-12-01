// Where a thanked member's city stood on the KvK debrief (issue 1005, 2026-12-01): near a turret or by the
// castle's wall within NEAR_TILES, else in the mud or outside it, at the fight readings only, on invented rows.
import { describe, expect, it } from "vitest";

import { MUD, NEAR_TILES } from "../../config/kvk-map";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { cityPlace, kvkMudOf, placeLine, type PlaceRow } from "./kvk-mud";

const FROM = new Date("2026-11-21T12:00:00Z");
const TO = new Date("2026-11-21T16:00:00Z");
const row = (uid: number, hhmm: string, p: { x: number; y: number }): PlaceRow => ({
  uid,
  at: new Date(`2026-11-21T${hhmm}Z`),
  ...p,
});

describe("where a city stood (issue 1005, 2026-12-01)", () => {
  it("is near a turret within 5 tiles of its 3 × 3 footprint, by the wall within 5 of the castle's square", () => {
    // Written out, so a change to NEAR_TILES fails here.
    expect(NEAR_TILES).toBe(5);
    // Each turret by the game's name, at its corner: its footprint's edge is 510 or 490, so 515 or 485 is near.
    expect(cityPlace({ x: 515, y: 515 })).toBe("north");
    expect(cityPlace({ x: 515, y: 485 })).toBe("east");
    expect(cityPlace({ x: 485, y: 485 })).toBe("south");
    expect(cityPlace({ x: 485, y: 515 })).toBe("west");
    // One tile further on both axes is in the mud, away from the castle.
    expect(cityPlace({ x: 516, y: 516 })).toBe("mud");
    // The middle of a side is 8 tiles from both turrets: by the wall, up to 5 tiles off the square.
    expect(cityPlace({ x: 500, y: 515 })).toBe("wall");
    expect(cityPlace({ x: 500, y: 516 })).toBe("mud");
    // Near a turret wins over the wall, whose square holds the turrets.
    expect(cityPlace({ x: 507, y: 515 })).toBe("north");
    expect(cityPlace({ x: MUD.hi, y: 500 })).toBe("mud");
    expect(cityPlace({ x: MUD.hi + 1, y: 500 })).toBe("outside");
  });

  it("counts each member's places at the fight readings only, adding up to the readings they were seen", () => {
    const uids = new Set([1, 2]);
    const m = kvkMudOf(
      [
        row(1, "12:01:00", { x: 515, y: 515 }),
        row(1, "12:16:00", { x: 600, y: 600 }),
        row(1, "13:01:00", { x: 600, y: 600 }), // nobody in the mud at 13:00: not a fight reading
        row(2, "12:02:00", { x: 480, y: 480 }),
        row(2, "12:17:00", { x: 485, y: 515 }),
      ],
      uids,
      FROM,
      TO,
    );
    expect(m.fights).toBe(2);
    expect(m.members.get(1)).toEqual({ n: 1, notSeen: 0, places: { north: 1, outside: 1 } });
    expect(m.members.get(2)).toEqual({ n: 2, notSeen: 0, places: { mud: 1, west: 1 } });
  });

  it("lists the places in a fixed order, never by count, leaves out the unseen and says nothing with none", () => {
    const t = WORKSPACE_DICTIONARIES.en;
    const line = { n: 4, notSeen: 3, places: { outside: 5, mud: 1, north: 3 } };
    expect(placeLine(line, t)).toBe(
      "Where the city stood, by fight reading: near the north turret 3 · in the mud, away from the castle 1 · outside the mud 5",
    );
    // Not seen stays on the mud line, never here.
    expect(placeLine(line, t)).not.toMatch(/seen/iu);
    expect(placeLine({ n: 0, notSeen: 2, places: {} }, t)).toBeNull();
    expect(placeLine(null, t)).toBeNull();
  });
});
