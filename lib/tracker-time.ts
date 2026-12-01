// The one way a figure's tracker time is written (issue 1034): the reading's own data time (`data_at`,
// `source_updated_at`, `observed_at`, `map_updated_at`; D132 amendment of 2026-11-30, D173 point 5), never
// when we read it. Public pages, the desk, Discord and the event picture each pass their own date words
// (`TimeWords`: the public `Clock`, the desk's `deskTimeWords`), so the language and the zone stay theirs and
// the rules stay here: a missing time is nothing, never a guess; the day shows unless every time falls on
// the day the view is about (`ref`); a reading whose alliances were read over a few minutes is a range.
import { fill } from "./words";

/** A clock's parts: "Nov 28", "14:01", and the zone word after the last time ("server time", "ST"). */
export interface TimeWords {
  day: (d: Date) => string;
  hhmm: (d: Date) => string;
  word?: string;
}

/** One reading's tracker time: an instant, epoch ms, or its earliest and latest time (`[from, to]`). */
export type TrackerAt = Date | number | readonly [number, number];

const edges = (at: TrackerAt): [Date, Date] =>
  at instanceof Date
    ? [at, at]
    : typeof at === "number"
      ? [new Date(at), new Date(at)]
      : [new Date(at[0]), new Date(at[1])];

/** Every time falls on `ref`'s day; with no `ref` the day always shows. */
const onDay = (w: TimeWords, ats: Date[], ref: Date | null | undefined) =>
  !!ref && ats.every((d) => w.day(d) === w.day(ref));

const withWord = (text: string, w: TimeWords) => (w.word ? `${text} ${w.word}` : text);

/** "14:01", "13:58–14:01", with its day "Nov 28, 13:58–14:01", and across midnight
 * "Nov 28, 23:58 – Nov 29, 00:03". No zone word. Null without a time. */
export function trackerTimes(
  at: TrackerAt | null | undefined,
  w: TimeWords,
  withDay = false,
): string | null {
  if (at == null) return null;
  const [a, b] = edges(at);
  if (w.day(a) !== w.day(b)) return `${w.day(a)}, ${w.hhmm(a)} – ${w.day(b)}, ${w.hhmm(b)}`;
  const [ta, tb] = [w.hhmm(a), w.hhmm(b)];
  const time = ta === tb ? ta : `${ta}–${tb}`;
  return withDay ? `${w.day(a)}, ${time}` : time;
}

/** One reading's time with the zone word: "14:01 server time" on `ref`'s day, else with its day. */
export function trackerTime(
  at: TrackerAt | null | undefined,
  w: TimeWords,
  ref?: Date | null,
): string | null {
  if (at == null) return null;
  const text = trackerTimes(at, w, !onDay(w, edges(at), ref));
  return text && withWord(text, w);
}

/** A gain's two readings, the zone word after the second; both carry their day unless every time falls on
 * `ref`'s day. Null when either time is missing. */
export function trackerSpan(
  from: TrackerAt | null | undefined,
  to: TrackerAt | null | undefined,
  w: TimeWords,
  ref?: Date | null,
): { from: string; to: string } | null {
  if (from == null || to == null) return null;
  const withDay = !onDay(w, [...edges(from), ...edges(to)], ref);
  const [a, b] = [trackerTimes(from, w, withDay), trackerTimes(to, w, withDay)];
  return a && b ? { from: a, to: withWord(b, w) } : null;
}

/** The "as of" line's two wordings: one reading (`{time}`), a gain's two readings (`{from}`, `{to}`). */
export interface AsOfLabels {
  at: string;
  span: string;
}

export type AsOfTimes =
  | { at: TrackerAt | null | undefined }
  | { from: TrackerAt | null | undefined; to: TrackerAt | null | undefined };

/** "As of Nov 28, 14:01 server time" or "Tracker data: 11:58–12:01 to 13:59 server time"; null when a time
 * is missing, so nothing shows rather than a wrong time. */
export function asOfText(
  times: AsOfTimes,
  w: TimeWords,
  labels: AsOfLabels,
  ref?: Date | null,
): string | null {
  if ("at" in times) {
    const time = trackerTime(times.at, w, ref);
    return time && fill(labels.at, { time });
  }
  const span = trackerSpan(times.from, times.to, w, ref);
  return span && fill(labels.span, span);
}
