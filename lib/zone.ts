// The one place that converts between an instant and the wall clock of an IANA zone (issue 1213): the
// schedule, the calendar and the time-zone picker all use it. Pure and browser-safe; imports nothing from
// the project. Built on Intl today; when every supported browser has Temporal, only this file changes
// (`Temporal.Instant#toZonedDateTimeISO` for `wallClock`, `Temporal.PlainDateTime#toZonedDateTime` for
// `zonedToUtc`, keeping the disambiguation pinned in zone.test.ts).

/** A calendar date, independent of the host's zone. */
export type Day = { y: number; m: number; d: number };

export interface WallClock extends Day {
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  hh: number;
  mm: number;
}

const formats = new Map<string, Intl.DateTimeFormat>();

/** What the clock of `zone` reads at `at`, to the minute. */
export function wallClock(at: Date | number, zone: string): WallClock {
  let format = formats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    });
    formats.set(zone, format);
  }
  const p = Object.fromEntries(
    format.formatToParts(at).map((part) => [part.type, Number(part.value)]),
  ) as Record<Intl.DateTimeFormatPartTypes, number>;
  const weekday = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  return { y: p.year, m: p.month, d: p.day, weekday, hh: p.hour, mm: p.minute };
}

/** Minutes east of UTC on the clock of `zone` at `at` (UTC−3 is −180). */
export function offsetMinutes(zone: string, at: Date | number): number {
  const w = wallClock(at, zone);
  const minute = Math.floor(new Date(at).getTime() / 60_000) * 60_000;
  return Math.round((Date.UTC(w.y, w.m - 1, w.d, w.hh, w.mm) - minute) / 60_000);
}

/** The instant at which the clock of `zone` reads `hhmm` ("13:46") on `day`. A wall time skipped or
 * repeated by a daylight-saving change resolves as zone.test.ts pins it. */
export function zonedToUtc(day: Day, hhmm: string, zone: string): Date {
  const [hh = 0, mm = 0] = hhmm.split(":").map(Number);
  const guess = Date.UTC(day.y, day.m - 1, day.d, hh, mm);
  const offset = (t: number) => offsetMinutes(zone, t) * 60_000;
  // Second pass settles instants next to a DST change.
  const first = guess - offset(guess);
  return new Date(guess - offset(first));
}

/** "2026-11-15" for a day. */
export const isoDate = (day: Day) =>
  `${day.y}-${String(day.m).padStart(2, "0")}-${String(day.d).padStart(2, "0")}`;
