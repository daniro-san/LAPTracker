import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { en } from "@/lib/copy";

import { LineChart, type ChartPoint } from "./LineChart";

const DAY = 86_400_000;
const T0 = Date.parse("2026-11-09T08:01:00Z");

const render = (
  points: ChartPoint[],
  bands: { from: Date; to: Date; cut?: boolean }[] = [],
  readout?: { id: string },
) =>
  renderToStaticMarkup(
    createElement(LineChart, {
      points,
      bands,
      label: "Might",
      value: (n: number) => `${n}M`,
      date: (d: Date) => d.toISOString().slice(5, 10),
      time: (d: Date) => d.toISOString().slice(11, 16),
      copy: en,
      ...(readout && { readout }),
    }),
  );
const series = (values: number[], gap = DAY): ChartPoint[] =>
  values.map((value, i) => ({ at: new Date(T0 + i * gap), value }));
/** The y of every vertex of the drawn line. */
const lineYs = (html: string) =>
  [...(/d="([^"]*)" fill="none"/.exec(html)?.[1] ?? "").matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) =>
    Number(m[1]),
  );

describe("LineChart (D68)", () => {
  const html = render(series([100, 90, 130], 3.5 * DAY), [
    { from: new Date(T0 + 3 * DAY), to: new Date(T0 + 3.1 * DAY) },
  ]);

  it("draws no SVG <text>: every label is HTML, so next/og's Satori can draw it", () => {
    expect(html).toContain("<svg");
    expect(html).not.toMatch(/<text[\s>]/);
    expect(html).toMatch(/>130M<\/span><span[^>]*>90M</);
  });

  it("names the image by its first and last value", () => {
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Might: 100M on 11-09, 130M on 11-16"');
  });

  it("draws a flat line for a series that hardly moves, and 0 on the bottom edge", () => {
    const near = lineYs(render(series([3_000_000, 3_000_001, 3_000_002])));
    expect(Math.max(...near) - Math.min(...near)).toBeLessThan(1);
    expect(lineYs(render(series([0, 0, 0])))).toEqual([100, 100, 100]);
  });

  it("shows one value label when the highest and lowest round to the same text", () => {
    expect(render(series([0, 0, 0])).match(/>0M</g)).toHaveLength(1);
    expect(render(series([3, 3, 3])).match(/>3M</g)).toHaveLength(1);
  });

  it("gives every daily reading a dot up to 30, and above that only the event readings keep theirs", () => {
    const dots = (page: string) =>
      /d="([^"]*)" stroke="currentColor" stroke-width="6"/.exec(page)?.[1];
    const hollow = (page: string) =>
      /d="([^"]*)" stroke="currentColor" stroke-width="8"/.exec(page)?.[1];
    expect(
      dots(render(series(Array.from({ length: 30 }, (_, i) => 100 + i))))?.match(/h0/g),
    ).toHaveLength(30);
    const many = series(Array.from({ length: 35 }, (_, i) => 100 + i));
    const page = render(many.map((p, i) => ({ ...p, mark: i % 10 === 0 })));
    expect(dots(page)).toBe("");
    expect(hollow(page)?.match(/h0/g)).toHaveLength(4);
  });

  it("draws the line from the daily reads only: an event's End dip is a hollow dot, not a fall of the line (D158)", () => {
    const reads: ChartPoint[] = [
      ...series([40.0, 40.2, 40.4]),
      { at: new Date(T0 + 2.5 * DAY), value: 37.0, mark: true }, // the event's End, 9 % lower
      ...series([40.5, 40.6, 40.7]).map((p) => ({ ...p, at: new Date(p.at.getTime() + 3 * DAY) })),
    ];
    const page = render(reads);
    const ys = lineYs(page);
    expect(ys).toHaveLength(6);
    // The daily line stays in the top part of the chart; only the hollow dot sits at the floor.
    expect(Math.max(...ys)).toBeLessThan(30);
    expect(/d="M[\d.]+ ([\d.]+)h0" stroke="currentColor" stroke-width="8"/.exec(page)?.[1]).toBe(
      "100.00",
    );
  });

  it("adds the time to the first and last date when they are the same day", () => {
    const same = render(series([100, 110], 3_600_000));
    expect(same).toContain(">11-09, 08:01<");
    expect(same).toContain(">11-09, 09:01<");
  });

  it("names a daily read by its own day and never with a time, even when the chart is one day", () => {
    const chart = (at: string) =>
      render(
        [
          { at: new Date("2026-11-28T12:00:00Z"), value: 40, mark: true }, // Sat 10:00 ST, the Start
          { at: new Date(at), day: new Date("2026-11-28T12:00:00Z"), value: 41 },
        ],
        [],
        { id: "might" },
      );
    // Sat 21:00 ST, the same date in UTC.
    const same = chart("2026-11-28T23:00:00Z");
    expect(same).toContain('aria-label="Might: 40M on 11-28, 12:00, 41M on 11-28"');
    expect(same).toContain('<span class="font-semibold">11-28</span> · 41M');
    // Sat 23:31 ST, the next date in UTC: the name and the readout say the day is the server's (issue 969),
    // the dates under the chart stay short.
    const next = chart("2026-11-29T01:31:00Z");
    expect(next).toContain('aria-label="Might: 40M on 11-28, 12:00, 41M on 11-28 server time"');
    expect(next).toContain('<span class="font-semibold">11-28 server time</span> · 41M');
    expect(next).toContain("<span>11-28, 12:00</span><span>11-28</span>");
  });

  it("marks an event at least 6 px wide, and a wide event as a tick at each end", () => {
    expect(html).toMatch(/width:max\([\d.]+%, 6px\)/);
    const wide = render(series([100, 90], DAY), [{ from: new Date(T0), to: new Date(T0 + DAY) }]);
    expect(wide.match(/border-dashed/g)).toHaveLength(2);
  });

  it("draws no Start edge for an event cut at the chart's start (issue 969)", () => {
    const cut = { from: new Date(T0), to: new Date(T0 + 0.1 * DAY), cut: true };
    expect(render(series([100, 90], DAY), [cut])).toMatch(/inset-y-0 border-r border-dashed/);
    const wide = render(series([100, 90], DAY), [{ ...cut, to: new Date(T0 + DAY) }]);
    expect(wide.match(/border-dashed/g)).toHaveLength(1);
  });
});
