// One event's server pulse as a strip of boxes on the server clock (issue 284, D86): a column per
// 15-minute slot, shared by every strip on the page so noon is noon in each; a bar as high as the slot's
// kills against `peak`, the kills its dashed top line stands for, written above it in HTML (D158 rule 2: a
// taller column always holds more kills); a hollow stub where the game sent no update; a hairline where
// nothing could be read; the busiest 30 minutes in the darker colour, the chosen column underlined (one
// style each, issue 903); the top line's kills and the hours in HTML, the hours thinned to fit a
// phone with the Start and End always named (`hourAxis`, issue 964); every figure in `PulseDetails`, which
// the pages show while the `chart-details` flag is on (D91). The desk's KvK debrief draws its own alliance's
// slots with it (issue 284), in its own words and with the KvK's hours shaded (`band`).
// A chart under D68 (hand-built, no library, HTML boxes by its amendment of PR 319, labels in HTML, numbers
// beside it). Nothing is hover-only and nothing scrolls sideways: the columns share the width.
import type { CSSProperties } from "react";

import type { Dictionary } from "@/lib/copy";
import type { EventClock } from "@/lib/fight-clock";
import { fill } from "@/lib/words";

import { Bar } from "./charts/Bar";
import type { ReadoutItem } from "./charts/Readout";
import { compact, shareText, type Clock } from "./format";
import { MoreBar, LABEL } from "./StatTable";

export const FIGHT_CLOCK_PATH = "/events/fight-clock";

export interface Column {
  minute: number;
  at: Date;
}

const grid = (n: number): CSSProperties => ({
  gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
});

/** The most kills any slot of these strips gained: the top line of strips drawn on one scale. */
export const peakKills = (clocks: readonly EventClock[]) =>
  Math.max(0, ...clocks.flatMap((c) => c.slots.map((s) => s.kills ?? 0)));

/** The fight clock's sentence for one event (issue 903): its busiest 30 minutes, their kills and their share
 * of the event's kills since Start, or that there are too few readings to name them. */
export function clockHeadline(
  clock: EventClock,
  everyMin: number,
  zone: Clock,
  copy: Dictionary,
  locale: string,
): string {
  const b = clock.busiest;
  return b
    ? fill(copy.ledger.fightClockHeadline, {
        from: zone.hhmm(b.from),
        to: zone.time(b.to),
        kills: compact(b.kills, locale),
        share: shareText(b.share, locale),
      })
    : fill(copy.ledger.fightClockNoBusiest, { span: 2 * everyMin });
}

/** The event's busiest 30 minutes in a sentence, or that there are too few readings to name them. */
export function busiestText(
  clock: EventClock,
  everyMin: number,
  zone: Clock,
  copy: Dictionary,
  locale: string,
): string {
  const [b, span] = [clock.busiest, 2 * everyMin];
  return b
    ? fill(copy.ledger.liveBusiestDone, {
        span,
        from: zone.hhmm(b.from),
        to: zone.time(b.to),
        share: shareText(b.share, locale),
      })
    : fill(copy.ledger.fightClockNoBusiest, { span });
}

/** How many alliances an event's slots and shares leave out (`EventPulse.noTotal`); null with none. */
export const noTotalText = (noTotal: readonly number[] | undefined, copy: Dictionary) =>
  noTotal ? fill(copy.ledger.noTotal, { list: noTotal.length }) : null;

/** The room one axis label takes with its gap, in px: "00:00" in text-xs is about 31 px wide. */
const LABEL_PX = 40;
/** The strip's width on a 360 px phone (16 px gutters) and from 640 px, the `sm` breakpoint (24 px). */
const STRIP_PX = { narrow: 328, wide: 592 };
const HOUR_STEPS = [1, 2, 3, 4, 6, 12, 24];
/** Each label's classes by where it shows (`${narrow}${wide}`). */
const SHOWN: Record<string, string> = {
  truetrue: "",
  truefalse: "sm:hidden",
  falsetrue: "hidden sm:block",
};

/** The column edges labelled on a strip `width` px wide: the first column's start and the last one's end
 * (`columns.length`), and between them every k-th full hour, k the smallest step whose hours stand a
 * label's room apart, leaving out an hour too close to the Start, the End or the hour before it. */
function axisEdges(columns: readonly Column[], width: number): number[] {
  const n = columns.length;
  const room = (LABEL_PX * n) / width;
  const hours = columns.flatMap((c, i) => (i > 0 && c.minute % 60 === 0 ? [i] : []));
  const every = (k: number) =>
    hours.filter((i) => Math.floor((columns[i] as Column).minute / 60) % k === 0);
  const step =
    HOUR_STEPS.map(every).find((h) =>
      h.every((i, j) => j === 0 || i - (h[j - 1] as number) >= room),
    ) ?? every(24);
  const kept = [0];
  for (const i of step)
    if (i - (kept.at(-1) as number) >= room && n - room - i >= room) kept.push(i);
  return [...kept, n];
}

/**
 * The hour axis under a strip (issue 964): each label at its own column's left edge, the End at the last
 * column's right edge, thinned so none overlaps another on a 360 px phone (`narrow`) or from 640 px (`wide`).
 * Every bar keeps its time in the readout and Details; only the axis thins.
 */
export function hourAxis(columns: readonly Column[], everyMin: number, zone: Clock) {
  const narrow = new Set(axisEdges(columns, STRIP_PX.narrow));
  const wide = new Set(axisEdges(columns, STRIP_PX.wide));
  const last = columns.at(-1);
  if (!last) return [];
  return [...new Set([...narrow, ...wide])]
    .sort((a, b) => a - b)
    .map((at) => ({
      at,
      text: zone.hhmm(
        at === columns.length
          ? new Date(last.at.getTime() + everyMin * 60_000)
          : (columns[at] as Column).at,
      ),
      narrow: narrow.has(at),
      wide: wide.has(at),
    }));
}

/** A strip's words: "{kills} kills", and the two slots with no figure. The desk passes its own (issue 284). */
export interface StripWords {
  kills: string;
  noUpdate: string;
  noReading: string;
}

/** The public pages' strip words. */
export const stripWords = (copy: Dictionary): StripWords => ({
  kills: copy.ledger.readoutKills,
  noUpdate: copy.ledger.liveNoUpdate,
  noReading: copy.ledger.liveNoReading,
});

/** The kills the strip's top line stands for, in HTML above it. */
function TopLine({ peak, words, locale }: { peak: number; words: StripWords; locale: string }) {
  return (
    <p className="text-xs tabular-nums text-ink/70">
      {fill(words.kills, { kills: compact(peak, locale) })}
    </p>
  );
}

export function PulseStrip({
  columns,
  clock,
  everyMin,
  zone,
  words,
  locale,
  peak,
  band,
}: {
  columns: Column[];
  clock: EventClock;
  /** The kills the top line stands for (`peakKills` of the strips drawn on one scale), written above it. */
  peak: number;
  everyMin: number;
  zone: Clock;
  words: StripWords;
  locale: string;
  /** Server-clock minutes [from, to) shaded behind their columns (the desk's KvK, 12:00–16:00); its words are
   * the page's, beside the strip. */
  band?: { from: number; to: number };
}) {
  const slotOf = new Map(clock.slots.map((s, i) => [s.minute, { s, i }]));
  const busiest = clock.busiest;
  const shade = (minute: number) =>
    band && minute >= band.from && minute < band.to ? "bg-ink/10" : "";
  return (
    <div>
      <TopLine peak={peak} words={words} locale={locale} />
      <ul
        className="grid h-14 gap-0.5 border-t border-dashed border-ink/40"
        style={grid(columns.length)}
      >
        {columns.map((c, at) => {
          const hit = slotOf.get(c.minute);
          if (!hit) return <li key={c.minute} data-at={at} aria-hidden="true" />;
          const { s, i } = hit;
          const span = `${zone.hhmm(s.at)}–${zone.hhmm(new Date(s.at.getTime() + everyMin * 60_000))}`;
          const inBusiest = busiest !== null && (i === busiest.index || i === busiest.index + 1);
          return (
            <li
              key={c.minute}
              // The column's place on the shared clock: a tap picks it in the readout under the strips,
              // which underlines it.
              data-at={at}
              className={`flex min-w-0 cursor-pointer flex-col justify-end border-b-2 border-transparent px-px pb-px aria-[current=true]:border-ink ${shade(c.minute)}`}
            >
              {s.state === "moved" ? (
                <Bar
                  axis="column"
                  share={peak > 0 ? (s.kills ?? 0) / peak : 0}
                  tone={`rounded-t-sm ${inBusiest ? "bg-plum" : "bg-plum/60"}`}
                  className="h-full w-full"
                />
              ) : s.state === "still" ? (
                <div className="h-2 w-full rounded-sm border border-dashed border-ink/60" />
              ) : (
                <div className="h-px w-full bg-ink/50" />
              )}
              <span className="sr-only">
                {span}:{" "}
                {s.state === "moved"
                  ? fill(words.kills, { kills: compact(s.kills ?? 0, locale) })
                  : s.state === "still"
                    ? words.noUpdate
                    : words.noReading}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-1 grid text-xs tabular-nums text-ink/70" style={grid(columns.length)}>
        {hourAxis(columns, everyMin, zone).map((m) => (
          <span
            key={m.at}
            // Row 1 for each: a label placed after a later column must not drop to a second row.
            style={{ gridColumn: Math.min(m.at, columns.length - 1) + 1, gridRow: 1 }}
            // The End sits on the strip's right edge and grows to the left, never past the page.
            className={`whitespace-nowrap ${m.at === columns.length ? "justify-self-end" : ""} ${SHOWN[`${m.narrow}${m.wide}`]}`}
          >
            {m.text}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * One readout for every strip drawn together (D158 rule 7 (a)): for each column of the shared clock, its
 * interval and each event's kills there ("A 3.1K kills · B No update"). It starts on the first event's
 * busiest slot, else the last column.
 */
export function stripsReadout(
  columns: Column[],
  events: { short: string; clock: EventClock }[],
  everyMin: number,
  zone: Clock,
  copy: Dictionary,
  locale: string,
): { items: ReadoutItem[]; initial: number } {
  const items = columns.map((c) => ({
    label: `${zone.hhmm(c.at)}–${zone.hhmm(new Date(c.at.getTime() + everyMin * 60_000))}`,
    line: events
      .map((e) => {
        const s = e.clock.slots.find((x) => x.minute === c.minute);
        const figure = !s
          ? "—"
          : s.state === "moved"
            ? fill(copy.ledger.readoutKills, { kills: compact(s.kills ?? 0, locale) })
            : s.state === "still"
              ? copy.ledger.liveNoUpdate
              : copy.ledger.liveNoReading;
        return `${e.short} ${figure}`;
      })
      .join(" · "),
  }));
  const first = events[0]?.clock;
  const busiest = first?.busiest ? first.slots[first.busiest.index]?.minute : undefined;
  const at = columns.findIndex((c) => c.minute === busiest);
  return { items, initial: at >= 0 ? at : columns.length - 1 };
}

/** The figures of one or more strips, one row per slot, under Details: the kills gained by each event, or
 * the words for a slot with no figure. */
export function PulseDetails({
  columns,
  events,
  clock,
  everyMin,
  copy,
  locale,
  lead,
}: {
  columns: Column[];
  events: { key: string; label: string; clock: EventClock }[];
  clock: Clock;
  everyMin: number;
  copy: Dictionary;
  locale: string;
  /** The name Details is announced with. */
  lead: string;
}) {
  const cell = "py-1 pl-2 text-right align-top";
  return (
    <MoreBar
      row={{
        key: "pulse-details",
        lead,
        metrics: [],
        detail: (
          <table className="w-full border-collapse text-sm tabular-nums">
            <thead>
              <tr className="border-b border-rule">
                <th scope="col" className={`py-1 text-left font-normal ${LABEL}`}>
                  {copy.ledger.liveInterval} · {clock.zone}
                </th>
                {events.map((e) => (
                  <th key={e.key} scope="col" className={`${cell} ${LABEL}`}>
                    {e.label} · {copy.ledger.kills}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {columns.map((c) => (
                <tr key={c.minute} className="border-b border-rule last:border-0">
                  <th scope="row" className="py-1 text-left font-normal">
                    {clock.hhmm(c.at)}–{clock.hhmm(new Date(c.at.getTime() + everyMin * 60_000))}
                  </th>
                  {events.map((e) => {
                    const s = e.clock.slots.find((x) => x.minute === c.minute);
                    return (
                      <td key={e.key} className={cell}>
                        {!s ? (
                          <span className="text-ink/70">—</span>
                        ) : s.state === "moved" ? (
                          <span className="font-medium">{compact(s.kills ?? 0, locale)}</span>
                        ) : (
                          <span className="text-ink/70">
                            {s.state === "still"
                              ? copy.ledger.liveNoUpdate
                              : copy.ledger.liveNoReading}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        ),
      }}
      copy={copy}
    />
  );
}
