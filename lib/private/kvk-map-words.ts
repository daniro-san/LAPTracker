// Words the KvK map's card and its timeline route share: a time in ST, a reading's short name, a last known
// place or why there is none, and one member's timeline rows.
import { fill } from "../words";
import { clockIn, dayIn } from "./calendar-time";
import { calendarDates } from "./calendar-words";
import type { WorkspaceDictionary, WorkspaceLanguage } from "./dictionary";
import { compact } from "./insights-format";
import type { KvkStep, LastKnownPlace, ReadingTime } from "./kvk-map-through";

/** Reading, last known place (or why there is none), kills gained, might change. */
export type TimelineRow = [string, string, string, string];

/** "Sat, Nov 21" and "14:00" of `at` in ST. */
export function whenIn(zone: string, language: WorkspaceLanguage, at: Date) {
  const on = dayIn(zone, at.getTime());
  return { date: calendarDates(language).short(on), time: clockIn(at.getTime(), zone, on).time };
}

/** A reading's short name in ST: "Start 14:00", "14:15", "End 16:02" by the tracker's own time, or "Due
 * 14:15" when it has none (no usable row, or no time sent). */
export function readingLabel(r: ReadingTime, t: WorkspaceDictionary, zone: string): string {
  const at = r.readAt ?? r.dueAt;
  const time = clockIn(at.getTime(), zone, dayIn(zone, at.getTime())).time;
  return fill(t[`insights.map.${r.readAt ? "pick" : "due"}.${r.kind}`], { time });
}

export const placeWords = (place: LastKnownPlace, t: WorkspaceDictionary): string =>
  typeof place === "string"
    ? t[`insights.map.why.${place}`]
    : fill(t["insights.map.place"], { ...place });

/** A signed change: "+1.2K", "−300", "0"; a dash when it is not known. */
const signed = (n: number | null, language: string) =>
  n === null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${compact(Math.abs(n), language)}`;

/** One member's timeline, a row per reading. */
export function timelineRows(
  steps: KvkStep[],
  { t, language, zone }: { t: WorkspaceDictionary; language: WorkspaceLanguage; zone: string },
): TimelineRow[] {
  return steps.map((s) => [
    readingLabel(s, t, zone),
    placeWords(s.place, t),
    signed(s.gain, language),
    signed(s.might, language),
  ]);
}
