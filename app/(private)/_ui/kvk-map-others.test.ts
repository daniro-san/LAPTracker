// The map's one tag rule with the war room's planned cities (D187 PR 3): the cities' tags go between the
// alliances' and the members', and every label keeps its own text; a city of three alliances gets a tag that
// fits the box it is placed with. Invented tags and places.
import { describe, expect, it } from "vitest";

import { ENGRAVED } from "./kvk-map-art-size";
import { withOthers } from "./kvk-map-others";
import { projectIn, PX } from "./kvk-map-true-scale";
import { clusterAt } from "./kvk-map-true-scale.test-helpers";
import { placeOf } from "./kvk-map-view";
import { cityTagsIn } from "./RoomCityLayer";

const VIEW = { cam: { cx: 300, cy: 300, s: 5 }, size: { w: 400, h: 400 } };
const CASTLE = { x: 500, y: 500 };
const SIZES = { extent: ENGRAVED.extent, selected: ENGRAVED.selected };
const member = (x: number, y: number) =>
  placeOf(projectIn(VIEW.cam, VIEW.size)(x, y), "house", false, PX, SIZES);
const city = (tags: string[]) => ({ x: 300, y: 310, tags, own: false });

describe("the planned cities' tags in the map's one tag rule", () => {
  it("keeps each member's and alliance's label its own text, and places the cities' tags", () => {
    const cities = cityTagsIn(VIEW, [city(["[LNK]"])]);
    expect(cities.lines).toEqual([["[LNK]"]]);
    const marks = {
      lines: [["Alpha"], ["Bravo"]],
      places: [member(275, 325), member(320, 280)],
      first: -1,
    };
    const tags = withOthers([clusterAt("MSH", 8, 290, 290)], marks, VIEW, CASTLE, cities);
    expect(tags.lines).toEqual([["Alpha"], ["Bravo"], ["MSH · 8"]]);
    expect(tags.boxes.every((b) => b !== null)).toBe(true);
    expect(tags.cities).toHaveLength(1);
    expect(tags.cities[0]).not.toBeNull();
  });

  it("gives a city of three alliances a tag whose text fits the box it is placed with", () => {
    const cities = cityTagsIn(VIEW, [city(["[AAAA]", "[BBBB]", "[CCCC]"])]);
    const [line] = cities.lines[0] as string[];
    expect(line).toBe("[AAAA] +2");
    const box = withOthers([], { lines: [], places: [], first: -1 }, VIEW, CASTLE, cities)
      .cities[0];
    // The room's letter estimate (no canvas here): 2.6 plot units a letter.
    expect(box?.w).toBeGreaterThanOrEqual((line as string).length * 2.6 * PX);
  });
});
