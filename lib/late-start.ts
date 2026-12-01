// A Start read after the event began (issue 960): when an alliance's Start reading has a tracker time
// (`source_updated_at`, lib/tracker-time.ts) after the event's own time (`events.event_at_utc`: the KvK's
// 12:00 ST, Origin of the Curse's 00:10 ST), the kills made between the two are in the baseline, so no gain
// counts them. Every figure that starts at that Start says so in this one line: public pages pass their
// `Clock` and `copy.killsContext.lateStart`, the desk `deskTimeWords` and `lateStart.line`. It gives the gap
// in whole minutes and never guesses or fills it: an unknown time, a Start read on time (less than a minute
// after) or an event with no time of its own (a manual round's is when it was created) shows nothing.
import { trackerTime, type TimeWords } from "./tracker-time";
import { fill } from "./words";

/** The event's own time, when it has one: a manual round's stored time is only when it was created. */
export const eventStartOf = (e: { eventAtUtc: Date; manual: boolean }): Date | null =>
  e.manual ? null : e.eventAtUtc;

/** Whole minutes from the event's start to the Start's tracker time; null when under one or either is unknown. */
export function lateStartMinutes(
  startAt: Date | number | null | undefined,
  eventAt: Date | null | undefined,
): number | null {
  if (startAt == null || !eventAt) return null;
  const minutes = Math.floor((new Date(startAt).getTime() - eventAt.getTime()) / 60_000);
  return minutes >= 1 ? minutes : null;
}

/** "The event began at 00:10; its Start data is from 00:31 server time, 21 min later. Kills from before then
 * are not counted." `label` has `{start}`, `{time}` and `{minutes}`; null when the Start is not late. */
export function lateStartText(
  startAt: Date | number | null | undefined,
  eventAt: Date | null | undefined,
  w: TimeWords,
  label: string,
): string | null {
  const minutes = lateStartMinutes(startAt, eventAt);
  if (minutes === null || startAt == null || !eventAt) return null;
  const time = trackerTime(startAt, w, eventAt);
  return time && fill(label, { start: w.hhmm(eventAt), time, minutes });
}
