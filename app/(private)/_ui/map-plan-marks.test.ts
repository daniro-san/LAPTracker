// The map planner's pieces (issue 1113): a plan started from members' last known places is drawn as the desk's
// own map draws members, each a building with their name in a boxed tag on the map. Invented names and places.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { NowMember } from "@/lib/private/map-now";
import { startFromPlaces } from "@/lib/private/map-plan-start";

import { planMarks, planTags } from "./map-plan-marks";
import { PlanPieces } from "./MapPlanPieces";

const VIEW = { cam: { cx: 300, cy: 300, s: 12 }, size: { w: 400, h: 400 } };
const CASTLE = { x: 500, y: 500 };
const member = (uid: number, name: string, x: number, y: number): NowMember => ({
  uid,
  name,
  undated: { x: 0, y: 0 },
  trail: [{ x, y, at: new Date("2026-11-30T10:00:00Z"), sid: 325, homeSid: 325, reads: 1 }],
  might: null,
  lastSeen: null,
});

describe("a plan started from members' places (issue 1113)", () => {
  it("draws each member as a building with their name and number on the map", () => {
    const members = [member(1, "Ashgrove", 290, 300), member(2, "Birchwick", 310, 300)];
    const { spots } = startFromPlaces([1, 2], members, { server: 325, by: "most" });
    const names = new Map(members.map((m) => [m.uid, m.name]));
    const marks = planMarks(spots, new Set(), VIEW, CASTLE);
    const tags = planTags(spots, marks, null, (uid) => names.get(uid), [], VIEW, CASTLE);
    const html = renderToStaticMarkup(
      createElement(PlanPieces, {
        view: VIEW,
        spots,
        keys: [0, 1],
        numbers: spots.map((s) => s.n),
        selected: null,
        blocked: [null, null],
        marks,
        tags,
        placing: false,
        origin: null,
        ghost: null,
        tag: null,
      }),
    );
    expect(html.match(/data-piece="kept"/g)).toHaveLength(2);
    expect(html.match(/data-glyph="house"/g)).toHaveLength(2);
    // Up close each kept spot's number sits in its ground's corner (issue 1118).
    expect([...html.matchAll(/data-spot-n=""[^>]*>(\d+)</g)].map((m) => m[1])).toEqual(["1", "2"]);
    for (const name of ["Ashgrove", "Birchwick"])
      expect(html).toMatch(new RegExp(`data-label=""[^>]*>(<[^>]+>)*${name}<`));
  });
});
