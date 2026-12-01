// A Start read after the event began (issue 960): when an alliance's Start reading has a tracker time
// (`source_updated_at`, lib/tracker-time.ts) after the event's own time (`events.event_at_utc`: the KvK's
// 12:00 ST, Origin of the Curse's 00:10 ST), the kills made between the two are in the baseline, so no gain
// counts them. Every figure that starts at that Start says so in this one line: public pages pass their
// `Clock` and `copy.killsContext.lateStart`, the desk `deskTimeWords` and `lateStart.line`. It gives the gap
// in whole minutes and never guesses or fills it: an unknown time, a Start read on time (less than a minute
// after) or an event with no time of its own (a manual round's is when it was created) shows nothing.
// Issue 1123: a later window's Start (Origin of the Curse's window 2, whose fight begins at 12:30 ST) is checked
// the same way against that window's fight time, which only lib/schedule.ts knows (`windowFightAt`).
import { windowFightAt } from "./schedule";
import { trackerTime, type TimeWords } from "./tracker-time";
import { fill } from "./words";

type EventTimes = { eventAtUtc: Date; manual: boolean };

/** The event's own time, when it has one: a manual round's stored time is only when it was created. */
export const eventStartOf = (e: EventTimes): Date | null => (e.manual ? null : e.eventAtUtc);

/** When window `n`'s fight began: window 1, the event's own time; a later one from the schedule (server zone
 * `zone`); null when unknown. */
export const windowStartOf = (e: EventTimes, n: number, zone: string): Date | null => {
  const at = eventStartOf(e);
  return at && windowFightAt(at, n, { SERVER_TZ: zone });
};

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
 * are not counted." `label` has `{start}`, `{time}` and `{minutes}`, and may have `{n}`, the window; null when
 * the Start is not late. */
export function lateStartText(
  startAt: Date | number | null | undefined,
  eventAt: Date | null | undefined,
  w: TimeWords,
  label: string,
  n = 1,
): string | null {
  const minutes = lateStartMinutes(startAt, eventAt);
  if (minutes === null || startAt == null || !eventAt) return null;
  const time = trackerTime(startAt, w, eventAt);
  return time && fill(label, { start: w.hhmm(eventAt), time, minutes, n });
}

/** Each window's Start tracker time for one alliance (`n` from 1). */
export type WindowStarts = readonly { n: number; at: Date | number | null | undefined }[];

/** The late-Start lines, one per window whose Start was late, in window order: window 1 in `labels.event`, a
 * later window in `labels.window` (with `{n}`). Empty when no Start is known to be late. */
export function lateStartLines(
  starts: WindowStarts,
  e: EventTimes | null | undefined,
  zone: string,
  w: TimeWords,
  labels: { event: string; window: string },
): string[] {
  return [...starts]
    .sort((a, b) => a.n - b.n)
    .map(({ n, at }) =>
      lateStartText(
        at,
        e && windowStartOf(e, n, zone),
        w,
        n === 1 ? labels.event : labels.window,
        n,
      ),
    )
    .filter((line) => line !== null);
}

/** The latest of the alliances' tracker times at one Start: the time a line about all of them uses (the
 * Discord message, the event picture); null when none has one. */
export function latestAt(rows: readonly { sourceUpdatedAt: Date | null }[] | null | undefined) {
  const times = (rows ?? []).flatMap((r) =>
    r.sourceUpdatedAt ? [r.sourceUpdatedAt.getTime()] : [],
  );
  return times.length > 0 ? Math.max(...times) : null;
}
