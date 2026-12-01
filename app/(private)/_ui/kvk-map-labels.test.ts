// The KvK map's labels: one is drawn only by its own mark, which is wholly inside the plot and nearer to
// every line of it than any other house, group or alliance centre, cut off or not. The check below does its
// own measuring, with the text as wide as its box and much narrower, and is shown to fail on the two wrong
// labels the review found. Invented names.
import { describe, expect, it } from "vitest";

import { WORKSPACE_DICTIONARIES, WORKSPACE_LANGUAGES } from "@/lib/private/dictionary";
import { fill } from "@/lib/words";

import { EXTENT } from "./kvk-map-art-size";
import {
  frameIn,
  labelsOf,
  linesOf,
  markersOf,
  placeOf,
  project,
  START,
  type Frame,
  type LabelBox,
  type Marker,
  type Place,
  type SceneData,
} from "./kvk-map-view";

const LINE = 5.2;
const CASTLE = { cx: 50, cy: 50 };
type Rect = { x1: number; x2: number; y1: number; y2: number };

const away = (r: Rect, p: { cx: number; cy: number }, radius: number) =>
  Math.hypot(Math.max(r.x1 - p.cx, 0, p.cx - r.x2), Math.max(r.y1 - p.cy, 0, p.cy - r.y2)) - radius;

/** Each line of a label as drawn: `k` of the box's width and height, held to its anchored side. */
function drawn(b: LabelBox, lines: number, k: number): Rect[] {
  const [w, h] = [b.w * k, (b.h / lines) * (k < 1 ? 0.95 : 1)];
  const left = b.x + b.ax * (b.w - w);
  const top = b.y + b.ay * (b.h - h * lines);
  return Array.from({ length: lines }, (_, n) => ({
    x1: left,
    x2: left + w,
    y1: top + n * h,
    y2: top + (n + 1) * h,
  }));
}

/** What is wrong with the labels, in words; nothing when they all keep the rule. */
function wrong(labels: string[][], places: Place[], boxes: (LabelBox | null)[]): string[] {
  return boxes.flatMap((box, i) => {
    const own = places[i];
    const lines = labels[i]?.length ?? 0;
    if (!box || !own) return [];
    const said: string[] = [];
    const { cx, cy, reach } = own;
    if (Math.min(cx, cy, 100 - cx, 100 - cy) < reach) said.push(`${i}: its mark is cut off`);
    for (const k of [1, 0.3])
      drawn(box, lines, k).forEach((line, n) => {
        if (line.x1 < -1e-9 || line.y1 < -1e-9 || line.x2 > 100 + 1e-9 || line.y2 > 100 + 1e-9)
          said.push(`${i}: line ${n} leaves the plot`);
        places.forEach((other, j) => {
          if (j !== i && away(line, other, other.body) <= away(line, own, own.body))
            said.push(`${i}: line ${n} is nearer mark ${j}`);
        });
      });
    return said;
  });
}

const house = (cx: number, cy: number) => placeOf({ cx, cy }, "house");
const group = (cx: number, cy: number) => placeOf({ cx, cy }, "group");
const shielded = (cx: number, cy: number) => placeOf({ cx, cy }, "shield");
const LONG = "Invented Longfellow Willow of the Northern Lantern";
/** A name, the kills and the shield's time, in each language. */
const LABELS = WORKSPACE_LANGUAGES.flatMap((language) => {
  const t = WORKSPACE_DICTIONARIES[language];
  const day = new Intl.DateTimeFormat(language, { weekday: "short", timeZone: "UTC" });
  const shield = fill(t["insights.map.shield.short"], {
    day: day.format(new Date("2026-11-27T12:00:00Z")),
    time: "23:40",
  });
  return [
    [language, ["Ash"]],
    [language, ["Dawn 8", "+38.7K", shield]],
    [language, [LONG, "+38.7K", shield]],
  ] as [string, string[]][];
});

describe("the check itself", () => {
  it("fails on a label whose house is cut off at the edge, beside a group (the review's two images)", () => {
    const box = (x: number, y: number): LabelBox => ({ x, y, w: 18, h: 10.4, ax: 0.5, ay: 0 });
    const lines = [["Dawn 8", "Shield: Fri 23:40"], []];
    const places = [shielded(-2, 37), group(18, 25)];
    const said = wrong(lines, places, [box(17, 32), null]);
    expect(said).toContain("0: its mark is cut off");
    expect(said).toContain("0: line 0 is nearer mark 1");
    expect(wrong([["Hazel 9", "+4.93K"]], [house(62, 103)], [box(58, 89)])).toContain(
      "0: its mark is cut off",
    );
  });

  it("fails on narrow text left loose in a wide box", () => {
    const loose: LabelBox = { x: 30, y: 47, w: 30, h: LINE, ax: 1, ay: 0.5 };
    const places = [house(25, 50), house(66, 50)];
    expect(wrong([["Ash"], []], places, [loose, null])).toContain("0: line 0 is nearer mark 1");
    expect(wrong([["Ash"], []], places, [{ ...loose, ax: 0 }, null])).toEqual([]);
  });
});

describe("a label at the edge", () => {
  const { reach } = EXTENT.house;
  const mid = 25;
  /** Each side and corner, by how far the point is inside it (negative: outside). */
  const spots = (d: number): [string, number, number][] => [
    ["left", d, mid],
    ["right", 100 - d, mid],
    ["top", mid, d],
    ["bottom", mid, 100 - d],
    ["top left", d, d],
    ["top right", 100 - d, d],
    ["bottom left", d, 100 - d],
    ["bottom right", 100 - d, 100 - d],
  ];

  it.each(LABELS)("keeps by a whole house on every side and corner (%s, %j)", (_, lines) => {
    for (const [where, x, y] of spots(reach + 0.01)) {
      const places = [house(x, y)];
      const boxes = labelsOf([lines], places, CASTLE);
      expect(boxes[0], where).not.toBeNull();
      expect(wrong([lines], places, boxes), where).toEqual([]);
    }
  });

  it.each(LABELS)("is hidden for a house cut off or outside (%s, %j)", (_, lines) => {
    for (const d of [reach - 0.01, 1, 0, -2, -reach, -20])
      for (const [where, x, y] of spots(d))
        expect(labelsOf([lines], [house(x, y)], CASTLE), `${where} ${d}`).toEqual([null]);
  });

  it.each(LABELS)("never reads as a group's close by, whole or cut off (%s, %j)", (_, lines) => {
    const around = Array.from({ length: 36 }, (_, n) => ({
      angle: ((n % 12) * Math.PI) / 6,
      far: [15.5, 18, 24][Math.floor(n / 12)] as number,
    }));
    const cases = spots(reach + 2).flatMap(([, x, y]) =>
      around.map(({ angle, far }) => [
        house(x, y),
        group(x + far * Math.cos(angle), y + far * Math.sin(angle)),
      ]),
    );
    const all = cases.map((places) => labelsOf([lines, []], places, CASTLE));
    cases.forEach((places, n) =>
      expect(wrong([lines, []], places, all[n] as (LabelBox | null)[])).toEqual([]),
    );
    const shown = all.filter(([box]) => box).length;
    expect(shown).toBeGreaterThan(0);
  });
});

describe("every label of a crowded map", () => {
  /** A repeatable alliance: a tight half and a spread half, with long names, kills and shields. */
  function crowd(seed: number, lines: string[]): SceneData {
    let n = seed;
    const next = () => (n = (n * 48_271) % 2_147_483_647) / 2_147_483_647;
    return {
      dots: Array.from({ length: 100 }, (_, i) => ({
        uid: i + 1,
        name: i % 7 === 0 ? LONG : `Invented ${i}`,
        x: Math.round(i % 2 ? 1 + next() * 999 : 300 + next() * 60),
        y: Math.round(i % 2 ? 1 + next() * 999 : 620 + next() * 60),
        kills: "+38.7K",
        band: "more",
        shield: i % 3 === 0 ? "on" : "unknown",
        shieldText: i % 3 === 0 ? (lines.at(-1) ?? null) : null,
        facts: [],
        href: "",
      })),
      absent: [],
      castle: { x: 500, y: 500 },
      clusters: [
        { label: "RIV · 94", tag: "RIV", count: "94", x: 520, y: 700 },
        { label: "MSH · 8", tag: "MSH", count: "8", x: 999, y: 999 },
        { label: "FAR · 9", tag: "FAR", count: "9", x: 90_000, y: 90_000 },
      ],
      hasGains: true,
      shields: true,
      reading: "1 end",
      readingIndex: 0,
      timeline: { url: "", event: 1 },
    };
  }

  /** Everything drawn in one view, as the scene hands it to `labelsOf`; `picked` is selected. */
  function sceneAt(data: SceneData, view: Frame, v: number) {
    const to = project(view);
    const marks = markersOf(data, view, START.filters);
    const picked = v % 2 ? v % Math.max(1, marks.length) : -1;
    const only = (m: Marker) => (m.members.length === 1 ? data.dots[m.members[0] as number] : null);
    const kind = (m: Marker) => (!only(m) ? "group" : only(m)?.shieldText ? "shield" : "house");
    const places = [
      ...marks.map((m, i) => placeOf(m, kind(m), i === picked)),
      ...data.clusters.map((c) => placeOf(to(c.x, c.y), "cluster")),
    ];
    const labels = [
      ...marks.map((m) => {
        const d = only(m);
        return d ? linesOf(d, data, START.layers) : [];
      }),
      ...data.clusters.map((c) => [c.label]),
    ];
    const whole = ({ cx, cy, reach }: Place) => Math.min(cx, cy, 100 - cx, 100 - cy) >= reach;
    const could = places.filter((p, i) => (labels[i]?.length ?? 0) > 0 && whole(p)).length;
    return { places, labels, could, boxes: labelsOf(labels, places, to(500, 500), picked) };
  }

  const VIEWS = [20, 45, 90, 180, 360, 700].flatMap((span) =>
    [1, 150, 330, 500, 777, 1000].flatMap((cx) =>
      [1, 310, 500, 650, 1000].map((cy) => ({ cx, cy, span })),
    ),
  );

  it.each(LABELS.filter(([, lines]) => lines.length === 3 && lines[0] !== LONG))(
    "keeps the rule at many zooms and positions, with any member selected (%s, %j)",
    (_, words) => {
      const scenes = [1, 2, 3, 4].flatMap((seed) => {
        const data = crowd(seed, words);
        return [frameIn({ level: "fit" }, data), ...VIEWS].map((view, v) => sceneAt(data, view, v));
      });
      for (const { labels, places, boxes } of scenes)
        expect(wrong(labels, places, boxes)).toEqual([]);
      const sum = (of: (s: (typeof scenes)[number]) => number) =>
        scenes.reduce((total, scene) => total + of(scene), 0);
      const shown = sum((scene) => scene.boxes.filter(Boolean).length);
      console.log(
        "SHARE",
        shown,
        sum((scene) => scene.could),
      );
      // Not by hiding them: most labels that could stand by a whole mark do.
      expect(shown / sum((scene) => scene.could)).toBeGreaterThan(0.5);
    },
  );
});
