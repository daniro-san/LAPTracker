// The map plan's PNG for a phone in Discord (owner's feedback, 2026-12-03): a far spot never shrinks the
// formation, a part never outgrows a phone, every spot's number is drawn at least NUMBER_MIN_PX and never runs
// into its building, other alliances are never drawn as spots, and the lists read by number and by name; a kept
// spot is the map's engraved building (issue 1118). Invented names and places.
import { afterEach, describe, expect, it, vi } from "vitest";

import { ABBEY_ART, CASTLE_ART } from "./kvk-map-engraving";
import type { Spot } from "./map-plan-edit";
import { drawPlan, NUMBER_MIN_PX, type PngPlan } from "./map-plan-png";
import { spotLayout } from "./map-plan-png-art";
import { byName, PART_MAX, sheetsOf, TILE_MIN } from "./map-plan-sheets";

const CASTLE = { x: 500, y: 500 };
/** A formation of 4 columns × 24 rows, numbered from 2 (spot 1 is the far one below), each kept. */
const formation: Spot[] = Array.from({ length: 96 }, (_, k) => ({
  x: 437 + 3 * (k % 4),
  y: 514 - 3 * Math.floor(k / 4),
  uid: 100 + k,
  n: k + 2,
}));
const far: Spot = { x: 370, y: 830, uid: 99, n: 1 };

const plan = (spots: Spot[]): PngPlan => ({
  title: "Rows · Day-to-day",
  spots,
  castle: CASTLE,
  placeOf: (s) => `X ${s.x}, Y ${s.y}`,
  nameOf: (s) => (s.uid === null ? undefined : `Member${s.uid}`),
  words: {
    free: "Free",
    part: "Part {n} of {total}",
    castle: "Castle {place} · {n} tiles away",
    far: "Far from the formation",
    byName: "Find your name",
    index: "Find your name: part {n}",
    indexMany: "Find your name: parts {from}–{to}",
    axes: "X, Y is the middle tile of a spot.",
    locator: "Where the parts are",
    otherAlphabets: "Other alphabets",
    locale: "en",
  },
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Every text the PNG draws with its font, and each engraving's path, on a recording canvas. */
function drawnOf(p: PngPlan) {
  const drawn: { text: string; font: string }[] = [];
  const state: Record<string, unknown> = { font: "10px serif" };
  const px = () => Number(/(\d+)px/.exec(String(state.font))?.[1] ?? 10);
  const ctx = new Proxy(state, {
    get: (o, k) => {
      if (k === "fillText")
        return (text: string) => void drawn.push({ text, font: String(o.font) });
      if (k === "measureText") return (text: string) => ({ width: 0.55 * px() * text.length });
      if (k === "fill")
        return (path?: { d: string }) =>
          void (path && drawn.push({ text: `path:${path.d.slice(0, 12)}`, font: "" }));
      return k in o ? o[k as string] : () => undefined;
    },
    set: (o, k, v) => {
      o[k as string] = v;
      return true;
    },
  });
  const el = { getContext: () => ctx, style: {}, remove: () => undefined, append: () => undefined };
  vi.stubGlobal("document", {
    createElement: () => ({ ...el }),
    body: { append: () => undefined },
  });
  vi.stubGlobal("getComputedStyle", () => ({ color: "rgb(0, 0, 0)", fontFamily: "serif" }));
  vi.stubGlobal(
    "Path2D",
    class {
      constructor(readonly d: string) {}
    },
  );
  const pictures = drawPlan(p);
  return { drawn, pictures };
}

describe("the plan's PNG for a phone in Discord", () => {
  it("never lets a far spot shrink the formation: it is listed apart and every sheet frames the same", () => {
    const alone = sheetsOf(formation);
    const withFar = sheetsOf([far, ...formation]);
    expect(withFar.far).toEqual([0]);
    expect(withFar.sheets.map((s) => [s.frame, s.tile])).toEqual(
      alone.sheets.map((s) => [s.frame, s.tile]),
    );
    // Readable: the formation is 4 spots wide, so a tile takes the largest size.
    expect(alone.sheets.every((s) => s.tile === 48)).toBe(true);
  });

  it("keeps every part to a phone's reading size: PART_MAX spots at most, at TILE_MIN or more", () => {
    // 200 spots, 10 wide: wider than one part at TILE_MIN.
    const wide = Array.from({ length: 200 }, (_, k) => ({
      x: 300 + 3 * (k % 10),
      y: 600 - 3 * Math.floor(k / 10),
      uid: k,
      n: k + 1,
    }));
    const { sheets } = sheetsOf(wide);
    expect(sheets.flatMap((s) => s.spots).sort((a, b) => a - b)).toEqual(wide.map((_, i) => i));
    for (const s of sheets) {
      expect(s.spots.length).toBeLessThanOrEqual(PART_MAX);
      expect(s.tile).toBeGreaterThanOrEqual(TILE_MIN);
    }
  });

  it("never lets a three-digit number run into the building", () => {
    for (const side of [3 * TILE_MIN, 144]) {
      const { size, ring, building: b } = spotLayout(side, 0.6 * 34 * 3);
      expect(size).toBeGreaterThanOrEqual(NUMBER_MIN_PX);
      const [rx, ry] = [ring.cx + ring.r, ring.cy + ring.r];
      expect(b.w).toBeGreaterThan(0);
      expect(b.x >= rx || b.y >= ry).toBe(true);
    }
  });

  it("draws every spot's number at NUMBER_MIN_PX or more", () => {
    const { drawn } = drawnOf(plan([far, ...formation]));
    for (const s of [far, ...formation]) {
      // The numbers' bold: on the map and in the lists (the locator's labels are not spot numbers).
      const numbers = drawn.filter((d) => d.text === String(s.n) && d.font.startsWith("700"));
      expect(numbers.length).toBeGreaterThan(0);
      for (const d of numbers)
        expect(Number(/(\d+)px/.exec(d.font)?.[1])).toBeGreaterThanOrEqual(NUMBER_MIN_PX);
    }
  });

  it("draws only the plan's own spots on the map: no other alliance, no far spot", () => {
    const spots = [far, ...formation.slice(0, 8)];
    const { drawn } = drawnOf(plan(spots));
    const buildings = drawn.filter((d) => d.text === `path:${ABBEY_ART.back.slice(0, 12)}`);
    expect(buildings.length).toBe(8);
    // The far spot's member is named once, in the list under the map, never on it.
    expect(drawn.filter((d) => d.text === "Member99").length).toBe(1);
  });

  it("lists each sheet's spots by number and ends a big plan with its names in alphabetical order", () => {
    const shuffled = [...formation].reverse();
    for (const sheet of sheetsOf(shuffled).sheets) {
      const numbers = sheet.spots.map((i) => (shuffled[i] as Spot).n);
      expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    }
    const names = ["Zed", "ana", "Émile", "bob", "Raven18", "Raven5"];
    const spots = names.map((_, k) => ({ x: 400 + 3 * k, y: 400, uid: k, n: k + 1 }));
    const order = byName(spots, (s) => names[s.uid as number], "en").map((i) => names[i]);
    expect(order).toEqual(["ana", "bob", "Émile", "Raven5", "Raven18", "Zed"]);
    // 97 kept spots: the parts of the map, then the pictures of names, which every part points to.
    const parts = sheetsOf([far, ...formation]).sheets.length;
    const { drawn, pictures } = drawnOf(plan([far, ...formation]));
    const total = pictures.length;
    expect(total).toBeGreaterThan(parts);
    const texts = drawn.map((d) => d.text);
    const namePictures = total - parts;
    const pointer =
      namePictures > 1
        ? `Find your name: parts ${parts + 1}–${total}`
        : `Find your name: part ${parts + 1}`;
    for (let n = 1; n <= parts; n++) expect(texts).toContain(`Part ${n} of ${total} · ${pointer}`);
    expect(texts.some((t) => t.startsWith(`Part ${parts + 1} of ${total} · Find your name`))).toBe(
      true,
    );
  });

  it("draws a kept spot as the map's engraved building with its number and name, and the castle (issue 1118)", () => {
    const spots = [
      { x: 488, y: 500, uid: 7, n: 3 },
      { x: 488, y: 494, uid: null, n: 5 },
    ];
    const { drawn } = drawnOf({
      ...plan(spots),
      nameOf: (s) => (s.uid === 7 ? "Ashgrove" : undefined),
    });
    const texts = drawn.map((d) => d.text);
    const layer = (d: string) => `path:${d.slice(0, 12)}`;
    // In the light theme: the building's paper, roof, shade and ink lines, never its dark lines, then its
    // number and its name; the free spot's number; and the castle engraved as on the map.
    const art = [ABBEY_ART.back, ABBEY_ART.roof, ABBEY_ART.shade, ABBEY_ART.ink].map(layer);
    const building = texts.indexOf(art[0] as string);
    expect(texts.slice(building, building + 6)).toEqual([...art, "3", "Ashgrove"]);
    expect(texts).not.toContain(layer(ABBEY_ART.scratch));
    expect(texts).toContain("5");
    expect(texts).toContain(layer(CASTLE_ART.back));
  });
});
