// A line over time (D68, D158): hand-built inline SVG, no chart library. The SVG holds only the line and its
// dots; the line joins readings of one cadence (the daily reads), and readings of another (`mark`: an event's
// Start and End) are hollow dots off the line, inside the event's band, so an event's dip is not drawn as a
// fall of the daily line. Every label (highest and lowest value, first and last date) and every event mark is HTML around
// it, never SVG <text>, so the same drawing can go into a next/og picture, whose Satori renderer refuses
// <text>. Colours are tokens, so dark mode follows. The numbers themselves sit in text or a table beside
// the chart; the chart only shows their shape.
import { type Dictionary } from "@/lib/copy";
import { fill } from "@/lib/words";

import { Readout } from "./Readout";

export interface ChartPoint {
  /** Its place on the time axis. */
  at: Date;
  /** A daily read's server day (`dayDate`), shown as its date, never with a time. Where `at` is on another date
   * of the viewer's clock, the date says it is the server's, so it does not look out of order. */
  day?: Date;
  value: number;
  /** Read at an event: a hollow dot off the line, never a point of it (D158). */
  mark?: boolean;
}

/** Shapes are drawn in a 100 × 100 box stretched to the chart's size; strokes keep their width. */
const BOX = 100;
/** The top and bottom hairlines. */
const EDGES = `M0 0H${BOX}M0 ${BOX}H${BOX}`;
const MUTED = "text-xs tabular-nums text-ink/70";
/** Up to this many readings on the line every one has a dot. */
const DOTS_EACH = 30;
/** The line's value range is at least this share of its highest value, so a flat line draws flat. */
const MIN_SPAN = 0.05;
/** An event mark is at least this wide in px; an event wider than this share of the chart is a tick at each end. */
const MARK_PX = 6;
const WIDE_EVENT = 40;
/** The chart's height in px (Tailwind h-32 and h-16) and the least gap between two value labels (text-xs). */
const HEIGHT = { regular: 128, small: 64 };
const LABEL_GAP = 16;
/** The peak's date is left out this close (in chart %) to either end, where it is the first or last date. */
const PEAK_CLEAR = 5;

/**
 * Time across, value up; the value range covers every reading (the event reads too) and is padded around the
 * data when it is under MIN_SPAN of the top. The line joins the readings that are not marks.
 */
function shapes(points: ChartPoint[], first: ChartPoint, last: ChartPoint) {
  const [t0, t1] = [first.at.getTime(), last.at.getTime()];
  const values = points.map((p) => p.value);
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  const span = Math.max(hi - lo, hi * MIN_SPAN) || 1;
  // Centred on the data, but never below zero for a series that is not: 0 kills sit on the bottom edge.
  const centred = (lo + hi) / 2 - span / 2;
  const floor = lo >= 0 ? Math.max(centred, 0) : centred;
  const x = (d: Date) => (t1 === t0 ? BOX / 2 : ((d.getTime() - t0) / (t1 - t0)) * BOX);
  const y = (v: number) => BOX - ((v - floor) / span) * BOX;
  const at = (p: ChartPoint) => `${x(p.at).toFixed(2)} ${y(p.value).toFixed(2)}`;
  const daily = points.filter((p) => !p.mark);
  return {
    x,
    lo,
    hi,
    yLo: y(lo),
    yHi: y(hi),
    line: daily.map((p, i) => `${i === 0 ? "M" : "L"}${at(p)}`).join(""),
    // A zero-length segment with a round cap is a dot that stays round when the box is stretched.
    dots: (daily.length <= DOTS_EACH ? daily : []).map((p) => `M${at(p)}h0`).join(""),
    marks: points
      .filter((p) => p.mark)
      .map((p) => `M${at(p)}h0`)
      .join(""),
  };
}

/**
 * The highest and the lowest value, each beside its own height on the line. Equal texts give one label;
 * two labels closer than a line of text are moved apart around their middle.
 */
function valueLabels(hi: string, lo: string, yHi: number, yLo: number, height: number) {
  const [a, b] = [(yHi / BOX) * height, (yLo / BOX) * height];
  if (hi === lo) return [{ text: hi, top: (a + b) / 2 }];
  if (b - a >= LABEL_GAP)
    return [
      { text: hi, top: a },
      { text: lo, top: b },
    ];
  const top = Math.min(Math.max((a + b) / 2 - LABEL_GAP / 2, 0), height - LABEL_GAP);
  return [
    { text: hi, top },
    { text: lo, top: top + LABEL_GAP },
  ];
}

/**
 * Each event from its Start to its End (in chart %): a light band with dashed edges, so the hollow dots of
 * its readings show inside it; a wide event is a tick at each end instead. A band `cut` at the chart's start
 * has no edge there, which would look like its Start.
 */
function EventMarks({ bands, x }: { bands: Band[]; x: (d: Date) => number }) {
  const marks = bands.flatMap((b) => {
    const [from, to] = [x(b.from), x(b.to)];
    if (to - from <= WIDE_EVENT) return [{ from, to, open: b.cut === true }];
    return [...(b.cut ? [] : [{ from, to: from, open: false }]), { from: to, to, open: false }];
  });
  return marks.map((m) => (
    <div
      key={`${m.from}|${m.to}`}
      aria-hidden="true"
      className={`absolute inset-y-0 ${m.open ? "border-r" : "border-x"} border-dashed border-ink/50 bg-ink/10`}
      style={{
        left: `calc(${(m.from + m.to) / 2}% - max(${(m.to - m.from) / 2}%, ${MARK_PX / 2}px))`,
        width: `max(${m.to - m.from}%, ${MARK_PX}px)`,
      }}
    />
  ));
}

/**
 * The highest reading's date under it (issue 473), on its own line under the first and last dates so the
 * three never meet, kept inside the chart's width. Not at either end, whose date is written already. The
 * newest of equal highs.
 */
function PeakDate({
  points,
  hi,
  x,
  when,
}: {
  points: ChartPoint[];
  hi: number;
  x: (d: Date) => number;
  when: (p: ChartPoint) => string;
}) {
  const peak = points.findLast((p) => p.value === hi);
  const left = peak ? x(peak.at) : 0;
  if (!peak || left < PEAK_CLEAR || left > BOX - PEAK_CLEAR) return null;
  return (
    <div aria-hidden="true" className={`relative h-4 ${MUTED}`}>
      <span
        className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
        style={{ left: `clamp(2.5rem, ${left}%, calc(100% - 2.5rem))` }}
      >
        ↑ {when(peak)}
      </span>
    </div>
  );
}

/** The event readings' dots: an ink dot with a paper dot inside it, off the line. */
function HollowDots({ d, small }: { d: string; small: boolean }) {
  return (
    <>
      <path
        d={d}
        stroke="currentColor"
        strokeWidth={small ? 7 : 8}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={d}
        stroke="currentColor"
        strokeWidth={small ? 3 : 4}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className="text-paper"
      />
    </>
  );
}

/** A daily read is its day; another reading is its date, with its time when `timed`. With `server` (the
 * readout and the accessible name, not the dates under the chart), a daily read whose data is on another
 * date of the viewer's clock says that its day is the server's, so the steps do not look out of order. */
const dateOf = (
  p: ChartPoint,
  timed: boolean,
  { date, time }: Pick<LineChartProps, "date" | "time">,
  server?: string,
) => {
  const day = date(p.day ?? p.at);
  if (p.day) return server && day !== date(p.at) ? `${day} ${server}` : day;
  return timed ? `${day}, ${time(p.at)}` : day;
};

/** An event's time window, from its Start to its End reading; `cut` when it began before the chart. */
interface Band {
  from: Date;
  to: Date;
  cut?: boolean;
}

interface LineChartProps {
  /** Oldest first, at least two. */
  points: ChartPoint[];
  /** Each is marked on the chart. */
  bands?: Band[];
  /** What the line is, e.g. "Might": the start of the accessible name. */
  label: string;
  value: (n: number) => string;
  date: (d: Date) => string;
  /** Time of day: the first and last date also show it when they fall on the same day. */
  time: (d: Date) => string;
  small?: boolean;
  copy: Dictionary;
  /**
   * A readout under the chart (D158 rule 7 (a)): a tap near a reading, or the ‹ › steps, names its date and
   * value. `id` is unique on the page. Left out where the drawing must stay plain HTML and SVG.
   */
  readout?: { id: string };
}

/**
 * One tap zone per reading, from halfway to the one before to halfway to the one after, full height, with a
 * hairline at the reading that shows while it is the readout's (`aria-current`).
 */
function TapZones({ points, x }: { points: ChartPoint[]; x: (d: Date) => number }) {
  const at = points.map((p) => x(p.at));
  return at.map((mid, i) => {
    const from = i === 0 ? 0 : (mid + (at[i - 1] as number)) / 2;
    const to = i === at.length - 1 ? BOX : (mid + (at[i + 1] as number)) / 2;
    return (
      <div
        key={i}
        data-at={i}
        aria-hidden="true"
        className="group/at absolute inset-y-0 cursor-pointer"
        style={{ left: `${from}%`, width: `${to - from}%` }}
      >
        <span
          className="absolute inset-y-0 hidden w-px bg-plum group-aria-[current=true]/at:block"
          style={{ left: `${((mid - from) / Math.max(to - from, 0.01)) * 100}%` }}
        />
      </div>
    );
  });
}

export function LineChart(props: LineChartProps) {
  const { points, readout, value, copy } = props;
  const chart = <Drawing {...props} />;
  if (!readout) return chart;
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  const sameDay = dateOf(first, false, props) === dateOf(last, false, props);
  return (
    <Readout
      id={readout.id}
      items={points.map((p) => ({
        // A daily read is its day; an event's reading, or a chart of one day, also says its time.
        label: dateOf(p, sameDay || p.mark === true, props, copy.time.serverTime),
        line: p.mark ? `${value(p.value)} · ${copy.ledger.readoutEventRead}` : value(p.value),
      }))}
      initial={points.length - 1}
      words={{ earlier: copy.ledger.readoutEarlier, later: copy.ledger.readoutLater }}
    >
      {chart}
    </Readout>
  );
}

function Drawing({
  points,
  bands = [],
  label,
  value,
  date,
  time,
  small = false,
  copy,
  readout,
}: LineChartProps) {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  const { x, lo, hi, yLo, yHi, line, dots, marks } = shapes(points, first, last);
  const sameDay = dateOf(first, false, { date, time }) === dateOf(last, false, { date, time });
  const when = (p: ChartPoint, server?: string) => dateOf(p, sameDay, { date, time }, server);
  const name = fill(copy.ledger.chart, {
    label,
    first: value(first.value),
    from: when(first, copy.time.serverTime),
    last: value(last.value),
    to: when(last, copy.time.serverTime),
  });
  const labels = valueLabels(value(hi), value(lo), yHi, yLo, small ? HEIGHT.small : HEIGHT.regular);
  return (
    <figure className="flex gap-2">
      <div className="min-w-0 flex-1 px-1">
        <div className="relative">
          <EventMarks bands={bands} x={x} />
          <svg
            role="img"
            aria-label={name}
            viewBox={`0 0 ${BOX} ${BOX}`}
            preserveAspectRatio="none"
            className={`relative block w-full overflow-visible text-ink ${small ? "h-16" : "h-32"}`}
          >
            <path
              d={EDGES}
              stroke="currentColor"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              className="text-rule"
            />
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={dots}
              stroke="currentColor"
              strokeWidth={small ? 5 : 6}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            <HollowDots d={marks} small={small} />
          </svg>
          {readout && <TapZones points={points} x={x} />}
        </div>
        <div aria-hidden="true" className={`mt-1 flex justify-between ${MUTED}`}>
          <span>{when(first)}</span>
          <span>{when(last)}</span>
        </div>
        <PeakDate points={points} hi={hi} x={x} when={when} />
      </div>
      {/* A fixed width, so the charts of one card line up whatever their labels. */}
      <div aria-hidden="true" className={`relative w-14 shrink-0 text-right ${MUTED}`}>
        {labels.map((l) => (
          <span key={l.top} className="absolute right-0 -translate-y-1/2" style={{ top: l.top }}>
            {l.text}
          </span>
        ))}
      </div>
    </figure>
  );
}
