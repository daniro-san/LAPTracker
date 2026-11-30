// The engraved true-scale KvK map (issue 928, the approved prototype; D163 amendment 2026-11-30f): tapping a
// group zooms in on it or opens its list, Fit leaves a far member out and points to it, each kills band's
// plate, the turrets at their config points, and the mud drawn as the rule's square. Invented places and names.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CASTLE_ZONE, MUD } from "@/config/kvk-map";
import { inTheMud } from "@/lib/kvk-mud";
import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import { kvkMapOf } from "@/lib/private/kvk-map";
import { throughOf } from "@/lib/private/kvk-map-through";
import { readingOf } from "@/lib/private/kvk-reading.test-helpers";

import { sceneWordsOf } from "./kvk-map-scene-data";
import { mudBox } from "./kvk-map-sheet";
import {
  castleBox,
  fitAllOf,
  HIT_PX,
  fitOf,
  limitsOf,
  marksOf,
  offPlot,
  openedAt,
  pastEdgeOf,
  projectIn,
  turretSide,
} from "./kvk-map-true-scale";
import { data, dot, WIDE } from "./kvk-map-true-scale.test-helpers";
import { START, type Mark, type SceneData } from "./kvk-map-view";
import { TrueSceneView } from "./KvkMapTrueScale";

describe("tapping a group (the approved prototype's rule)", () => {
  const PHONE = { w: 360, h: 360 };
  const cam = (d: SceneData) => fitOf(d, PHONE);

  it("zooms in on the view its members fill, where they come apart into marks", () => {
    // Rows that touch, 3 tiles apart: one mark at Fit, apart up close.
    const d = data([dot(1, 300, 700), dot(2, 303, 700), dot(3, 306, 700), dot(4, 900, 100)]);
    const group = marksOf(d, cam(d), PHONE, START.filters).find((m) => m.members.length > 1);
    expect(group?.members).toEqual([0, 1, 2]);
    const to = openedAt(d, group?.members ?? [], cam(d), PHONE, START.filters);
    expect(to).not.toBeNull();
    if (!to) return;
    expect(to.s).toBeGreaterThan(cam(d).s);
    expect([to.cx, to.cy]).toEqual([303, 700]);
    const parts = marksOf(d, to, PHONE, START.filters).filter((m) => m.members.some((i) => i < 3));
    expect(parts.length).toBeGreaterThanOrEqual(2);
  });

  it("opens the list instead where no closer view parts them: one tile, or already the closest zoom", () => {
    const same = data([dot(1, 300, 700), dot(2, 300, 700), dot(3, 900, 100)]);
    expect(openedAt(same, [0, 1], cam(same), PHONE, START.filters)).toBeNull();
    const near = data([dot(1, 300, 700), dot(2, 303, 700)]);
    const closest = { cx: 301.5, cy: 700, s: limitsOf(PHONE).max };
    expect(openedAt(near, [0, 1], closest, PHONE, START.filters)).toBeNull();
  });
});

describe("Fit with a far member (D163 amendment 2026-11-30f)", () => {
  // 40 members in rows by the castle, and one alone in the far corner.
  const near = Array.from({ length: 40 }, (_, i) =>
    dot(i + 1, 470 + (i % 8) * 3, 540 + Math.floor(i / 8) * 3),
  );
  const far = dot(99, 985, 18);

  it("frames most members, not the far one, so they never shrink into one mark", () => {
    const d = data([...near, far]);
    const [most, all] = [fitOf(d, WIDE), fitAllOf(d, WIDE)];
    expect(most.s).toBeGreaterThan(2 * all.s);
    expect(offPlot(d, most, WIDE)).toEqual([40]);
    expect(offPlot(d, all, WIDE)).toEqual([]);
    // More marks stand apart than at the Fit of everyone.
    expect(marksOf(d, most, WIDE, START.filters).length).toBeGreaterThan(
      marksOf(d, all, WIDE, START.filters).length,
    );
  });

  it("points to those it leaves out from the plot's edge, with how many, towards them", () => {
    const d = data([...near, far]);
    const most = fitOf(d, WIDE);
    const edge = pastEdgeOf(d, most, WIDE, offPlot(d, most, WIDE));
    expect(edge).toHaveLength(1);
    expect(edge[0]?.members).toEqual([40]);
    // Down and to the right of the castle: between pointing right (0°) and down (90°).
    expect(edge[0]?.angle).toBeGreaterThan(0);
    expect(edge[0]?.angle).toBeLessThan(90);
  });

  it("frames everyone when holding them all is at most twice as wide", () => {
    const d = data([...near, dot(99, 520, 600)]);
    expect(fitOf(d, WIDE)).toEqual(fitAllOf(d, WIDE));
  });
});

/** The scene's words in English, from an invented KvK. */
const WORDS = (() => {
  const through = throughOf(
    [
      readingOf("start", new Date("2026-11-21T12:00:00Z"), [
        { uid: 1, name: "Alder", x: 420, y: 610, kills: null, power: 1 },
      ]),
    ],
    null,
  );
  if (!through) throw new Error("no reading");
  const map = kvkMapOf({ id: 354, at: new Date("2026-11-21T14:00:00Z"), live: false }, through);
  return sceneWordsOf(map, WORKSPACE_DICTIONARIES.en, "en");
})();

describe("the engraved marks", () => {
  const scene = (bands: Mark[]) =>
    data(bands.map((band, i) => ({ ...dot(i + 1, 300 + i * 60, 500), band, kills: "+1" })));
  const render = (d: SceneData, kills = true) =>
    renderToStaticMarkup(
      createElement(TrueSceneView, {
        data: d,
        words: WORDS,
        state: { ...START, layers: { ...START.layers, kills } },
        dispatch: () => undefined,
        view: { size: WIDE, cam: { cx: 390, cy: 500, s: 5 } },
      }),
    );

  it("put each band's kills plate under its building: more, fewer, none and not known", () => {
    const bands: Mark[] = ["more", "fewer", "none", "unknown"];
    const html = render({ ...scene(bands), hasGains: true });
    for (const b of bands)
      expect(html.match(new RegExp(`data-plate="${b}"`, "g")), b).toHaveLength(1);
    expect(html.match(/data-glyph="house"/g)).toHaveLength(4);
    // No plate before anyone gained kills, nor with the kills layer off.
    expect(render({ ...scene(bands), hasGains: false })).not.toContain("data-plate=");
    expect(render({ ...scene(bands), hasGains: true }, false)).not.toContain("data-plate=");
  });

  it("draw the turrets at their points in the config, and only once the castle is drawn at its size", () => {
    const at = (s: number) =>
      renderToStaticMarkup(
        createElement(TrueSceneView, {
          data: data([]),
          words: WORDS,
          state: START,
          dispatch: () => undefined,
          view: { size: WIDE, cam: { cx: 500, cy: 500, s } },
        }),
      );
    const close = at(20);
    const to = projectIn({ cx: 500, cy: 500, s: 20 }, WIDE);
    for (const t of CASTLE_ZONE.slice(1)) {
      const p = to(t.x, t.y);
      // The engraved turret and its target, both at the config's point.
      expect(close, t.name).toContain(`data-turret="" transform="translate(${p.cx} ${p.cy})`);
      expect(close, t.name).toMatch(
        new RegExp(`data-turret="${t.name.split(" ")[0]}" cx="${p.cx}" cy="${p.cy}"`),
      );
    }
    expect(turretSide({ cx: 500, cy: 500, s: 0.5 })).toBeNull();
    expect(at(0.5)).not.toContain("data-turret=");
  });

  it("draw the mud as the rule's square: every tile inside it is in the mud, the next one out is not", () => {
    const cam = { cx: 500, cy: 500, s: 2 };
    const box = mudBox(cam, WIDE);
    const to = projectIn(cam, WIDE);
    const inBox = (x: number, y: number) => {
      const p = to(x, y);
      return p.cx > box.x && p.cx < box.x + box.w && p.cy > box.y && p.cy < box.y + box.h;
    };
    for (const v of [MUD.lo - 1, MUD.lo, 500, MUD.hi, MUD.hi + 1]) {
      expect(inBox(v, 500), `x ${v}`).toBe(inTheMud({ x: v, y: 500 }));
      expect(inBox(500, v), `y ${v}`).toBe(inTheMud({ x: 500, y: v }));
    }
  });
});

describe("the panel's fixes (review of 2026-11-30)", () => {
  const PHONE = { w: 360, h: 360 };
  const none = START.filters;

  // One pixel a tile on the wide plot, centred on the castle: tile (x, y) is drawn at (600 + x − 500, 300 − y + 500).
  const ONE = { cx: 500, cy: 500, s: 1 };
  const apart = (marks: { cx: number; cy: number }[]) =>
    Math.min(
      ...marks.flatMap((a, i) =>
        marks.slice(i + 1).map((b) => Math.hypot(a.cx - b.cx, a.cy - b.cy)),
      ),
    );
  const reaches = (m: { cx: number; cy: number }, box: ReturnType<typeof castleBox>) =>
    Math.hypot(
      m.cx - Math.max(box.x, Math.min(m.cx, box.x + box.w)),
      m.cy - Math.max(box.y, Math.min(m.cy, box.y + box.h)),
    ) <
    HIT_PX / 2 - 0.001;

  it("set a ring beside the castle a tap target from every other mark, and never move a building (R1, R3)", () => {
    // A ring just outside the castle's square, under its symbol; the nearest side (below it) is 16 px from a
    // building, which a tap there would open.
    const d = data([dot(1, 512, 488), dot(2, 513, 487), dot(3, 512, 442), dot(4, 900, 900)]);
    const marks = marksOf(d, ONE, WIDE, none);
    const ring = marks.find((m) => m.members.length > 1);
    expect(ring?.place).toBeDefined();
    expect(reaches(ring ?? { cx: 0, cy: 0 }, castleBox(ONE, WIDE, d.castle))).toBe(false);
    expect(apart(marks)).toBeGreaterThanOrEqual(HIT_PX - 0.001);
    // A single building beside the castle stays at its place, touching the symbol (D163).
    const one = marksOf(data([dot(1, 515, 501), dot(2, 900, 900)]), ONE, WIDE, none)[0];
    expect(one?.place).toBeUndefined();
    expect(one).toMatchObject(projectIn(ONE, WIDE)(515, 501));
    // Inside the castle's own square (490–510), a ring is drawn where it is too.
    const inside = marksOf(data([dot(1, 502, 503), dot(2, 503, 503)]), ONE, WIDE, none)[0];
    expect(inside?.place).toBeUndefined();
  });

  it("draw a moved ring's callout as a hairline to a + at its place, and a building with none (R3)", () => {
    const render = (dots: ReturnType<typeof dot>[]) =>
      renderToStaticMarkup(
        createElement(TrueSceneView, {
          data: data(dots),
          words: WORDS,
          state: START,
          dispatch: () => undefined,
          view: { size: WIDE, cam: ONE },
        }),
      );
    const ring = render([dot(1, 512, 488), dot(2, 513, 487), dot(4, 900, 900)]);
    expect(ring.match(/data-leader=""/g)).toHaveLength(1);
    expect(ring).not.toMatch(/data-leader[^>]*stroke-dasharray/);
    expect(render([dot(1, 515, 501), dot(4, 900, 900)])).not.toContain("data-leader");
  });

  it("keep rings split at the mud's edge a tap target apart (R2)", () => {
    // Two rings: one in the mud (476, 548), one outside it (480, 554), about 29 px apart at 4 px a tile.
    const d = data([dot(1, 476, 548), dot(2, 474, 546), dot(3, 480, 554), dot(4, 482, 556)]);
    const cam = { cx: 478, cy: 551, s: 4 };
    const marks = marksOf(d, cam, WIDE, none);
    expect(marks.map((m) => m.members)).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(apart(marks)).toBeGreaterThanOrEqual(HIT_PX - 0.001);
    // Each moved towards its own side: the mud's ring down and left, the other up and right.
    const [inMud, out] = marks;
    expect(inMud?.place && inMud.cx < inMud.place.cx).toBe(true);
    expect(out?.place && out.cx > out.place.cx).toBe(true);
  });

  it("never group members in the mud with members outside it", () => {
    // (476, 548) is in the mud, (480, 554) is not: 6 tiles apart, one tap target at Fit on a phone.
    const mixed = data([dot(1, 476, 548), dot(2, 480, 554), dot(3, 50, 950)]);
    const cam = fitOf(mixed, PHONE);
    const marks = marksOf(mixed, cam, PHONE, none);
    expect(marks.find((m) => m.members.includes(0))?.members).toEqual([0]);
    expect(marks.find((m) => m.members.includes(1))?.members).toEqual([1]);
    // Both in the mud at the same distance: one group.
    const same = data([dot(1, 476, 548), dot(2, 480, 544), dot(3, 50, 950)]);
    expect(
      marksOf(same, fitOf(same, PHONE), PHONE, none).find((m) => m.members.includes(0))?.members,
    ).toEqual([0, 1]);
  });

  it("count members only for Fit's 90 %, and always hold every other alliance's centre", () => {
    const near = Array.from({ length: 40 }, (_, i) =>
      dot(i + 1, 470 + (i % 8) * 3, 540 + Math.floor(i / 8) * 3),
    );
    const d = data([...near, dot(99, 985, 18)], [{ label: "FAR · 80", x: 950, y: 950 }]);
    const cam = fitOf(d, WIDE);
    const c = projectIn(cam, WIDE)(950, 950);
    expect(c.cx).toBeGreaterThanOrEqual(0);
    expect(c.cx).toBeLessThanOrEqual(WIDE.w);
    expect(c.cy).toBeGreaterThanOrEqual(0);
    expect(c.cy).toBeLessThanOrEqual(WIDE.h);
  });

  it("draw no empty ground at the plot's edge: a mark whose point is off the plot has none", () => {
    // 20.33 px a tile: a 3 × 3 ground is 61 px, over a tap target. (330, 300) is 10 px past the right edge.
    const cam = { cx: 300, cy: 300, s: 610 / 30 };
    const html = renderToStaticMarkup(
      createElement(TrueSceneView, {
        data: data([dot(1, 310, 300), dot(2, 330, 300)]),
        words: WORDS,
        state: START,
        dispatch: () => undefined,
        view: { size: WIDE, cam },
      }),
    );
    expect(html.match(/data-mark=""/g)).toHaveLength(2);
    expect(html.match(/data-ground=""/g)).toHaveLength(1);
  });

  it("always draw and label another alliance, over the members' buildings (S3)", () => {
    // The panel's faralliance case: an alliance of 70 at (960, 40), and one far member beside it.
    const near = Array.from({ length: 40 }, (_, i) =>
      dot(i + 1, 470 + (i % 8) * 3, 540 + Math.floor(i / 8) * 3),
    );
    const d = data([...near, dot(99, 985, 18)], [{ label: "FAR · 70", x: 960, y: 40 }]);
    for (const size of [PHONE, WIDE]) {
      const html = renderToStaticMarkup(
        createElement(TrueSceneView, {
          data: d,
          words: WORDS,
          state: START,
          dispatch: () => undefined,
          view: { size, cam: fitOf(d, size) },
        }),
      );
      expect(html, `${size.w}`).toContain("FAR · 70");
      // The alliance's mark comes after every building, so none is drawn over it.
      expect(html.lastIndexOf('data-cluster=""')).toBeGreaterThan(
        html.lastIndexOf('data-glyph="house"'),
      );
    }
  });
});
