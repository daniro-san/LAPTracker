// The A2 review panel's last rules (rounds 2 and 3, 2026-11-30), on the prototype's invented cases: no two
// marks nearer than a tap target; a ring set off the castle stands at most a tap target beyond its box, with a
// callout that crosses no mark; other alliances' labels never cover a member's mark and are drawn over the
// buildings. At 360 px (a 272 px plot, as measured) and at 200 % text (a 208 px one). Invented names and places only.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { kvkMapOf } from "@/lib/private/kvk-map";
import { throughOf } from "@/lib/private/kvk-map-through";
import { readingOf } from "@/lib/private/kvk-reading.test-helpers";

import { many, saturday } from "./kvk-map-a2-cases.test-helpers";
import { ENGRAVED } from "./kvk-map-art-size";
import {
  castleBox,
  MARK_BODY,
  marksOf,
  OTHER_MOVE_TILES,
  othersAt,
  shortOf,
  toBox,
  toSegment,
} from "./kvk-map-marks";
import { sceneWordsOf } from "./kvk-map-scene-data";
import { fitOf, gridBox, HIT_PX, projectIn, PX, type Size } from "./kvk-map-true-scale";
import { clusterAt, data, dot, WIDE } from "./kvk-map-true-scale.test-helpers";
import { START, type Marker, type SceneData } from "./kvk-map-view";
import { tagsOf } from "./KvkMapMarks";
import { TrueSceneView } from "./KvkMapTrueScale";

const PHONE: Size = { w: 272, h: 272 };
const LARGE_TEXT: Size = { w: 208, h: 208 };
const none = START.filters;
const far = (a: { cx: number; cy: number }, b: { cx: number; cy: number }) =>
  Math.hypot(a.cx - b.cx, a.cy - b.cy);
/** The panel's faralliance case: an alliance of 70 at (960, 40), one far member, the rest by the castle. */
const farAlliance = () =>
  data(
    [
      ...saturday().dots.filter((d) => Math.max(Math.abs(d.x - 500), Math.abs(d.y - 500)) < 120),
      dot(999, 985, 18),
    ],
    [clusterAt("FAR", 70, 960, 40)],
  );

/** The desk's English words for the scene. */
const words = (() => {
  const through = throughOf(
    [
      readingOf("start", new Date("2026-11-21T12:00:00Z"), [
        { uid: 1, name: "Alder", x: 420, y: 610, kills: null, power: 1 },
      ]),
    ],
    null,
  );
  if (!through) throw new Error("no reading");
  return sceneWordsOf(
    kvkMapOf({ id: 354, at: new Date("2026-11-21T14:00:00Z"), live: false }, through),
    WORKSPACE_DICTIONARIES.en,
    "en",
  );
})();

const atFit = (d: SceneData, size: Size, zoom = 1) => {
  const fit = fitOf(d, size);
  const cam = { ...fit, s: fit.s * zoom };
  return { cam, marks: marksOf(d, cam, size, none) };
};

describe("the marks at Fit (panel, rounds 2 and 3)", () => {
  for (const [name, make] of [
    ["saturday", saturday],
    ["many", many],
  ] as const)
    for (const [text, size, zoom] of [
      ["normal text", PHONE, 1],
      ["200 % text", LARGE_TEXT, 1],
      ["normal text, 2× Fit", PHONE, 2],
      ["normal text, 4× Fit", PHONE, 4],
    ] as const)
      it(`${name}, ${text}: no two marks nearer than a tap target; a moved ring's callout is short and crosses no mark`, () => {
        const d = make();
        const { cam, marks } = atFit(d, size, zoom);
        const box = castleBox(cam, size, d.castle);
        marks.forEach((a, i) =>
          marks
            .slice(i + 1)
            .forEach((b) =>
              expect(far(a, b), `${a.members[0]}–${b.members[0]}`).toBeGreaterThanOrEqual(
                HIT_PX - 0.001,
              ),
            ),
        );
        for (const m of marks.filter((k) => k.place)) {
          // A ring set off the castle (its place on the castle's drawing) stands at most a tap target beyond it.
          if (toBox(m.place as Marker, box) < HIT_PX / 2)
            expect(toBox(m, box)).toBeLessThanOrEqual(HIT_PX + 0.001);
          for (const o of marks)
            if (o !== m)
              expect(
                toSegment(o, m, shortOf(m.place as Marker, m)),
                `${m.members[0]} over ${o.members[0]}`,
              ).toBeGreaterThanOrEqual(MARK_BODY);
        }
      });
});

describe("a ring near the castle (panel, round 4)", () => {
  const DESKTOP: Size = { w: 1130, h: 660 };
  for (const [text, size] of [
    ["normal text", PHONE],
    ["200 % text", LARGE_TEXT],
  ] as const)
    it(`many, ${text}: every ring stands within two tap targets of each of its members' places`, () => {
      const d = many();
      const { cam, marks } = atFit(d, size);
      const to = projectIn(cam, size);
      for (const m of marks)
        for (const i of m.members) {
          const dot = d.dots[i] as SceneData["dots"][number];
          expect(
            far(m, to(dot.x, dot.y)),
            `${m.members.length} ring, member ${i}`,
          ).toBeLessThanOrEqual(2 * HIT_PX);
        }
    });

  /** Every callout's ring whose place is outside the castle's box, with that box's middle. */
  const callouts = (d: SceneData, size: Size, zoom: number) => {
    const { cam, marks } = atFit(d, size, zoom);
    const box = castleBox(cam, size, d.castle);
    const c = { cx: box.x + box.w / 2, cy: box.y + box.h / 2 };
    return marks.flatMap((m) =>
      m.place && toBox(m.place, box) > 0 ? [{ m, place: m.place, c }] : [],
    );
  };

  it("never sets a callout's ring across the castle from a place outside its box", () => {
    const cases = [saturday, many].flatMap((make) =>
      [PHONE, LARGE_TEXT, DESKTOP].flatMap((size) =>
        [1, 2, 4].flatMap((zoom) => callouts(make(), size, zoom)),
      ),
    );
    for (const { m, place, c } of cases)
      expect((m.cx - c.cx) * (place.cx - c.cx) + (m.cy - c.cy) * (place.cy - c.cy)).toBeGreaterThan(
        0,
      );
  });
});

describe("a ring set off the castle (panel, round 3)", () => {
  it("never stands more than a tap target beyond the castle's box, even where every spot that near is taken", () => {
    // Eight buildings on a circle 62 px round the castle, between the ring's direction and its neighbours, each
    // more than a tap target from the ring's members: no spot within the cap, nor against the castle's edge,
    // is a tap target from all of them, so the ring stays and never goes further out.
    const ONE = { cx: 500, cy: 500, s: 1 };
    const round = Array.from({ length: 8 }, (_, n) => {
      const a = ((n + 0.5) * Math.PI) / 4;
      return dot(n + 10, Math.round(500 + 62 * Math.cos(a)), Math.round(500 + 62 * Math.sin(a)));
    });
    const d = data([dot(1, 512, 488), dot(2, 513, 487), ...round]);
    const marks = marksOf(d, ONE, WIDE, none);
    const box = castleBox(ONE, WIDE, d.castle);
    for (const m of marks.filter((k) => k.place))
      expect(toBox(m, box)).toBeLessThanOrEqual(HIT_PX + 0.001);
  });
});

describe("a ring's callout (panel, round 3)", () => {
  it("crosses no mark short of its +, even beside a building inside the castle's box", () => {
    // Zoomed out, the mud (450–550) is smaller than the castle's symbol: a building just outside the mud, at
    // (562, 500), stands inside the castle's box beside a ring in the mud. The nearest spots above and below
    // the castle: the ring's callout runs from beside it, and never passes over it short of its "+".
    const cam = { cx: 500, cy: 500, s: 0.3 };
    const d = data([dot(1, 520, 500), dot(2, 521, 500), dot(3, 562, 500), dot(4, 950, 950)]);
    const marks = marksOf(d, cam, PHONE, none);
    const ring = marks.find((m) => m.members.length > 1);
    expect(ring?.place).toBeDefined();
    for (const o of marks)
      if (o !== ring && ring?.place)
        expect(toSegment(o, ring, shortOf(ring.place, ring))).toBeGreaterThanOrEqual(MARK_BODY);
  });
});

describe("other alliances' labels (panel, round 3)", () => {
  for (const [name, make] of [
    ["faralliance", farAlliance],
    ["many", many],
  ] as const)
    it(`${name}: never cover a member's mark, and every alliance on the plot is labelled or named under the map`, () => {
      const d = make();
      const { cam, marks } = atFit(d, PHONE);
      const view = { size: PHONE, cam };
      const tags = tagsOf({ data: d, state: START, view, marks, isChosen: () => false });
      const labels = tags.boxes.slice(marks.length);
      for (const box of labels.flatMap((b) => (b ? [b] : [])))
        for (const m of marks) {
          const body =
            (m.members.length > 1 ? ENGRAVED.extent.group : ENGRAVED.extent.house).body * PX;
          const gx = Math.max(box.x - m.cx, 0, m.cx - box.x - box.w);
          const gy = Math.max(box.y - m.cy, 0, m.cy - box.y - box.h);
          expect(Math.hypot(gx, gy), `label over ${m.members[0]}`).toBeGreaterThanOrEqual(
            body - 0.001,
          );
        }
      const html = renderToStaticMarkup(
        createElement(TrueSceneView, {
          data: d,
          words,
          state: START,
          dispatch: () => undefined,
          view,
        }),
      );
      for (const [i, c] of d.clusters.entries()) {
        const shown = labels[i] !== null || tags.unlabelled.includes(c);
        const p = {
          cx: PHONE.w / 2 + (c.x - cam.cx) * cam.s,
          cy: PHONE.h / 2 - (c.y - cam.cy) * cam.s,
        };
        if (p.cx >= 0 && p.cx <= PHONE.w && p.cy >= 0 && p.cy <= PHONE.h)
          expect(shown, c.tag).toBe(true);
      }
      // Their marks over the buildings.
      expect(html.lastIndexOf('data-cluster=""')).toBeGreaterThan(
        html.lastIndexOf('data-glyph="house"'),
      );
    });

  it("names an alliance with no room for even its tag in a line under the map", () => {
    // An alliance in the middle of a lattice of buildings a tap target apart: no spot round its mark is free.
    const lattice = Array.from({ length: 25 }, (_, i) =>
      dot(i + 1, 300 + (i % 5) * 16, 300 + Math.floor(i / 5) * 16),
    );
    const d = data(lattice, [clusterAt("ZZZ", 9, 332, 332)]);
    const cam = { cx: 332, cy: 332, s: 3 };
    const view = { size: PHONE, cam };
    const marks = marksOf(d, cam, PHONE, none);
    const tags = tagsOf({ data: d, state: START, view, marks, isChosen: () => false });
    expect(tags.unlabelled.map((c) => c.tag)).toEqual(["ZZZ"]);
    const html = renderToStaticMarkup(
      createElement(TrueSceneView, {
        data: d,
        words,
        state: START,
        dispatch: () => undefined,
        view,
      }),
    );
    expect(html).toContain("Other alliances in view: ZZZ 9");
  });
});

describe("other alliances' marks (issue 1081)", () => {
  const DESKTOP: Size = { w: 1130, h: 660 };
  const spaced = (d: SceneData, size: Size) => {
    const { cam, marks } = atFit(d, size);
    const to = projectIn(cam, size);
    return { cam, marks, at: othersAt(d.clusters, marks, cam, size).map((c) => to(c.x, c.y)) };
  };

  it("many, 1280 px: every alliance's mark stands a tap target from every member's mark and from each other", () => {
    const { marks, at } = spaced(many(), DESKTOP);
    at.forEach((a, i) => {
      for (const m of marks)
        expect(far(a, m), `alliance ${i}, mark ${m.members[0]}`).toBeGreaterThanOrEqual(HIT_PX);
      for (const b of at.slice(i + 1)) expect(far(a, b)).toBeGreaterThanOrEqual(HIT_PX);
    });
  });

  it("never moves an alliance's mark more than a tap target or OTHER_MOVE_TILES, and a moved one stays whole inside the sheet's edge", () => {
    for (const make of [saturday, many])
      for (const size of [PHONE, LARGE_TEXT, DESKTOP])
        for (const zoom of [1, 2, 4]) {
          const d = make();
          const { cam, marks } = atFit(d, size, zoom);
          const to = projectIn(cam, size);
          const g = gridBox(cam, size);
          const edge = ENGRAVED.extent.cluster.reach * PX;
          othersAt(d.clusters, marks, cam, size).forEach((o, i) => {
            const c = d.clusters[i] as SceneData["clusters"][number];
            const [a, p] = [to(o.x, o.y), to(c.x, c.y)];
            const moved = far(a, p);
            expect(moved, c.tag).toBeLessThanOrEqual(
              Math.min(HIT_PX, OTHER_MOVE_TILES * cam.s) + 0.001,
            );
            if (moved === 0) return;
            expect(a.cx - edge, c.tag).toBeGreaterThan(Math.max(0, g.x));
            expect(a.cx + edge, c.tag).toBeLessThan(Math.min(size.w, g.x + g.w));
            expect(a.cy - edge, c.tag).toBeGreaterThan(Math.max(0, g.y));
            expect(a.cy + edge, c.tag).toBeLessThan(Math.min(size.h, g.y + g.h));
          });
        }
  });

  it("many, 360 px and 200 % text: with no free spot near, every alliance's mark stays at its centre", () => {
    for (const size of [PHONE, LARGE_TEXT]) {
      const d = many();
      const { cam, marks } = atFit(d, size);
      expect(othersAt(d.clusters, marks, cam, size)).toEqual(d.clusters);
    }
  });

  it('names every alliance shown short of "TAG · n" with its count under the map', () => {
    let short = 0;
    for (const size of [PHONE, LARGE_TEXT, DESKTOP]) {
      const d = many();
      const { cam, marks } = atFit(d, size);
      const view = { size, cam };
      const shown = { ...d, clusters: othersAt(d.clusters, marks, cam, size) };
      const tags = tagsOf({ data: shown, state: START, view, marks, isChosen: () => false });
      shown.clusters.forEach((c, i) => {
        const line = tags.lines[marks.length + i]?.[0];
        if (line === c.label && tags.boxes[marks.length + i]) return;
        short++;
        expect(tags.unlabelled, c.tag).toContain(c);
      });
    }
    expect(short).toBeGreaterThan(0);
  });

  it("moves only the alliance's mark, at most a tap target, and leaves one with room at its centre", () => {
    const d = data(
      [dot(1, 300, 300), dot(2, 700, 700)],
      [clusterAt("NEA", 9, 301, 300), clusterAt("FAR", 9, 500, 900)],
    );
    const cam = { cx: 500, cy: 500, s: 1 };
    const marks = marksOf(d, cam, WIDE, none);
    const before = structuredClone(marks);
    const [near, away] = othersAt(d.clusters, marks, cam, WIDE);
    expect(marks).toEqual(before);
    expect(away).toEqual(d.clusters[1]);
    const to = projectIn(cam, WIDE);
    const moved = far(to(near?.x ?? 0, near?.y ?? 0), to(301, 300));
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(Math.min(HIT_PX, OTHER_MOVE_TILES * cam.s) + 0.001);
  });

  it("draws each alliance's mark where it was spaced to", () => {
    const d = many();
    const { cam, at } = spaced(d, PHONE);
    const html = renderToStaticMarkup(
      createElement(TrueSceneView, {
        data: d,
        words,
        state: START,
        dispatch: () => undefined,
        view: { size: PHONE, cam },
      }),
    );
    const drawn = [...html.matchAll(/translate\(([-\d.]+) ([-\d.]+)\)[^>]*><g data-cluster/g)].map(
      (m) => ({ cx: Number(m[1]), cy: Number(m[2]) }),
    );
    expect(drawn).toHaveLength(at.length);
    // Each over a paper outline, so one left on a member's ring stays apart from it.
    expect(
      html.match(/<g data-cluster=""><path d="[^"]+" class="fill-none stroke-\(--map-sheet\)"/g),
    ).toHaveLength(at.length);
    drawn.forEach((p, i) => expect(far(p, at[i] as typeof p)).toBeLessThan(0.01));
  });
});
