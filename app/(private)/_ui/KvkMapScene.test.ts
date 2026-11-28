// The KvK map's scene (D163 amendment 2026-11-28f): the castle large and centred at Fit, under the members
// and taking no tap; members too close together as one group whose list has them all, so a tap means one
// mark; kills as text; a shield with its scan's time; filters that match nobody; Find telling apart no
// place, not read and no such member; a member, zoom and filters kept across readings; pan and pinch.
// Invented names, places and kills.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Readout } from "@/app/_ui/charts/Readout";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { kvkMapOf } from "@/lib/private/kvk-map";
import { throughOf } from "@/lib/private/kvk-map-through";

import { sceneOf, sceneWordsOf } from "./kvk-map-scene-data";
import {
  alongAxis,
  axisOf,
  everyone,
  findOf,
  fitOf,
  frameIn,
  HIT,
  keepOutOf,
  labelsOf,
  markersOf,
  panned,
  project,
  sceneStep,
  START,
  zoomed,
  type Box,
  type SceneData,
  type SceneState,
} from "./kvk-map-view";
import { SceneView } from "./KvkMapScene";

const t = WORKSPACE_DICTIONARIES.en;
const WAR = new Date("2026-11-21T14:00:00Z");
const m = (uid: number, name: string, x: number | null, kills: number | null) => ({
  uid,
  name,
  x,
  y: x === null ? null : x + 180,
  kills,
  power: 1,
});
const readings = [
  {
    kind: "start" as const,
    at: new Date("2026-11-21T12:00:00Z"),
    members: [
      m(1, "Alder", 470, null),
      m(2, "Birch", 437, 50),
      m(3, "Cedar", 452, 50),
      m(4, "Dawn", 431, 50),
      m(6, "Fern", null, 50),
    ],
  },
  {
    kind: "sample" as const,
    at: new Date("2026-11-21T12:15:00Z"),
    members: [
      m(1, "Alder", 470, 70),
      m(2, "Birch", 437, 61),
      m(3, "Cedar", 452, 97),
      m(4, "Dawn", 431, 50),
      m(5, "Elm", null, 50),
    ],
  },
];
/** The scene at a reading, with Birch's shield scan unless `scans` is null (the war has started). */
function at(key: string | null, scans: "yes" | null = "yes") {
  const through = throughOf(readings, key);
  if (!through) throw new Error("no reading");
  const map = kvkMapOf({ id: 354, at: WAR, live: true }, through, {
    castle: { x: 440, y: 620 },
    scans: scans && [{ uid: 2, shielding: 1, scanAt: new Date("2026-11-21T01:40:00Z") }],
    roster: [{ uid: 2, power: 12_400_000, lastOnlineAt: new Date("2026-11-21T20:30:00Z") }],
    clusters: [{ tag: "RIV", members: 94, x: 600, y: 300 }],
    clustersAt: WAR,
  });
  const ctx = { map, t, language: "en" as const, zone: "Etc/GMT+2" };
  return { data: sceneOf(ctx, "alpha"), words: sceneWordsOf(map, t, "en") };
}
const { data, words } = at(null);
const render = (state: SceneState, d: SceneData = data) =>
  renderToStaticMarkup(
    createElement(SceneView, { data: d, words, state, dispatch: () => undefined }),
  );
const step = (s: SceneState, ...actions: Parameters<typeof sceneStep>[2][]) =>
  actions.reduce((acc, a) => sceneStep(data, acc, a), s);
/** The plot's own markup: from its level to the axes line under it. */
const plotOf = (html: string) =>
  html.slice(html.indexOf("data-level="), html.indexOf("Map squares:"));
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("the castle and the fit view", () => {
  it("centres on the castle with everyone in view, also with nobody placed", () => {
    const f = fitOf(data);
    expect([f.cx, f.cy]).toEqual([440, 620]);
    for (const p of [...data.dots, ...data.clusters]) {
      const { cx, cy } = project(f)(p.x, p.y);
      expect(Math.min(cx, cy, 100 - cx, 100 - cy)).toBeGreaterThanOrEqual(0);
    }
    const empty = render(START, { ...data, dots: [], clusters: [] });
    expect(empty).toContain("data-castle");
    expect(empty).not.toMatch(/NaN|Infinity/);
  });

  it("is not widened past the grid by another alliance's centre outside it", () => {
    const far = { ...data, clusters: [{ label: "FAR · 9", x: 90_000, y: 90_000 }] };
    expect(fitOf(far).span).toBeLessThan(1_500);
    expect(markersOf(far, fitOf(far), START.filters).length).toBeGreaterThan(0);
  });

  it("draws the castle under the members, in a layer that takes no tap", () => {
    const plot = plotOf(render(START));
    expect(plot).toMatch(/<svg[^>]*pointer-events-none[^>]*><g data-castle/);
    expect(plot.indexOf("data-castle")).toBeLessThan(plot.search(/data-(?:at|group)=/));
    expect(plot).toContain("RIV · 94");
  });

  it("has the note beside the plot and in the sheet, and nothing about distance", () => {
    const html = render(step(START, { type: "pick", i: 1 }));
    expect(html.split(t["insights.map.note"].slice(0, 60))).toHaveLength(3);
    expect(html).not.toMatch(/distance|Near|Mid-way|Far\b/);
  });
});

describe("the groups", () => {
  /** A repeatable spread of 100 members, half of them in tight clusters, some at one place. */
  const crowd = (seed: number): SceneData => {
    let n = seed;
    const next = () => (n = (n * 48_271) % 2_147_483_647) / 2_147_483_647;
    const dot = data.dots[0] as SceneData["dots"][number];
    const dots = Array.from({ length: 100 }, (_, i) => {
      const [x, y] = i % 2 ? [next() * 999, next() * 999] : [480 + next() * 9, 520 + next() * 9];
      return { ...dot, uid: i + 1, name: `Invented ${i}`, x: Math.round(x), y: Math.round(y) };
    });
    return { ...data, dots, absent: [] };
  };

  it("hold every member once, at least a tap target apart, at every zoom", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const d = crowd(seed);
      for (const span of [fitOf(d).span, 300, 60, 20]) {
        const all = markersOf(d, { cx: 500, cy: 500, span: 100_000 }, START.filters);
        expect(all.flatMap((g) => g.members).sort((a, b) => a - b)).toEqual(
          d.dots.map((_, i) => i),
        );
        const marks = markersOf(d, { cx: 485, cy: 525, span }, START.filters);
        marks.forEach((a, i) =>
          marks.slice(i + 1).forEach((b) => {
            expect(Math.hypot(a.cx - b.cx, a.cy - b.cy)).toBeGreaterThanOrEqual(HIT);
          }),
        );
      }
    }
  });

  it("open a list of their members, and the one chosen opens", () => {
    const one = { ...data, dots: data.dots.map((d) => ({ ...d, x: 500, y: 500 })) };
    const plot = plotOf(render(START, one));
    expect(plot).toContain('data-group="0,1,2,3"');
    const listed = sceneStep(one, START, { type: "group", members: [0, 1, 2, 3] });
    const html = render(listed, one);
    expect(html).toContain("4 members close together on the map");
    for (const name of ["Alder", "Birch", "Cedar", "Dawn"])
      expect(html).toMatch(new RegExp(`min-h-11[^>]*><bdi[^>]*>${name}</bdi>`));
    expect(sceneStep(one, listed, { type: "pick", i: 2 })).toMatchObject({
      selected: 3,
      group: null,
    });
  });

  it("take no label over another label or another mark", () => {
    const d = crowd(7);
    const marks = markersOf(d, { cx: 500, cy: 500, span: 400 }, START.filters);
    const boxes = labelsOf(
      marks.map((g) => (g.members.length === 1 ? ["Invented name", "+1.2K"] : [])),
      marks,
      { cx: 50, cy: 50 },
    );
    const drawn = boxes.filter((b) => b !== null);
    expect(drawn.length).toBeGreaterThan(0);
    drawn.forEach((a, i) => drawn.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)));
  });

  it("keep a label off the castle while another spot is free", () => {
    const castle = { cx: 50, cy: 50 };
    const [box] = labelsOf([["Ash"]], [{ cx: 68, cy: 50 }], castle);
    expect(box && overlaps(box, keepOutOf(castle))).toBe(false);
  });
});

describe("kills, shields, filters and Find", () => {
  const close = step(START, { type: "in" });

  it("shows kills as text with the band's mark by default, and neither at Start", () => {
    expect(data.dots.map((d) => [d.name, d.kills])).toEqual([
      ["Alder", null],
      ["Birch", "+11"],
      ["Cedar", "+47"],
      ["Dawn", "0"],
    ]);
    const plot = plotOf(render(close));
    expect(plot).toContain(">+47</bdi>");
    expect(plot).toContain("fill-plum");
    expect(plotOf(render(step(close, { type: "layer", key: "kills" })))).not.toContain("+47");
    const start = at("start").data;
    expect([start.hasGains, start.dots.some((d) => d.kills !== null)]).toEqual([false, false]);
    expect(render(START, start)).not.toContain('data-layer="kills"');
  });

  it("draws a shield seen with its scan's time, no ring without one, and nothing once the war starts", () => {
    const plot = plotOf(render(close));
    expect(plot).toContain("Shield: Fri 23:40");
    expect(plot.match(/data-glyph="shield"/g)).toHaveLength(1);
    const facts = (d: SceneData) => new Map(everyone(d).find((p) => p.uid === 2)?.facts);
    expect(facts(data).get("Shield")).toBe("shield seen, shield scan of Fri, Nov 20, 23:40 ST");
    expect(new Map(data.dots[0]?.facts).get("Shield")).toBe("no reading");
    const war = at(null, null).data;
    expect(facts(war).has("Shield")).toBe(false);
    const html = render(step(START, { type: "shield", value: "on" }, { type: "in" }), war);
    expect(html).not.toMatch(/Shield: |data-glyph="shield"|data-layer="shields"|shield seen/);
    // A shield filter chosen before the war hides nobody after it.
    expect(html).toContain("Cedar");
  });

  it("says when the filters match nobody and offers to clear them", () => {
    const none = step(START, { type: "band", value: "none" }, { type: "shield", value: "on" });
    expect(render(none)).toMatch(/No member on the map matches the filters\.<button[^>]*>Clear/);
    expect(render(step(none, { type: "clear" }))).not.toContain("No member on the map");
  });

  it("finds members by part of a name, placed or not, each with why they have no marker", () => {
    expect(findOf(everyone(data), "ED")).toEqual([2]);
    expect(findOf(everyone(data), " ")).toEqual([]);
    expect(findOf(everyone(data), "Zed")).toEqual([]);
    expect(data.absent.map((p) => [p.name, p.why])).toEqual([
      ["Elm", "no place stored at this reading"],
      ["Fern", "not read at this time"],
    ]);
    expect(step(START, { type: "find", i: 2 })).toMatchObject({
      selected: 3,
      view: { level: "city", cx: 452, cy: 632 },
    });
    expect(step(START, { type: "find", i: 4 })).toMatchObject({
      selected: 5,
      view: { level: "fit" },
    });
  });

  it("lists a member's facts, with the tracker's read time apart from the place", () => {
    expect(data.dots[1]?.facts).toEqual([
      ["Last known place", "X 437, Y 617"],
      ["Tracker read at", "Sat, Nov 21, 10:15 ST"],
      ["Might", "12.4M"],
      ["Kills gained since Start", "11"],
      ["Since the previous reading", "11"],
      ["Shield", "shield seen, shield scan of Fri, Nov 20, 23:40 ST"],
      ["Last seen in game", "Sat, Nov 21, 18:30 ST"],
    ]);
    const html = render(step(START, { type: "pick", i: 1 }));
    expect(html).toContain('href="/w/alpha/members?m=2"');
    // The timeline is asked for when the sheet opens: the page carries nobody's.
    expect(html).toContain("Loading the readings…");
    expect(JSON.stringify(data)).not.toContain("Start 10:00");
  });
});

describe("moving the map", () => {
  it("keeps the member, zoom and filters when the reading changes or did not read them", () => {
    const cedar = step(START, { type: "band", value: "more" }, { type: "find", i: 2 });
    const next = { ...data, dots: data.dots.slice(1) };
    expect(render(cedar, next)).toMatch(/data-level="city"[^]*<dialog[^]*Cedar/);
    const dot = data.dots[2] as SceneData["dots"][number];
    const gone = {
      ...data,
      dots: data.dots.filter((d) => d.uid !== 3),
      absent: [{ ...dot, why: "not read at this time" }],
    };
    expect(render(cedar, gone)).toMatch(/<dialog[^]*Cedar/);
    expect(cedar.filters.band).toEqual(["more"]);
  });

  it("marks the readout's member, alone or in a group", () => {
    const inReadout = (state: SceneState) =>
      plotOf(
        renderToStaticMarkup(
          createElement(Readout, {
            id: "kvk-map",
            items: data.dots.map((d) => ({ id: d.uid, label: d.name, line: "" })),
            initial: 2,
            words: { earlier: "‹", later: "›" },
            children: createElement(SceneView, { data, words, state, dispatch: () => undefined }),
          }),
        ),
      );
    for (const state of [START, step(START, { type: "in" })])
      expect(inReadout(state).match(/stroke-seal/g)).toHaveLength(1);
  });

  it("zooms round the fingers, back out to Fit, and stays on the grid", () => {
    const home = step(START, { type: "in" }).view;
    const at = { cx: 20, cy: 70 };
    const under = (view: SceneState["view"]) => {
      const f = frameIn(view, data);
      return [f.cx + ((at.cx - 50) * f.span) / 100, f.cy - ((at.cy - 50) * f.span) / 100];
    };
    const nearer = zoomed(home, data, 1.5, at);
    under(nearer).forEach((v, i) => expect(v).toBeCloseTo(under(home)[i] as number, 6));
    expect(zoomed(home, data, 0.01, at)).toEqual({ level: "fit" });
    expect(panned(nearer, 1e6, 0)).toMatchObject({ cx: 1 });
    expect(panned(nearer, -1e6, 0)).toMatchObject({ cx: 1000 });
  });

  it("leaves a vertical one-finger swipe to the page and pans a sideways one or a mouse", () => {
    expect(render(START).match(/<div[^>]*data-level="fit"[^>]*>/)?.[0]).toContain("touch-pan-y");
    expect(axisOf("touch", 3, 20)).toBeNull();
    expect(axisOf("touch", 20, 3)).toBe("sideways");
    expect(alongAxis("sideways", 20, 3)).toEqual({ dx: 20, dy: 0 });
    expect(axisOf("mouse", 3, 20)).toBe("any");
  });
});
