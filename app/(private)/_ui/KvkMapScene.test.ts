// The KvK map's scene (D163 amendment 2026-11-28f): the castle large and centred at Fit, under the members
// and taking no tap; members too close together as one group whose list has them all, so a tap means one
// mark; kills as text; a shield with its scan's time; filters that match nobody; Find telling apart no
// place, not in the reading and no such member; what a place and a time are, in the sheet too; a member, zoom and filters kept across readings; pan and pinch.
// Invented names, places and kills.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Readout } from "@/app/_ui/charts/Readout";
import { WORKSPACE_DICTIONARIES, WORKSPACE_LANGUAGES } from "@/lib/private/dictionary";
import { kvkMapOf } from "@/lib/private/kvk-map";
import { throughOf } from "@/lib/private/kvk-map-through";
import { readingOf } from "@/lib/private/kvk-reading.test-helpers";

import { sceneOf, sceneWordsOf } from "./kvk-map-scene-data";
import { clusterAt } from "./kvk-map-true-scale.test-helpers";
import {
  alongAxis,
  axisOf,
  everyone,
  findOf,
  fitOf,
  frameIn,
  groupOf,
  HIT,
  markersOf,
  panned,
  project,
  sceneStep,
  START,
  zoomed,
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
function at(
  key: string | null,
  scans: "yes" | null = "yes",
  language: keyof typeof WORKSPACE_DICTIONARIES = "en",
  later: typeof readings = [],
) {
  const through = throughOf(
    [...readings, ...later].map((r) => readingOf(r.kind, r.at, r.members)),
    key,
  );
  if (!through) throw new Error("no reading");
  const map = kvkMapOf({ id: 354, at: WAR, live: true }, through, {
    scans: scans && [{ uid: 2, shielding: 1, scanAt: new Date("2026-11-21T01:40:00Z") }],
    roster: [{ uid: 2, power: 12_400_000, lastOnlineAt: new Date("2026-11-21T20:30:00Z") }],
    clusters: [{ unionId: 900_002, tag: "RIV", members: 94, x: 600, y: 300 }],
    clustersAt: WAR,
  });
  const copy = WORKSPACE_DICTIONARIES[language];
  const ctx = { map, t: copy, language, zone: "Etc/GMT+2" };
  return { data: sceneOf(ctx, "alpha"), words: sceneWordsOf(map, copy, language) };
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
describe("the castle and the fit view", () => {
  it("centres on the castle with everyone in view, also with nobody placed", () => {
    const f = fitOf(data);
    expect([f.cx, f.cy]).toEqual([500, 500]);
    for (const p of [...data.dots, ...data.clusters]) {
      const { cx, cy } = project(f)(p.x, p.y);
      expect(Math.min(cx, cy, 100 - cx, 100 - cy)).toBeGreaterThanOrEqual(0);
    }
    const empty = render(START, { ...data, dots: [], clusters: [] });
    expect(empty).toContain("data-castle");
    expect(empty).not.toMatch(/NaN|Infinity/);
  });

  it("is not widened past the grid by another alliance's centre outside it", () => {
    const far = { ...data, clusters: [clusterAt("FAR", 9, 90_000, 90_000)] };
    expect(fitOf(far).span).toBeLessThan(1_500);
    expect(markersOf(far, fitOf(far), START.filters).length).toBeGreaterThan(0);
  });

  it("draws the castle under the members, in a layer that takes no tap", () => {
    const plot = plotOf(render(START));
    expect(plot).toMatch(/<svg[^>]*pointer-events-none[^>]*><g data-castle/);
    expect(plot.indexOf("data-castle")).toBeLessThan(plot.search(/data-(?:at|group)=/));
    expect(plot).toContain("RIV · 94");
  });

  it("has the note beside the plot and outside anything to open, also with a sheet open, and nothing about distance", () => {
    const html = render(step(START, { type: "pick", i: 1 }));
    expect(html.split(t["insights.map.note"].slice(0, 60))).toHaveLength(3);
    expect(html.indexOf("data-note")).toBeLessThan(html.indexOf("data-level"));
    // Fit, +, −, Find and Names are over the plot; the filters are under it, closed.
    expect(html.indexOf('data-layer="names"')).toBeLessThan(html.indexOf("data-level"));
    expect(html.indexOf('<details class="mt-1"><summary')).toBeGreaterThan(
      html.indexOf("Map squares:"),
    );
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

  it("close their list once its members no longer share one mark: changed data, a zoom, a filter", () => {
    const one = { ...data, dots: data.dots.map((d) => ({ ...d, x: 500, y: 500 })) };
    const listed = sceneStep(one, START, { type: "group", members: [0, 1, 2, 3] });
    const said = /close together on the map/;
    expect(render(listed, one)).toMatch(said);
    // The same members, now apart: nothing may still say they are together.
    const apart = one.dots.map((d, i) => ({ ...d, x: 100 + i * 250 }));
    expect(render(listed, { ...one, dots: apart })).not.toMatch(said);
    // One of them is no longer placed.
    expect(render(listed, { ...one, dots: one.dots.slice(1) })).not.toMatch(said);
    // A zoom that parts them, and a filter that hides one.
    const near = { ...one, dots: one.dots.map((d, i) => ({ ...d, x: 500 + i * 3 })) };
    const wide = sceneStep(near, START, { type: "group", members: [0, 1, 2, 3] });
    const close = { level: "city" as const, cx: 504, cy: 500, span: 20 };
    expect(render({ ...wide, view: close }, near)).not.toMatch(said);
    // Another reading, also when its places are the same.
    expect(render(listed, { ...one, reading: "910 end" })).not.toMatch(said);
    expect(render(sceneStep(one, listed, { type: "band", value: "more" }), one)).not.toMatch(said);
  });

  it("draws a cluster's label only with its whole disc in the plot", () => {
    const at = (x: number) =>
      plotOf(render(START, { ...data, clusters: [clusterAt("MSH", 8, x, 620)] }));
    expect(at(600)).toContain("MSH · 8");
    expect(at(90_000)).not.toContain("MSH · 8");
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
      ["Fern", "not in this reading"],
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
      ["Tracker data from", "Sat, Nov 21, 10:15 ST (not the time of the place)"],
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

describe("a member's sheet on its own", () => {
  it("has the note, and says its times and the timeline's are not the places', in every language", () => {
    for (const language of WORKSPACE_LANGUAGES) {
      const copy = WORKSPACE_DICTIONARIES[language];
      const { data: scene, words: said } = at(null, "yes", language);
      const sheetOf = (state: SceneState) => {
        const html = renderToStaticMarkup(
          createElement(SceneView, {
            data: scene,
            words: said,
            state,
            dispatch: () => undefined,
          }),
        );
        return html.slice(html.indexOf("<dialog"));
      };
      const sheet = sheetOf(step(START, { type: "pick", i: 1 }));
      const note = sheet.indexOf(copy["insights.map.note"]);
      expect(note).toBeGreaterThan(0);
      expect(note).toBeLessThan(sheet.indexOf("<dl"));
      const times = copy["insights.map.times"];
      const [before, between, after] = sheet.split(times);
      expect(before).toContain("<h2");
      expect(between).toContain("<dl");
      // The timeline's own line is under its heading, before its rows.
      expect(between).toContain(copy["insights.map.timeline.head"]);
      expect(after).toContain(copy["insights.map.timeline.loading"]);
      expect(sheet.split(times)).toHaveLength(3);
      // The tracker's time says it in its own row too.
      const row = scene.dots[1]?.facts.find(([label]) => label === copy["insights.map.sheet.read"]);
      const end = { en: "(not the time of the place)", "pt-BR": "(não é a hora do lugar)" };
      const text = { ...end, fr: "(pas l’heure du lieu)", ru: "(не время места)" };
      expect(row?.[1].endsWith(text[language])).toBe(true);
    }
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
      absent: [{ ...dot, why: "not in this reading" }],
    };
    expect(render(cedar, gone)).toMatch(/<dialog[^]*Cedar/);
    expect(cedar.filters.band).toEqual(["more"]);
  });

  describe("when a later reading is stored and the same one stays open", () => {
    const key = "2026-11-21T12:15:00.000Z";
    const before = at(key);
    const after = at(key, "yes", "en", [
      {
        kind: "sample" as const,
        at: new Date("2026-11-21T12:30:00Z"),
        members: [m(2, "Aspen", 437, 110), m(3, "Cedar", 452, 200), m(7, "Ash", 440, 5)],
      },
    ]);
    it("keeps the zoom, filters, person, sheet and group, also when names and bands change", () => {
      const cedar = step(START, { type: "band", value: "more" }, { type: "find", i: 2 });
      expect(before.data.dots.find((d) => d.uid === 3)?.band).toBe("more");
      expect(after.data.dots.find((d) => d.uid === 3)?.band).toBe("fewer");
      for (const { data: scene } of [before, after]) {
        const html = render(cedar, scene);
        expect(html).toMatch(/data-level="city"[^]*<dialog[^]*Cedar/);
        expect(html).toMatch(/aria-pressed="true"[^>]*><span[^>]*>✓<\/span>More than/);
      }
      // At one place, so only the names and bands change.
      const [one, then] = [before, after].map(({ data: scene }) => ({
        ...scene,
        dots: scene.dots.map((d) => ({ ...d, x: 500, y: 500 })),
      })) as [SceneData, SceneData];
      const all = one.dots.map((_, i) => i);
      const group = sceneStep(one, START, { type: "group", members: all });
      expect(then.reading).toBe(one.reading);
      // Birch is now Aspen: the list has the same people, whatever their place in name order.
      const uids = (scene: SceneData, list: number[] | null) =>
        list?.map((i) => scene.dots[i]?.uid).sort();
      expect(uids(one, groupOf(one, group))).toEqual([1, 2, 3, 4]);
      expect(uids(then, groupOf(then, group))).toEqual([1, 2, 3, 4]);
    });

    it("says under the plot what may have changed", () => {
      const said = t["insights.map.changed"];
      const html = renderToStaticMarkup(
        createElement(SceneView, {
          ...after,
          state: step(START, { type: "shield", value: "not_seen" }),
          dispatch: () => undefined,
          notice: said,
        }),
      );
      // Nothing that a check can add is over the plot: it would push the plot down.
      expect(html.indexOf(t["insights.map.filter.none"])).toBeGreaterThan(
        html.indexOf("data-castle"),
      );
      const line = html.indexOf(t["insights.map.changed"]);
      expect(line).toBeGreaterThan(html.indexOf("Map squares:"));
      expect(html.slice(0, line)).toMatch(/<p role="status"[^>]*>$/);
      expect(html.indexOf("<details")).toBeGreaterThan(line);
    });
  });

  it("opens with nobody selected, and marks whoever is, alone or in a group, with two rings and no red", () => {
    const inReadout = (state: SceneState, initial: number | null) =>
      renderToStaticMarkup(
        createElement(Readout, {
          id: "kvk-map",
          items: data.dots.map((d) => ({ id: d.uid, label: d.name, line: "" })),
          initial,
          prompt: t["insights.map.prompt"],
          words: { earlier: "‹", later: "›" },
          children: createElement(SceneView, { data, words, state, dispatch: () => undefined }),
        }),
      );
    for (const state of [START, step(START, { type: "in" })]) {
      const none = inReadout(state, null);
      expect(none).not.toContain("data-selected");
      expect(none).toContain("Tap a house or use Find");
      const one = inReadout(state, 2);
      expect(one.match(/data-selected/g)).toHaveLength(1);
      expect(one).toMatch(/data-selected=""><circle[^>]*stroke-plum[^>]*><\/circle><circle/);
      expect(one).not.toContain("stroke-seal");
    }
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
