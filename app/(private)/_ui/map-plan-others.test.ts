// The map planner's other alliances (issue 1093): their tags never cover a spot, fall back to the tag alone,
// then to the "Other alliances in view" line; the layer is never a tap target; the toggle is on at first.
// Invented tags and places.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { HIT_PX, projectIn } from "./kvk-map-true-scale";
import { clusterAt } from "./kvk-map-true-scale.test-helpers";
import { planMarks, planTags } from "./map-plan-marks";
import { planWordsOf } from "./map-plan-words";
import { MapPlanEditor } from "./MapPlanEditor";
import { layerOf } from "./MapPlanMap";
import { PlanOthers } from "./MapPlanOthers";
import { PlanPieces } from "./MapPlanPieces";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => undefined }) }));

const VIEW = { cam: { cx: 300, cy: 300, s: 10 }, size: { w: 400, h: 400 } };
const CASTLE = { x: 500, y: 500 };
const free = (x: number, y: number) => ({ x, y, uid: null, n: 1 });
/** A spot's 3 × 3 footprint in pixels at VIEW. */
const footprint = (s: { x: number; y: number }) => ({
  x: 200 + (s.x - 300) * 10 - 15,
  y: 200 - (s.y - 300) * 10 - 15,
  w: 30,
  h: 30,
});
const meets = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("the planner's other alliances (issue 1093)", () => {
  it("keeps every tag off the spots, and names an alliance hemmed in by spots in the line instead", () => {
    const beside = [free(300, 297)];
    const ring = [-4, 0, 4].flatMap((dx) =>
      [-4, 0, 4].flatMap((dy) => (dx || dy ? [free(310 + dx, 290 + dy)] : [])),
    );
    const spots = [...beside, ...ring];
    const clusters = [clusterAt("NSE", 88, 300, 300), clusterAt("TRI", 91, 310, 290)];
    const tagsOf = (c: typeof clusters) =>
      planTags(
        spots,
        planMarks(spots, new Set(), VIEW, CASTLE),
        null,
        () => undefined,
        c,
        VIEW,
        CASTLE,
      );
    const tags = tagsOf(clusters);
    const boxes = tags.boxes.slice(-2);
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).not.toBeNull();
    for (const box of boxes.flatMap((b) => b ?? []))
      for (const s of spots) expect(meets(box, footprint(s))).toBe(false);
    expect(tags.unlabelled.map((c) => c.tag)).toEqual(["TRI"]);
    expect(tagsOf([]).boxes.every((b) => b === null)).toBe(true);
  });

  it("spaces an alliance's mark a tap target from the spots' marks, as the desk's map does (issue 1081)", () => {
    const spots = [free(300, 300)];
    const props = {
      spots,
      selected: null,
      blocked: [null],
      members: [],
      framed: { castle: CASTLE, dots: spots, clusters: [] },
      others: { clusters: [clusterAt("NSE", 88, 300, 300)] },
    } as unknown as Parameters<typeof layerOf>[0];
    const { marks, clusters } = layerOf(props, null, VIEW);
    const to = projectIn(VIEW.cam, VIEW.size);
    const c = clusters?.[0];
    if (!c) throw new Error("no alliance");
    const at = to(c.x, c.y);
    for (const m of marks)
      expect(Math.hypot(at.cx - m.cx, at.cy - m.cy)).toBeGreaterThanOrEqual(HIT_PX);
  });

  it("is never a tap target: a tap on a centre reaches the plot and places a spot", () => {
    const clusters = [clusterAt("NSE", 88, 300, 300)];
    const tags = planTags([], [], null, () => undefined, clusters, VIEW, CASTLE);
    const html =
      renderToStaticMarkup(createElement(PlanOthers, { view: VIEW, clusters })) +
      renderToStaticMarkup(
        createElement(PlanPieces, {
          view: VIEW,
          spots: [],
          keys: [],
          numbers: [],
          selected: null,
          blocked: [],
          marks: [],
          tags,
          placing: false,
          origin: null,
          ghost: null,
          tag: null,
        }),
      );
    expect(html).toContain("NSE · 88");
    const opened = html.match(/<(svg|span)\b[^>]*>/g) ?? [];
    expect(opened.length).toBeGreaterThan(0);
    for (const tag of opened) expect(tag).toContain("pointer-events-none");
    expect(html).not.toContain("data-at");
  });

  it("shows the layer's toggle pressed at first, and none when the desk map has no other alliance", () => {
    const t = WORKSPACE_DICTIONARIES.en;
    const map = { frame: { locale: "en" } };
    const words = { ...planWordsOf(t), kind: "KvK", expand: {} as never, map };
    const plan = { id: 1, name: "War", rev: 1, spots: [], top: 0, castle: CASTLE };
    const others = { clusters: [clusterAt("NSE", 88, 300, 300)], asOf: "", png: "" };
    const render = (o: typeof others | null) =>
      renderToStaticMarkup(
        createElement(MapPlanEditor, {
          slug: "nse",
          plan,
          members: [],
          start: null,
          others: o,
          words: { ...words, map: { ...map, others: t["mapPlan.others"] } } as never,
        }),
      );
    expect(render(others)).toMatch(/aria-pressed="true"[^>]*>Other alliances</);
    expect(render(null)).not.toContain("Other alliances");
  });
});
