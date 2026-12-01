// The map planner's other alliances (issue 1093): their tags never cover a spot, fall back to the tag alone,
// then to the "Other alliances in view" line; the layer is never a tap target; the toggle is on at first; the
// PNG draws centres with "TAG · n" only while the layer is on. Invented tags and places.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WORKSPACE_DICTIONARIES } from "@/lib/private/dictionary";

import { clusterAt } from "./kvk-map-true-scale.test-helpers";
import { drawPlan, type PngPlan } from "./map-plan-png";
import { planWordsOf } from "./map-plan-words";
import { MapPlanEditor } from "./MapPlanEditor";
import { othersAt, PlanOthers } from "./MapPlanOthers";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => undefined }) }));

const VIEW = { cam: { cx: 300, cy: 300, s: 10 }, size: { w: 400, h: 400 } };
const CASTLE = { x: 500, y: 500 };
const free = (x: number, y: number) => ({ x, y, uid: null });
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
    const shown = othersAt({ clusters }, spots, VIEW, CASTLE);
    const boxes = shown?.tags.boxes.slice(spots.length) ?? [];
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).not.toBeNull();
    for (const box of boxes.flatMap((b) => b ?? []))
      for (const s of spots) expect(meets(box, footprint(s))).toBe(false);
    expect(shown?.tags.unlabelled.map((c) => c.tag)).toEqual(["TRI"]);
    expect(othersAt({ clusters: null }, spots, VIEW, CASTLE)).toBeNull();
  });

  it("is never a tap target: a tap on a centre reaches the plot and places a spot", () => {
    const clusters = [clusterAt("NSE", 88, 300, 300)];
    const shown = othersAt({ clusters }, [], VIEW, CASTLE);
    const html = renderToStaticMarkup(
      createElement(PlanOthers, shown as NonNullable<typeof shown>),
    );
    expect(html).toContain("NSE · 88");
    const tags = html.match(/<(svg|span)\b[^>]*>/g) ?? [];
    expect(tags.length).toBeGreaterThan(0);
    for (const tag of tags) expect(tag).toContain("pointer-events-none");
    expect(html).not.toContain("data-at");
  });

  it("shows the layer's toggle pressed at first, and none when the desk map has no other alliance", () => {
    const t = WORKSPACE_DICTIONARIES.en;
    const map = { frame: { locale: "en" } } as never;
    const words = { ...planWordsOf(t), kind: "KvK", expand: {} as never, map };
    const plan = { id: 1, name: "War", rev: 1, spots: [], castle: CASTLE };
    const others = { clusters: [clusterAt("NSE", 88, 300, 300)], asOf: "", png: "" };
    const render = (o: typeof others | null) =>
      renderToStaticMarkup(
        createElement(MapPlanEditor, {
          slug: "nse",
          plan,
          members: [],
          start: null,
          others: o,
          words: { ...words, map: { ...words.map, others: t["mapPlan.others"] } },
        }),
      );
    expect(render(others)).toMatch(/aria-pressed="true"[^>]*>Other alliances</);
    expect(render(null)).not.toContain("Other alliances");
  });
});

describe("the plan's PNG with other alliances (issue 1093)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Every text the PNG draws, on a recording canvas. */
  function textsOf(plan: PngPlan): string[] {
    const texts: string[] = [];
    const ctx = new Proxy(
      {
        fillText: (text: string) => void texts.push(text),
        moveTo: () => void texts.push("◇"),
        measureText: () => ({ width: 60 }),
      },
      { get: (o, k) => (k in o ? o[k as keyof typeof o] : () => undefined), set: () => true },
    );
    const el = { getContext: () => ctx, style: {}, remove: () => undefined };
    vi.stubGlobal("document", { createElement: () => el, body: { append: () => undefined } });
    vi.stubGlobal("getComputedStyle", () => ({ color: "rgb(0, 0, 0)", fontFamily: "serif" }));
    drawPlan(plan);
    return texts;
  }

  it("draws the centres' tags and counts and their line only while the layer is on", () => {
    const plan = {
      title: "War · KvK",
      spots: [free(470, 470)],
      castle: CASTLE,
      lineOf: () => "X 470, Y 470 · Free",
    };
    const clusters = [clusterAt("NSE", 88, 514, 470), clusterAt("TRI", 91, 900, 100)];
    const line = "Other alliances, centres as of Nov 30, 12:00 ST: NSE · 88, TRI · 91";
    const on = textsOf({ ...plan, others: { clusters, line } });
    // One diamond: TRI's centre is outside the picture's map, so only the line names it.
    expect(on).toEqual(["War · KvK", "◇", "NSE · 88", "1", "1. X 470, Y 470 · Free", line]);
    expect(textsOf({ ...plan, others: null })).toEqual([
      "War · KvK",
      "1",
      "1. X 470, Y 470 · Free",
    ]);
  });
});
