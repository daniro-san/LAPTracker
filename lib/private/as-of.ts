// The desk's words for the shared "as of" line (issue 1034, lib/tracker-time.ts, app/_ui/AsOf.tsx): dates
// and times in the desk language on the server's clock, with "ST" after the last time.
import { dateWords } from "../date-words";
import { lateStartText } from "../late-start";
import type { AsOfLabels, TimeWords } from "../tracker-time";
import type { WorkspaceDictionary } from "./dictionary";

/** "Nov 28", "14:01" and "ST", in `language` on `zone`'s clock. */
export function deskTimeWords(language: string, zone: string): TimeWords {
  const w = dateWords(language, zone);
  return { day: w.dayMonth, hhmm: w.time, word: "ST" };
}

export const deskAsOf = (t: WorkspaceDictionary): AsOfLabels => ({
  at: t["asOf.at"],
  span: t["asOf.span"],
});

/** A Start read after the KvK began (issue 960, lib/late-start.ts) in the desk's words; null when on time or
 * unknown. */
export const deskLateStart = (
  startAt: number | null | undefined,
  eventAt: Date,
  t: WorkspaceDictionary,
  language: string,
  zone: string,
) => lateStartText(startAt, eventAt, deskTimeWords(language, zone), t["lateStart.line"]);
