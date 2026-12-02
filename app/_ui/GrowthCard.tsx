// The growth card (issue 822), shared by the alliance page and the player page (issue 824): one small line
// chart per measure, stacked on one time axis (never a dual axis, D158), over 7, 30 or 90 days of daily reads,
// each with its change line (`+258.8M over 7 days`). The range is in the address (`?range=30d`), so a link
// reopens it; the charts are drawn on the server (D68). The player page adds its events: a lead line, the
// event readings as hollow dots inside their Start-to-End windows, and a note under the first chart.
import Link from "next/link";
import type { ReactNode } from "react";

import type { Dictionary } from "@/lib/copy";
import { fill } from "@/lib/words";

import { LineChart, type ChartPoint } from "./charts/LineChart";
import { dayDate, type Clock } from "./format";
import { changeLine, GROWTH_RANGES, inRange, type GrowthRange } from "./growth";
import { LABEL } from "./StatTable";

export interface GrowthSeries {
  /** Unique on the page: the readout's id. */
  key: string;
  label: string;
  /** One point per daily read, oldest first; every series of a card has the same days. `at`: when the game's
   * data was read, needed beside `marks` to put both in their real order; without it the day is the place. */
  points: { day: string; value: number; at?: Date }[];
  /** Readings of another cadence (an event's Start or End), drawn as hollow dots off the line. */
  marks?: { at: Date; value: number }[];
  format: (n: number) => string;
}

/** The 7, 30 and 90 days chips, in the address; also on a member's own page (issue 914). */
export function GrowthRanges({
  range,
  hrefOf,
  copy,
}: {
  range: GrowthRange;
  hrefOf: (r: GrowthRange) => string;
  copy: Dictionary;
}) {
  return (
    <nav aria-label={copy.alliancePage.range}>
      <ul className="flex gap-2">
        {GROWTH_RANGES.map((r) => (
          <li key={r}>
            <Link
              href={hrefOf(r)}
              scroll={false}
              aria-current={r === range ? "page" : undefined}
              className="drawn-frame-soft tint-button inline-flex min-h-11 min-w-11 items-center justify-center px-3 text-sm font-medium tabular-nums text-plum aria-[current=page]:bg-plum/10"
            >
              {fill(copy.alliancePage.days, { n: r })}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function GrowthCard({
  series,
  range,
  hrefOf,
  clock,
  copy,
  lead,
  bands = [],
  note,
}: {
  series: GrowthSeries[];
  range: GrowthRange;
  hrefOf: (r: GrowthRange) => string;
  clock: Clock;
  copy: Dictionary;
  /** A line above the charts, told whether the first chart's change line stops before its newest reading (an
   * event's), as that line says. */
  lead?: (toDaily: boolean) => ReactNode;
  /** Event windows, from Start to End, marked on every chart. */
  bands?: { from: Date; to: Date }[];
  /** A line under the first chart, from the windows drawn on it, each with its own Start and End. */
  note?: (drawn: { from: Date; to: Date }[]) => ReactNode;
}) {
  const shown = series.map((s) => {
    const points = inRange(s.points, range);
    // From the first daily read on, so the chart starts where its change line does.
    const from = points[0]?.at?.getTime() ?? Infinity;
    const marks = (s.marks ?? []).filter((m) => m.at.getTime() >= from);
    // One list for the accessible name, the readout, its steps and links, and the change line's end.
    const readings: ChartPoint[] = [
      ...points.map((p) => {
        const day = dayDate(p.day);
        return { at: p.at ?? day, day, value: p.value };
      }),
      ...marks.map((m) => ({ ...m, mark: true })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime());
    // The line joins daily reads only (D158 rule 4): when an event's reading is the newest, the change line
    // (and the lead, for the first chart) says it ends before it.
    return { ...s, points, marks, readings, toDaily: readings.at(-1)?.mark === true };
  });
  const enough = shown.every((s) => s.points.length >= 2);
  const leadText = lead?.(shown[0]?.toDaily ?? false);
  return (
    <section className="mt-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-subhead text-display-md">{copy.alliancePage.growth}</h2>
        <GrowthRanges range={range} hrefOf={hrefOf} copy={copy} />
      </div>
      {!enough ? (
        <p className="text-sm text-ink/70">{copy.ledger.progressEmpty}</p>
      ) : (
        <div className="drawn-card p-3">
          {leadText && <p className="mb-3">{leadText}</p>}
          {shown.map((s, i) => {
            const { readings } = s;
            const change = changeLine(s.points, s.format, copy);
            const line =
              change && s.toDaily ? fill(copy.alliancePage.toDaily, { line: change }) : change;
            // A window that began before the first reading is drawn from that reading on, open there. A window
            // is drawn, and noted, only with its dots: its Start and End on the chart each need a value.
            const start = (readings[0] as ChartPoint).at;
            const dot = (d: Date) =>
              d < start || s.marks.some((m) => m.at.getTime() === d.getTime());
            const drawn = bands.filter((b) => b.to >= start && dot(b.from) && dot(b.to));
            return (
              <div key={s.key} className={i > 0 ? "mt-4" : undefined}>
                <h3 className={LABEL}>{s.label}</h3>
                {line && <p className="mb-1 tabular-nums">{line}</p>}
                <LineChart
                  points={readings}
                  bands={drawn.map((b) => (b.from < start ? { ...b, from: start, cut: true } : b))}
                  label={s.label}
                  value={s.format}
                  date={clock.day}
                  time={clock.hhmm}
                  small
                  readout={{ id: `growth-${s.key}` }}
                  copy={copy}
                />
                {i === 0 && note?.(drawn)}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
