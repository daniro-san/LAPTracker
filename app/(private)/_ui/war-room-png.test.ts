// The war room's PNG (issue 1029, D187 PR 5): it holds the alliances' tags and the planned cities only, never
// a centre, a place, a name or a count; it says when it was made and "Planned, not held"; and it is sized
// for a phone in Discord like the plan's. Invented alliances.
import { afterEach, describe, expect, it, vi } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import type { RoomAlliance, RoomView } from "@/lib/private/war-room";

import { CASTLE_HALF } from "./kvk-map-true-scale";
import { recordingCanvas } from "./png.test-helpers";
import { drawRoom } from "./war-room-png";
import { roomPngOf, type PngCity } from "./war-room-png-data";
import { atOf, frameOf, tagsOf } from "./war-room-png-map";

const t = WORKSPACE_DICTIONARIES.en;
const ours: RoomAlliance = { unionId: 11, tag: "OAK", name: "Oak Hall", badgeId: null, own: true };
const ally: RoomAlliance = { unionId: 22, tag: "ELM", name: "Elm Rest", badgeId: null, own: false };
const room: RoomView = {
  id: 7,
  accepted: [ally, ours],
  invited: [],
  votes: [],
  canVote: false,
  room: 8,
  choices: [],
  cities: [
    { x: 421, y: 485, level: 6, by: [ally, ours], contested: true, mine: true },
    { x: 559, y: 404, level: 6, by: [ally], contested: false, mine: false },
    { x: 383, y: 343, level: 5, by: [ours], contested: false, mine: true },
  ],
  flags: { over: false, noFirst: true, apart: [] },
};
const DATE = "December 5, 2026, 18:40 ST";

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Every key anywhere in a value. */
const keysOf = (v: unknown): string[] =>
  v && typeof v === "object"
    ? Object.entries(v).flatMap(([k, inner]) => [
        ...(Array.isArray(v) ? [] : [k]),
        ...keysOf(inner),
      ])
    : [];

describe("the war room's PNG", () => {
  it("holds tags and planned cities only, and draws nothing else: no centre, place, name or count", () => {
    const png = roomPngOf(room, t, "en");
    const allowed =
      "title cities x y tags label city line words date note stamp axes head planned contested unplanned mud";
    expect(new Set(keysOf(png))).toEqual(new Set(allowed.split(" ")));
    const drawn = recordingCanvas();
    drawRoom(png, DATE);
    // Every text drawn is the input's or a piece of it wrapped, and a number stands only in a whole input
    // line, a long piece of one, or as a grid number (a multiple of 50): a bare count or X, Y would fail.
    const inputs = [png.title, DATE, ...Object.values(png.words)].concat(
      png.cities.flatMap((c) => [c.city, c.line, c.label]),
    );
    for (const { text } of drawn.filter((d) => !d.text.startsWith("path:"))) {
      const part = text.trim();
      const inInput = inputs.some((s) => s.includes(part));
      const ok = /\d/.test(part)
        ? (/^\d+$/.test(part) && Number(part) % 50 === 0) ||
          inputs.includes(part) ||
          (inInput && part.length >= 12)
        : inInput;
      expect(ok, text).toBe(true);
    }
    expect(drawn.some((d) => d.text.includes("Oak Hall") || d.text.includes("Elm Rest"))).toBe(
      false,
    );
  });

  it("says when it was made and that the cities are planned, not held", () => {
    const drawn = recordingCanvas();
    const png = roomPngOf(room, t, "en");
    drawRoom(png, DATE);
    const texts = drawn.map((d) => d.text);
    expect(texts).toContain(DATE);
    // The whole sentence in the head; the stamp on the map and in the footer, for a cropped picture.
    expect(texts.join(" ")).toContain(png.words.note);
    expect(texts.filter((x) => x === "Planned, not held").length).toBe(2);
  });

  it("is 1080 px wide, like the plan's, with each planned city's tag and level on the map at 30 px or more", () => {
    const drawn = recordingCanvas();
    const canvas = drawRoom(roomPngOf(room, t, "en"), DATE);
    expect(canvas.width).toBe(1080);
    for (const tag of ["[ELM] / [OAK] · Lv6", "[ELM] · Lv6", "[OAK] · Lv5"]) {
      const on = drawn.filter((d) => d.text === tag);
      expect(on.length, tag).toBeGreaterThan(0);
      for (const d of on) expect(Number(/(\d+)px/.exec(d.font)?.[1])).toBeGreaterThanOrEqual(30);
    }
  });

  it("never puts a tag over the castle, even for a planned place right beside it", () => {
    for (const x of [516, 520, 524]) {
      const city: PngCity = {
        x,
        y: 500,
        tags: ["[OAK]"],
        label: "[OAK] · Lv6",
        city: "",
        line: "",
      };
      const f = frameOf([city]);
      const map = { x: 0, y: 0, w: (f.x2 - f.x1) * f.tile, h: (f.y2 - f.y1) * f.tile };
      const [box] = tagsOf([city], f, map, [], (s) => s.length * 18);
      const c = atOf(f, map)(500, 500);
      const half = CASTLE_HALF * f.tile;
      expect(box, String(x)).toBeTruthy();
      if (!box) continue;
      const apart =
        box.x >= c.px + half ||
        box.x + box.w <= c.px - half ||
        box.y >= c.py + half ||
        box.y + box.h <= c.py - half;
      expect(apart, String(x)).toBe(true);
    }
  });
});
