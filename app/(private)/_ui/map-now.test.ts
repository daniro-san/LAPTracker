// The desk map's Now view in words (issue 1088): a place is never live, a repeat is "the same place as the
// last read", members with no place are listed, the trail is cut to the chosen days with the newest place
// kept; and a name tapped in a debrief list chooses that member on the map (MapPick.tsx).
import { createElement, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";
import type { MapNow, NowStop } from "@/lib/private/map-now";

import { nowModel } from "./map-now-data";
import { MapPickName, onMapPick } from "./MapPick";
import { trailsIn } from "./NowMapBody";

const NOW = new Date("2026-11-30T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const stop = (days: number, x: number, reads = 1): NowStop => ({
  x,
  y: x,
  at: ago(days),
  sid: null,
  reads,
});
const view: MapNow = {
  from: ago(14),
  at: NOW,
  members: [
    {
      uid: 1,
      name: "Alder",
      trail: [stop(10, 100), stop(5, 200), stop(1, 300, 2)],
      might: 1,
      lastSeen: null,
    },
    { uid: 2, name: "Birch", trail: [], might: null, lastSeen: null },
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
    expect(model.absent[0]?.title).toBe("No place in the last 14 days (1)");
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
