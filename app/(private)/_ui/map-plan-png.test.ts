// The map plan's PNG for a phone in Discord (owner's feedback, 2026-12-03): a far spot never shrinks the
// formation, every spot's number is drawn at least NUMBER_MIN_PX, other alliances are never drawn as spots, and
// the lists read by number and by name; a kept spot is the map's engraved building (issue 1118). Invented
// names and places.
import { afterEach, describe, expect, it, vi } from "vitest";

import { ABBEY_ART, CASTLE_ART } from "./kvk-map-engraving";
import type { Spot } from "./map-plan-edit";
import { drawPlan, NUMBER_MIN_PX, type PngPlan } from "./map-plan-png";
import { byName, sheetsOf } from "./map-plan-sheets";

const CASTLE = { x: 500, y: 500 };
/** A formation of 4 columns × 24 rows, numbered from 2 (spot 1 is the far one below), each kept. */
const formation: Spot[] = Array.from({ length: 96 }, (_, k) => ({
  x: 437 + 3 * (k % 4),
  y: 514 - 3 * Math.floor(k / 4),
  uid: 100 + k,
  n: k + 2,
}));
const far: Spot = { x: 370, y: 830, uid: 99, n: 1 };

const plan = (spots: Spot[], others: string | null = null): PngPlan => ({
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
    locale: "en",
  },
  others,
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
        return (path: { d: string }) =>
          void drawn.push({ text: `path:${path.d.slice(0, 12)}`, font: "" });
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

  it("draws every spot's number at NUMBER_MIN_PX or more", () => {
    const { drawn } = drawnOf(plan([far, ...formation]));
    for (const s of [far, ...formation]) {
      const numbers = drawn.filter((d) => d.text === String(s.n));
      expect(numbers.length).toBeGreaterThan(0);
      for (const d of numbers)
        expect(Number(/(\d+)px/.exec(d.font)?.[1])).toBeGreaterThanOrEqual(NUMBER_MIN_PX);
    }
  });

  it("never draws other alliances as spots: only the line names them", () => {
    const line = "Other alliances, centres as of Nov 30, 12:00 ST: NSE · 88, TRI · 91";
    const spots = formation.slice(0, 8);
    const { drawn } = drawnOf(plan(spots, line));
    const words = drawn.filter((d) => !d.text.startsWith("path:")).map((d) => d.text);
    expect(words.filter((t) => t.includes("NSE"))).toEqual([line]);
    const numbers = new Set(words.filter((t) => /^\d{1,2}$/.test(t)));
    expect([...numbers].sort()).toEqual(spots.map((s) => String(s.n)).sort());
  });

  it("lists each sheet's spots by number and ends a big plan with its names in alphabetical order", () => {
    const shuffled = [...formation].reverse();
    for (const sheet of sheetsOf(shuffled).sheets) {
      const numbers = sheet.spots.map((i) => (shuffled[i] as Spot).n);
      expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    }
    const names = ["Zed", "ana", "Émile", "bob"];
    const spots = names.map((_, k) => ({ x: 400 + 3 * k, y: 400, uid: k, n: k + 1 }));
    const order = byName(spots, (s) => names[s.uid as number], "en").map((i) => names[i]);
    expect(order).toEqual(["ana", "bob", "Émile", "Zed"]);
    // 97 kept spots: three sheets of the map, then two pictures of names.
    const { drawn, pictures } = drawnOf(plan([far, ...formation]));
    expect(pictures.length).toBe(5);
    expect(drawn.some((d) => d.text === "Part 4 of 5 · Find your name")).toBe(true);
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
