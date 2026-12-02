// The desk map's Now view in words (issue 1088): a place is never live, a repeat is "the same place as the
// last read", members with no place are listed, the trail is cut to the chosen days with the newest place
// kept; a name tapped in a debrief list chooses that member on the map (MapPick.tsx); the chosen
// member's place tags never cover a mark or each other; how to use the map is behind one fold, and a pressed
// toggle shows its ✓ (issue 913).
import { createElement, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import type { MapNow, NowStop } from "@/lib/private/map-now";

import { HowTo } from "./KvkMapBody";
import { placeFollowTags } from "./KvkMapFollowTags";
import { nowModel } from "./map-now-data";
import { MapPickName, onMapPick } from "./MapPick";
import { Toggle } from "./MapToggle";
import { trailsIn } from "./NowMapBody";

const NOW = new Date("2026-11-30T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const stop = (days: number, x: number, reads = 1): NowStop => ({
  x,
  y: x,
  at: ago(days),
  sid: null,
  homeSid: null,
  reads,
});
const view: MapNow = {
  from: ago(14),
  at: NOW,
  members: [
    {
      uid: 1,
      name: "Alder",
      undated: null,
      trail: [stop(10, 100), stop(5, 200), stop(1, 300, 2)],
      might: 1,
      lastSeen: null,
    },
    { uid: 2, name: "Birch", undated: { x: 640, y: 380 }, trail: [], might: null, lastSeen: null },
  ],
  clusters: [],
  clustersAt: null,
};
const t = WORKSPACE_DICTIONARIES.en;
const model = nowModel(view, { slug: "alpha", t, language: "en", zone: "Etc/GMT+2" });

describe("the Now view's words", () => {
  it("says a place may be hours or days old, and a repeated place is the same place as the last read", () => {
    expect(model.words.a2.noteShort).toBe("Last known places, may be hours or days old");
    expect(model.items[0]?.line).toContain("Last known place: X 300, Y 300 · seen ");
    expect(model.items[0]?.line).toContain("same place as the last read");
    // Nothing that names a place calls it live or says the member stayed.
    const said = JSON.stringify([model.above, model.items, model.scene.trails]);
    expect(said).not.toMatch(/\blive\b|stayed/i);
    expect(model.words.findNone).toBe("No such member in the newest daily update.");
  });

  it("lists a member with no place instead of dropping them", () => {
    expect(model.scene.absent.map((m) => m.uid)).toEqual([2]);
    expect(model.absent[0]?.title).toBe("No place with a tracker time in the last 14 days (1)");
    expect(model.items[1]?.line).toBe(
      "no place with a tracker time in the last 14 days · alliance roster place X 640, Y 380, with no time",
    );
    expect(model.scene.dots.map((d) => d.uid)).toEqual([1]);
    expect(model.items.map((i) => i.id)).toEqual([1, 2]);
  });

  it("cuts a trail to the chosen days and keeps the newest place", () => {
    const places = (days: number) => trailsIn(model, days)[1]?.trail.map((p) => p.x);
    expect(places(14)).toEqual([100, 200, 300]);
    expect(places(7)).toEqual([200, 300]);
    expect(places(3)).toEqual([300]);
    const old = { ...model, stops: { 1: [ago(10), ago(9), ago(8)].map((d) => d.getTime()) } };
    expect(trailsIn(old, 3)[1]?.trail.map((p) => p.x)).toEqual([300]);
  });
});

describe("how to use the map and its toggles (issue 913)", () => {
  it("keeps how to use the map behind one fold under it, not among the lines there", () => {
    expect(model.below).not.toContain(t["insights.map.tap"]);
    const html = renderToStaticMarkup(
      createElement(HowTo, { words: model.words, trueScale: true }),
    );
    expect(html).toMatch(/^<details data-how=""[^>]*><summary[^>]*>How to use the map/);
    expect(html).not.toContain(" open");
    expect(html).toContain(t["insights.map.tap"]);
    expect(html).toContain(t["insights.map.zoomHint"]);
  });

  it("shows a ✓ on a pressed toggle and none on one that is not", () => {
    const of = (on: boolean) =>
      renderToStaticMarkup(createElement(Toggle, { on, children: "Names" }));
    expect(of(true)).toBe(
      '<button type="button" aria-pressed="true"><span aria-hidden="true">✓</span>Names</button>',
    );
    expect(of(false)).toBe('<button type="button" aria-pressed="false">Names</button>');
  });
});

describe("a name in a debrief list (MapPick.tsx)", () => {
  it("is a 44 px button, and a tap chooses that uid on the map", () => {
    expect(renderToStaticMarkup(createElement(MapPickName, { uid: 7, name: "Alder" }))).toMatch(
      /<button type="button" data-map-pick="7" class="[^"]*min-h-11[^"]*"><bdi translate="no"[^>]*>Alder<\/bdi><\/button>/,
    );
    const picked: number[] = [];
    const stop = onMapPick((uid) => picked.push(uid));
    const button = MapPickName({ uid: 7, name: "Alder" }) as ReactElement<{ onClick: () => void }>;
    expect(isValidElement(button)).toBe(true);
    button.props.onClick();
    stop();
    button.props.onClick();
    expect(picked).toEqual([7]);
  });
});

describe("the chosen member's place tags (KvkMapFollowTags.tsx)", () => {
  const size = { w: 300, h: 300 };
  const widthOf = () => 80;
  const tag = (key: string, cx: number, cy: number, kind: "ghost" | "newest" | "older") => ({
    key,
    cx,
    cy,
    lines: ["Nov 28, 14:07 ST", "In the mud"],
    kind,
  });

  it("go on the first free side inside the plot: never over a mark, a name tag or another tag", () => {
    // A ring just right of the newest place, and the plot's right edge near an older place.
    const ring = { x: 165, y: 85, w: 45, h: 45 };
    const [newest, older] = placeFollowTags(
      [tag("n", 150, 100, "newest"), tag("o", 260, 200, "older")],
      [ring],
      size,
      widthOf,
    );
    expect(newest).toMatchObject({ key: "n", x: 150 - 31 - 80 });
    expect(older).toMatchObject({ key: "o", x: 260 - 31 - 80 });
  });

  it("stand only on a near side of their place, and are left out rather than drawn over a mark or far off", () => {
    // A mark's room over the four near sides of a place: no tag, even with room further right.
    const near = [{ x: 30, y: 40, w: 180, h: 220 }];
    expect(placeFollowTags([tag("n", 150, 150, "newest")], near, size, widthOf)).toEqual([]);
    const everywhere = [{ x: 0, y: 0, w: 300, h: 300 }];
    expect(placeFollowTags([tag("g", 150, 150, "ghost")], everywhere, size, widthOf)).toEqual([]);
  });

  it("never cover a tagged place's own building", () => {
    // The older place stands just right of the newest: the newest tag may not go over its drawing.
    const [, newest] = placeFollowTags(
      [tag("g", 250, 150, "ghost"), tag("n", 200, 150, "newest")],
      [],
      size,
      widthOf,
    );
    expect(newest?.x).toBe(200 - 31 - 80);
  });
});
