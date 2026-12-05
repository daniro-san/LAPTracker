// The war room's area rows (D187 PR 2): each accepted alliance gets its own centre, matched by its id, never
// by its tag, which can be missing, changed or shared. Its legend's planned and contested rows (PR 3). Invented
// alliances only.
import { describe, expect, it } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import type { RoomAlliance } from "@/lib/private/war-room";

import { warRoomMapModel } from "./war-room-map-data";

const NOW = new Date("2026-12-05T12:00:00Z");
const alliance = (unionId: number, own = false): RoomAlliance => ({
  unionId,
  own,
  tag: "TWN",
  name: null,
  badgeId: null,
});

const ctx = { slug: "ana", t: WORKSPACE_DICTIONARIES.en, language: "en", zone: "UTC" } as const;
const empty = { from: NOW, at: NOW, members: [], clusters: [], clustersAt: NOW };

describe("the war room's area rows", () => {
  it("gives two alliances with the same tag their own rows", () => {
    const map = {
      from: NOW,
      at: NOW,
      members: [],
      clusters: [
        { unionId: 71000001, tag: "TWN", members: 4, x: 300, y: 310 },
        { unionId: 71000002, tag: "TWN", members: 6, x: 700, y: 690 },
      ],
      clustersAt: NOW,
    };
    const { areas } = warRoomMapModel(
      map,
      { accepted: [alliance(71000001, true), alliance(71000002)], cities: [] },
      {
        slug: "ana",
        t: WORKSPACE_DICTIONARIES.en,
        language: "en",
        zone: "UTC",
      },
    );
    expect(areas.map((a) => [a.unionId, a.line])).toEqual([
      [71000001, "Last known area: X 300, Y 310 · 4 members"],
      [71000002, "Last known area: X 700, Y 690 · 6 members"],
    ]);
  });

  it("names a planned city in the legend once one is planned, and a contested one once one is", () => {
    const [own, ally] = [alliance(71000001, true), alliance(71000002)];
    const city = (by: RoomAlliance[]) => ({
      x: 421,
      y: 485,
      level: 6,
      by,
      contested: by.length > 1,
      mine: by.includes(own),
    });
    const labels = (cities: ReturnType<typeof city>[]) =>
      warRoomMapModel(empty, { accepted: [own, ally], cities }, ctx).map.marks?.map((r) => r.mark);
    expect(labels([])).not.toContain("planned");
    expect(labels([city([own])])).toContain("planned");
    expect(labels([city([own])])).not.toContain("contested");
    expect(labels([city([own, ally])])).toEqual(expect.arrayContaining(["planned", "contested"]));
  });
});
