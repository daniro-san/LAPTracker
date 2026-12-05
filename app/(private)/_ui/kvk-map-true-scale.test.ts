// The KvK map at true scale (issue 928, map A2): footprints and one scale on both axes, the limits and Fit,
// the castle's arrow and "map views away" in 8 directions, the marks' grouping, which gestures the map takes,
// and the scene's castle line. Invented places and names.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { kvkMapOf } from "@/lib/private/kvk-map";
import { throughOf } from "@/lib/private/kvk-map-through";
import { readingOf } from "@/lib/private/kvk-reading.test-helpers";

import { GhostContext, type GhostHost } from "./GhostPlace";
import { RING } from "./kvk-map-art-size";
import { marksOf } from "./kvk-map-marks";
import { sceneOf, sceneWordsOf } from "./kvk-map-scene-data";
import { scaleBar } from "./kvk-map-sheet";
import {
  CASTLE_HALF,
  castleAway,
  castleTicks,
  clampCam,
  fitAllOf,
  fitOf,
  foundAt,
  fromTransform,
  gestureOf,
  HALF,
  HIT_PX,
  keptInView,
  limitsOf,
  projectIn,
  PX,
  toTransform,
  TURRETS,
  type Camera,
} from "./kvk-map-true-scale";
import { data, dot, WIDE } from "./kvk-map-true-scale.test-helpers";
import { START, type SceneDot } from "./kvk-map-view";
import { TimelineTable } from "./KvkMapTimeline";
import { TrueSceneView } from "./KvkMapTrueScale";

describe("true scale", () => {
  it("draws a place 3 × 3 tiles and the castle with its turrets 21 × 21, on one scale for X and Y", () => {
    expect(2 * HALF).toBe(3);
    expect(2 * CASTLE_HALF).toBe(21);
    // Confirmed in the game: the castle covers tiles 490–510, and each 3 × 3 turret fills one of its corners.
    const tiles = (c: number, half: number) => [c - half + 0.5, c + half - 0.5];
    expect(tiles(500, CASTLE_HALF)).toEqual([490, 510]);
    expect(TURRETS.map((t) => [tiles(500 + t.dx, HALF), tiles(500 + t.dy, HALF)])).toEqual([
      [
        [490, 492],
        [490, 492],
      ],
      [
        [490, 492],
        [508, 510],
      ],
      [
        [508, 510],
        [508, 510],
      ],
      [
        [508, 510],
        [490, 492],
      ],
    ]);
    const cam = { cx: 500, cy: 500, s: 7 };
    const at = projectIn(cam, WIDE);
    const [o, east, north] = [at(500, 500), at(503, 500), at(500, 503)];
    expect(east.cx - o.cx).toBeCloseTo(21);
    expect(o.cy - north.cy).toBeCloseTo(21);
    expect(fromTransform(toTransform(cam, WIDE), WIDE)).toEqual(cam);
  });

  it("zooms from the whole grid with Fit's margin on the shorter side to 10 tiles across a phone's plot", () => {
    // The closest zoom is the prototype's: about 29 px a tile on every plot, never more than the plot's side.
    expect(limitsOf(WIDE)).toEqual({ min: (600 - 24 * PX) / 1000, max: (100 * PX) / 10 });
    expect(clampCam({ cx: 500, cy: 500, s: 100 }, WIDE).s).toBeCloseTo(29.3);
    expect(limitsOf({ w: 240, h: 240 }).max).toBe(24);
  });

  it("Find goes to the closest zoom, Scale 2 coordinates, centred on the member (owner, 2026-11-30)", () => {
    for (const size of [{ w: 272, h: 272 }, WIDE]) {
      const cam = foundAt({ x: 312, y: 688 }, size);
      expect(cam).toEqual({ cx: 312, cy: 688, s: limitsOf(size).max });
      expect(scaleBar(cam).n).toBe(2);
    }
  });

  it("centres the grid on an axis where it is narrower than the plot, and never shows past its edge else", () => {
    expect(clampCam({ cx: 10, cy: 10, s: 0.6 }, WIDE)).toEqual({ cx: 500.5, cy: 500.5, s: 0.6 });
    // 1200 px at 2 px a tile is 600 tiles: the centre stays 300 tiles inside the grid's edge.
    expect(clampCam({ cx: 10, cy: 990, s: 2 }, WIDE)).toEqual({ cx: 300.5, cy: 850.5, s: 2 });
  });

  it("fits on the castle with every footprint inside the plot on both axes", () => {
    const d = data([dot(1, 420, 610), dot(2, 590, 455)]);
    const cam = fitOf(d, WIDE);
    expect([cam.cx, cam.cy]).toEqual([500, 500]);
    const at = projectIn(cam, WIDE);
    for (const p of d.dots) {
      const [a, b] = [at(p.x - HALF, p.y + HALF), at(p.x + HALF, p.y - HALF)];
      expect(a.cx).toBeGreaterThanOrEqual(0);
      expect(a.cy).toBeGreaterThanOrEqual(0);
      expect(b.cx).toBeLessThanOrEqual(WIDE.w);
      expect(b.cy).toBeLessThanOrEqual(WIDE.h);
    }
  });

  it("holds the war room's planned cities in Fit", () => {
    const city = { x: 120, y: 880, tags: ["[LNK]"], own: false };
    const d = { ...data([dot(1, 495, 505), dot(2, 505, 495)]), room: { cities: [city] } };
    for (const cam of [fitOf(d, WIDE), fitAllOf(d, WIDE)]) {
      const at = projectIn(cam, WIDE)(city.x, city.y);
      expect(at.cx).toBeGreaterThanOrEqual(0);
      expect(at.cy).toBeGreaterThanOrEqual(0);
    }
  });

  it("draws a place on the grid's corner whole, with its mark's room, at the whole-grid Fit", () => {
    const d = data([dot(1, 1, 1000), dot(2, 1000, 1)]);
    for (const size of [WIDE, { w: 360, h: 360 }]) {
      const at = projectIn(fitOf(d, size), size);
      const [a, b] = [at(1 - HALF, 1000 + HALF), at(1000 + HALF, 1 - HALF)];
      const room = (RING / 2) * PX;
      expect(Math.min(a.cx, a.cy)).toBeGreaterThanOrEqual(room - 0.01);
      expect(b.cx).toBeLessThanOrEqual(size.w - room + 0.01);
      expect(b.cy).toBeLessThanOrEqual(size.h - room + 0.01);
    }
  });
});

describe("the castle's arrow and line", () => {
  const S = 10;
  // The view's centre, from the castle, in tiles: 240 east is 2 plot widths, 120 north 2 plot heights.
  const views: [string, number, number, number][] = [
    ["east", 240, 0, 2],
    ["west", -150, 0, 1],
    ["north", 0, 120, 2],
    ["south", 0, -95, 2],
    ["north-east", 240, 120, 2],
    ["north-west", -90, 150, 3],
    ["south-east", 330, -60, 3],
    ["south-west", -100, -100, 2],
  ];
  it.each(views)(
    "the view %s of the castle: the larger offset in plot widths or heights",
    (_, x, y, n) => {
      const cam = { cx: 500 + x, cy: 500 + y, s: S };
      const away = castleAway(cam, WIDE, { x: 500, y: 500 });
      expect(away?.views).toBe(n);
      // The arrow is inside the plot, on the line from its middle towards the castle.
      const at = away?.at ?? { cx: -1, cy: -1 };
      expect(at.cx).toBeGreaterThan(0);
      expect(at.cx).toBeLessThan(WIDE.w);
      expect(at.cy).toBeGreaterThan(0);
      expect(at.cy).toBeLessThan(WIDE.h);
      const toCastle = Math.atan2(y * S, -x * S);
      expect(((away?.angle ?? 0) * Math.PI) / 180).toBeCloseTo(toCastle);
    },
  );

  it("says nothing while a turret's corner is on the plot, and 1 just past it", () => {
    // The plot's right edge is 60 tiles east of the centre; the castle's west edge is 10.5 west of its point.
    const edge = (cx: number) => castleAway({ cx, cy: 500, s: S }, WIDE, { x: 500, y: 500 });
    expect(edge(500 - 60 - CASTLE_HALF + 0.1)).toBeNull();
    expect(edge(500 - 60 - CASTLE_HALF - 0.1)?.views).toBe(1);
  });

  it("marks the castle's X and Y below and left of the plot while it is in view, never with its arrow", () => {
    const castle = { x: 500, y: 500 };
    expect(castleTicks({ cx: 500, cy: 500, s: S }, WIDE, castle)).toEqual({
      across: 600,
      down: 300,
    });
    // Its square still on the plot, its point past the right edge: the Y mark only.
    expect(castleTicks({ cx: 500 - 65, cy: 500, s: S }, WIDE, castle)).toEqual({
      across: null,
      down: 300,
    });
    expect(castleTicks({ cx: 500 + 150, cy: 500, s: S }, WIDE, castle)).toBeNull();
  });
});

describe("the marks", () => {
  const S = 1;
  // Away from the castle, whose drawing no mark may cover.
  const cam: Camera = { cx: 500, cy: 300, s: S };
  const none = { band: [], shield: [] };
  const marks = (dots: SceneDot[]) => marksOf(data(dots), cam, WIDE, none);

  it("are one mark nearer than a tap target, and two at a tap target or more", () => {
    const step = Math.floor(HIT_PX);
    expect(marks([dot(1, 500, 300), dot(2, 500 + step, 300)])).toHaveLength(1);
    expect(marks([dot(1, 500, 300), dot(2, 500 + step + 1, 300)])).toHaveLength(2);
  });

  it("put a group's mark on its member nearest the group's average place, never between places", () => {
    const [m] = marks([dot(1, 500, 300), dot(2, 520, 300), dot(3, 540, 300)]);
    expect(m).toMatchObject({ members: [0, 1, 2] });
    expect(projectIn(cam, WIDE)(520, 300)).toEqual({ cx: m?.cx, cy: m?.cy });
  });

  it("keep a mark where it was when moving it would come within a tap target of another, then regroup", () => {
    // 2 and 3 join 1's mark and 4 starts its own; the middle member, 2, is 40 px from 4, so the mark stays on
    // 1. Each member then joins the nearest mark: 3 is nearer 4.
    const got = marks([dot(1, 500, 300), dot(2, 520, 300), dot(3, 540, 300), dot(4, 560, 300)]);
    expect(got.map((m) => [m.cx, m.members])).toEqual([
      [600, [0, 1]],
      [660, [2, 3]],
    ]);
  });
});

describe("gestures", () => {
  const ev = (type: string, o: object = {}) => ({ type, ...o }) as unknown as Event;
  it("leave a plain wheel and one finger to the page", () => {
    expect(gestureOf(ev("wheel", { ctrlKey: false, metaKey: false }))).toBe(false);
    expect(gestureOf(ev("touchstart", { touches: [1] }))).toBe(false);
  });
  it("take Ctrl or ⌘ with the wheel, two fingers and a main-button drag", () => {
    expect(gestureOf(ev("wheel", { ctrlKey: true, metaKey: false }))).toBe(true);
    expect(gestureOf(ev("wheel", { ctrlKey: false, metaKey: true }))).toBe(true);
    expect(gestureOf(ev("touchstart", { touches: [1, 2] }))).toBe(true);
    expect(gestureOf(ev("mousedown", { button: 0, ctrlKey: false }))).toBe(true);
    expect(gestureOf(ev("mousedown", { button: 2, ctrlKey: false }))).toBe(false);
  });
  it("take one finger in the expanded layer only, where there is no page to scroll", () => {
    expect(gestureOf(ev("touchstart", { touches: [1] }), true)).toBe(true);
    expect(gestureOf(ev("touchstart", { touches: [1] }), false)).toBe(false);
    expect(gestureOf(ev("wheel", { ctrlKey: false, metaKey: false }), true)).toBe(false);
  });
});

describe("the scene's castle line", () => {
  const t = WORKSPACE_DICTIONARIES.en;
  const reading = readingOf("start", new Date("2026-11-21T12:00:00Z"), [
    { uid: 1, name: "Alder", x: 420, y: 610, kills: null, power: 1 },
  ]);
  const through = throughOf([reading], null);
  if (!through) throw new Error("no reading");
  const map = kvkMapOf({ id: 354, at: new Date("2026-11-21T14:00:00Z"), live: false }, through);
  const scene = sceneOf({ map, t, language: "en", zone: "Etc/GMT+2" }, "alpha");
  const words = sceneWordsOf(map, t, "en");
  const render = (cam: Camera) =>
    renderToStaticMarkup(
      createElement(TrueSceneView, {
        data: scene,
        words,
        state: START,
        dispatch: () => undefined,
        view: { size: WIDE, cam },
      }),
    );

  it("names the map views to the castle off the plot, with its arrow, and nothing in view", () => {
    const off = render({ cx: 500 + 150, cy: 500, s: 10 });
    expect(off).toContain("Castle: 1 map view away");
    expect(off).toContain("data-castle-arrow");
    const near = render({ cx: 500, cy: 500, s: 10 });
    expect(near).not.toContain("map view");
    expect(near).not.toContain("data-castle-arrow");
    expect(near).toContain('data-castle-line=""');
    // The castle's X and Y tabs, on the frame outside the plot, only while it is in view.
    expect(near).toContain('data-castle-tick="across"');
    expect(near).toContain('data-castle-tick="down"');
    expect(off).not.toContain("data-castle-tick=");
    // How to zoom is in the fold under the map (issue 913, KvkMapBody.tsx `HowTo`), not over the plot.
    expect(off).not.toContain("Ctrl or ⌘ with the wheel, or two fingers");
  });
});

describe("a member through the readings (issue 1044)", () => {
  const t = WORKSPACE_DICTIONARIES.en;
  const reading = readingOf("sample", new Date("2026-11-21T14:15:00Z"), [
    { uid: 1, name: "Alder", x: 420, y: 610, kills: null, power: 1 },
  ]);
  const through = throughOf([reading], null);
  if (!through) throw new Error("no reading");
  const map = kvkMapOf({ id: 354, at: new Date("2026-11-21T14:00:00Z"), live: false }, through);
  const scene = sceneOf({ map, t, language: "en", zone: "Etc/GMT+2" }, "alpha");
  const words = sceneWordsOf(map, t, "en");
  const follow = {
    trail: [],
    ghost: null,
    words: { ...words.ghost, mud: words.mud },
    hide: () => undefined,
  };
  // One pixel per tile, centred on the castle: tile (x, y) is drawn at (600 + x − 500, 300 − y + 500).
  const cam = { cx: 500, cy: 500, s: 1 };
  const render = (o: Partial<Parameters<typeof TrueSceneView>[0]>) =>
    renderToStaticMarkup(
      createElement(TrueSceneView, {
        data: scene,
        words,
        state: START,
        dispatch: () => undefined,
        view: { size: WIDE, cam },
        ...o,
      }),
    );

  it("keeps the chosen member's new place in view at the same zoom, and leaves a view that shows it", () => {
    const near = { cx: 500, cy: 500, s: 4 };
    expect(keptInView(near, WIDE, [{ x: 520, y: 510 }])).toBeNull();
    expect(keptInView(near, WIDE, [{ x: 800, y: 300 }])).toEqual({ cx: 800, cy: 300, s: 4 });
    // An older place with the newest one: both on the plot, zoomed out only as far as they need.
    const both = keptInView(near, WIDE, [
      { x: 400, y: 500 },
      { x: 800, y: 500 },
    ]);
    expect(both && { cx: both.cx, cy: both.cy }).toEqual({ cx: 600, cy: 500 });
    expect(
      both &&
        keptInView(both, WIDE, [
          { x: 400, y: 500 },
          { x: 800, y: 500 },
        ]),
    ).toBeNull();
  });

  it("draws the trail up to the reading shown: a square at the first, a dot per reading, a ring at this one", () => {
    const trail = [
      { i: 0, x: 400, y: 400, time: "14:00" },
      { i: 1, x: 450, y: 450, time: "14:15" },
      { i: 2, x: 480, y: 480, time: "14:30" },
    ];
    const html = render({ data: { ...scene, readingIndex: 1 }, follow: { ...follow, trail } });
    expect(html).toContain('points="500,400 550,350"');
    expect(html.match(/data-trail-start=""/g)).toHaveLength(1);
    expect(html.match(/data-trail-dot=""/g)).toHaveLength(1);
    expect(html).toMatch(/data-trail-now="" cx="550" cy="350"/);
    // The later reading's place is not drawn.
    expect(html).not.toMatch(/580,320|cx="580"/);
    expect(render({ data: { ...scene, readingIndex: 1 }, follow })).not.toContain("data-trail");
  });

  it("draws a tapped place see-through with its label and the mud, and the member's newest place stays solid", () => {
    const html = render({ follow: { ...follow, ghost: { x: 520, y: 500, time: "12:05" } } });
    expect(html).toMatch(/data-ghost="" x="[\d.]+" y="[\d.]+".*stroke-dasharray="4 3"/);
    expect(html).toContain("Place at 12:05 ST, not where they are now · In the mud");
    expect(html).toContain("Hide older place");
    expect(html).toContain('data-at="0"');
    expect(render({ follow })).not.toContain("data-ghost");
  });

  it("makes a written place with its time a 44 px button only where a map can show it", () => {
    const data: Parameters<typeof TimelineTable>[0]["data"] = {
      rows: [],
      places: [
        [
          "X 401, Y 601",
          "Alliance reading, 12:15 ST",
          "Server not known",
          { x: 401, y: 601, time: "12:15" },
        ],
      ],
      trail: [],
    };
    const table = (host: GhostHost | null) =>
      renderToStaticMarkup(
        createElement(
          GhostContext,
          { value: host },
          createElement(TimelineTable, { data, words: words.timeline }),
        ),
      );
    const host = { show: () => undefined, words: { ...words.ghost, mud: words.mud } };
    expect(table(host)).toMatch(/<button[^>]*data-ghost-place=""[^>]*min-h-11[^>]*>X 401, Y 601</);
    expect(table(host)).toContain("Tap a place to see it on the map");
    expect(table(null)).not.toContain("data-ghost-place");
    expect(table(null)).toContain("X 401, Y 601");
  });
});
