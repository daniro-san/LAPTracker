// Words the KvK map's card and its timeline route share: a time in ST, a reading's short name, a last known
// place or why there is none, one member's timeline rows, and their last known places with the source, the
// server and the data's own time of each (issue 972); each place with its time, for the desk map's older
// place (issue 1044), and the words for a place's distance from the mud.
import type { MudWords } from "../kvk-mud";
import { fill } from "../words";
import { clockIn, dayIn } from "./calendar-time";
import { calendarDates } from "./calendar-words";
import type { WorkspaceDictionary, WorkspaceLanguage } from "./dictionary";
import { compact } from "./insights-format";
import type { KvkStep, LastKnownPlace, ReadingTime } from "./kvk-map-through";
import type { ServerPlaceRow } from "./kvk-mud";

/** Reading, kills gained, might change. */
export type TimelineRow = [string, string, string];

/** A place and the tracker's time of it ("14:07"), as a tap draws it on the desk map (issue 1044). */
export interface PlaceAt {
  x: number;
  y: number;
  time: string;
}

/** One point of a member's trail as the desk map draws it: its place in the list (a reading's, or a stop's
 * in the Now view), where, and its tracker time in words (issues 1044, 1088). */
export type TrailAt = PlaceAt & { i: number };

/** A last known place (or "Not seen"), its source with the data's time, its server, and the place with its
 * time when it has both. */
export type PlaceItem = [string, string, string, PlaceAt | null];

/** "In the mud" and "N tiles from the mud" in the desk's language. */
export const mudWordsOf = (t: WorkspaceDictionary, language: WorkspaceLanguage): MudWords => ({
  in: t["insights.map.mud.in"],
  away: { one: t["insights.map.mud.away.one"], other: t["insights.map.mud.away.other"] },
  locale: language,
});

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

/** A place, or "Not seen"; with its reason unless the member was simply not in the reading, so a failed
 * reading or one that stored no place never looks like the member was absent (D75). */
const notSeenWords = (place: LastKnownPlace, t: WorkspaceDictionary): string =>
  typeof place !== "string"
    ? placeWords(place, t)
    : place === "notRead"
      ? t["insights.map.places.notSeen"]
      : `${t["insights.map.places.notSeen"]} · ${placeWords(place, t)}`;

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
    signed(s.gain, language),
    signed(s.might, language),
  ]);
}

/**
 * One member's last known places through the KvK, oldest first: each alliance reading's (its time is the
 * tracker's last update for the alliance, and it names no server), and each tracker history row's, with
 * the time the tracker saw it and its server. Never our own read's time (D163 amendments 2026-11-28f–g).
 */
export function placeItems(
  steps: KvkStep[],
  history: ServerPlaceRow[],
  { t, language, zone }: { t: WorkspaceDictionary; language: WorkspaceLanguage; zone: string },
): PlaceItem[] {
  const unknown = t["insights.map.mud.unknown"];
  const time = (at: Date) => whenIn(zone, language, at).time;
  // An alliance reading's place has the tracker's time only when it sent one (28g).
  const placeAt = ({ place, readAt }: KvkStep): PlaceAt | null =>
    typeof place === "string" || !readAt ? null : { ...place, time: time(readAt) };
  const read = steps.map((s) => ({
    at: (s.readAt ?? s.dueAt).getTime(),
    item: [
      notSeenWords(s.place, t),
      fill(t["insights.map.places.alliance"], { reading: readingLabel(s, t, zone) }),
      unknown,
      placeAt(s),
    ] satisfies PlaceItem,
  }));
  const seen = history.map((r) => ({
    at: r.at.getTime(),
    item: [
      placeWords(r, t),
      fill(t["insights.map.places.history"], { time: time(r.at) }),
      r.sid === null ? unknown : fill(t["insights.map.mud.server"], { sid: r.sid }),
      { x: r.x, y: r.y, time: time(r.at) },
    ] satisfies PlaceItem,
  }));
  return [...read, ...seen].sort((a, b) => a.at - b.at).map((p) => p.item);
}
