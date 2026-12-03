// Scheduled-event times and weekly slots from the env (plan §3.1). Pure: `now` is passed in, times are server
// time (SERVER_TZ), every instant returned is UTC; works for any IANA zone, not only fixed offsets.
// Which phase is due is not decided here: the tick reads before_at/after_at from the events rows.
import type { Env } from "./env";

export type ScheduleConfig = Pick<
  Env,
  | "SERVER_TZ"
  | "EVENT_WEEKDAY"
  | "EVENT_TIME"
  | "SNAPSHOT_BEFORE"
  | "SNAPSHOT_AFTER"
  | "SNAPSHOT_WINDOW_MIN"
  | "QUOTA_CHECK_AT"
  | "REHEARSAL_AT"
  | "DAILY_ROSTER_AT"
>;

export interface ScheduledEvent {
  name: string;
  eventAtUtc: Date;
  /** Window 1's Before. */
  beforeAt: Date;
  /** The last window's After. */
  afterAt: Date;
  /** The event's windows in time order (D160): from the env, one window from beforeAt to afterAt; Origin of
   * the Curse, two. */
  windows: { beforeAt: Date; afterAt: Date }[];
}

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const DAY_MS = 86_400_000;

// The name `eventOn` gives a scheduled event ("Saturday Event 2026-10-31", "Origin of the Curse 2026-12-05"; the
// seed prefixes "Seed ").
const GENERATED_NAME = new RegExp(
  `\\b((${WEEKDAY_NAMES.join("|")}) Event|Origin of (?:the Curse|Chaos)) \\d{4}-\\d{2}-\\d{2}$`,
);

/** True while a scheduled event keeps its generated name, i.e. the owner has not renamed it (D39). */
export const isGeneratedName = (name: string) => GENERATED_NAME.test(name);

interface WallClock {
  y: number;
  m: number;
  d: number;
  weekday: number;
  hh: number;
  mm: number;
}

function wallClock(instant: Date, tz: string): WallClock {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    weekday: "short",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  const num = (type: Intl.DateTimeFormatPartTypes) => Number(part(type));
  return {
    y: num("year"),
    m: num("month"),
    d: num("day"),
    weekday: WEEKDAYS.indexOf(part("weekday")?.toLowerCase() as (typeof WEEKDAYS)[number]),
    hh: num("hour"),
    mm: num("minute"),
  };
}

/** The UTC instant at which the wall clock in `tz` reads the given date and time. */
function zonedToUtc(day: Day, hhmm: string, tz: string): Date {
  const [hh = 0, mm = 0] = hhmm.split(":").map(Number);
  const guess = Date.UTC(day.y, day.m - 1, day.d, hh, mm);
  const offset = (t: number) => {
    const w = wallClock(new Date(t), tz);
    return Date.UTC(w.y, w.m - 1, w.d, w.hh, w.mm) - t;
  };
  // Second pass settles instants next to a DST change.
  const first = guess - offset(guess);
  return new Date(guess - offset(first));
}

/** Calendar arithmetic on a server-time date, independent of the host's zone. */
type Day = { y: number; m: number; d: number };

function addDays(day: Day, n: number): Day {
  const t = new Date(Date.UTC(day.y, day.m - 1, day.d) + n * DAY_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

const isoDate = (day: Day) =>
  `${day.y}-${String(day.m).padStart(2, "0")}-${String(day.d).padStart(2, "0")}`;

// The game's 4-week cycle (owner, spike 08zzh answer 8): week 1 starts Saturday 2026-11-14; weeks 1–3 run the
// env's weekly event (KvK), week 4 runs Origin of the Curse. Earlier weeks keep the env event: their rows exist.
const CYCLE_START = Date.UTC(2026, 10, 14);
const CYCLE_WEEKS = 4;
// Origin of the Curse, server time: game windows 00:10–00:40 and 12:30–13:00 (`fights`: when each window's
// fight begins; window 1's is the event's own time), read 00:00–00:45 and 12:15–13:15.
const ORIGIN_OF_CHAOS = {
  name: "Origin of the Curse",
  fights: ["00:10", "12:30"],
  windows: [
    ["00:00", "00:45"],
    ["12:15", "13:15"],
  ],
} as const;

/** True when `day` falls in week 4 of the cycle (2026-12-05, then every 4 weeks). */
function isOriginOfChaosWeek(day: Day): boolean {
  const week = Math.floor((Date.UTC(day.y, day.m - 1, day.d) - CYCLE_START) / (7 * DAY_MS));
  return week >= 0 && week % CYCLE_WEEKS === CYCLE_WEEKS - 1;
}

function originOfChaosOn(day: Day, cfg: ScheduleConfig): ScheduledEvent {
  const at = (hhmm: string) => zonedToUtc(day, hhmm, cfg.SERVER_TZ);
  const windows = ORIGIN_OF_CHAOS.windows.map(([b, a]) => ({ beforeAt: at(b), afterAt: at(a) }));
  const [first, last] = ORIGIN_OF_CHAOS.windows;
  return {
    name: `${ORIGIN_OF_CHAOS.name} ${isoDate(day)}`,
    eventAtUtc: at(ORIGIN_OF_CHAOS.fights[0]),
    beforeAt: at(first[0]),
    afterAt: at(last[1]),
    windows,
  };
}

/**
 * When window `n` of the event whose own time is `eventAt` began its fight (issue 1123): window 1, `eventAt`
 * itself; a later window, from the schedule, only when `eventAt` is the time the schedule gives an Origin of the
 * Curse on that day. Null otherwise (a one-window event, or a time the schedule does not give): never a guess.
 */
export function windowFightAt(
  eventAt: Date,
  n: number,
  cfg: Pick<ScheduleConfig, "SERVER_TZ">,
): Date | null {
  if (n === 1) return eventAt;
  const day = wallClock(eventAt, cfg.SERVER_TZ);
  if (!isOriginOfChaosWeek(day)) return null;
  const [own, ...later] = ORIGIN_OF_CHAOS.fights.map((hhmm) =>
    zonedToUtc(day, hhmm, cfg.SERVER_TZ),
  );
  if (own?.getTime() !== eventAt.getTime()) return null;
  return later[n - 2] ?? null;
}

function eventOn(day: Day, cfg: ScheduleConfig): ScheduledEvent {
  if (isOriginOfChaosWeek(day)) return originOfChaosOn(day, cfg);
  const beforeAt = zonedToUtc(day, cfg.SNAPSHOT_BEFORE, cfg.SERVER_TZ);
  const afterAt = zonedToUtc(day, cfg.SNAPSHOT_AFTER, cfg.SERVER_TZ);
  return {
    name: `${WEEKDAY_NAMES[cfg.EVENT_WEEKDAY]} Event ${isoDate(day)}`,
    eventAtUtc: zonedToUtc(day, cfg.EVENT_TIME, cfg.SERVER_TZ),
    beforeAt,
    afterAt,
    windows: [{ beforeAt, afterAt }],
  };
}

/**
 * Whether the scheduled event of server day `day` ("2026-12-05") is a KvK: the env's weekly event, outside
 * the cycle's Origin of the Curse weeks. KvK and Origin of the Curse never share a Saturday (08zzh answer 1), so a
 * KvK-only output skips every other event (#806).
 */
export function isKvkDay(day: string): boolean {
  const [y = 0, m = 0, d = 0] = day.split("-").map(Number);
  return !isOriginOfChaosWeek({ y, m, d });
}

/** The event day of `now`'s week: its EVENT_WEEKDAY on or before `now`, server time. */
function thisWeekOf(now: Date, cfg: ScheduleConfig): Day {
  const local = wallClock(now, cfg.SERVER_TZ);
  return addDays(local, -((local.weekday - cfg.EVENT_WEEKDAY + 7) % 7));
}

/** The last, this and next week's events around `now`, in time order. */
export function eventsAround(now: Date, cfg: ScheduleConfig): ScheduledEvent[] {
  const thisWeek = thisWeekOf(now, cfg);
  return [-7, 0, 7].map((n) => eventOn(addDays(thisWeek, n), cfg));
}

/** The event whose EVENT_TIME is nearest to `now` (plan §3.1). */
export function currentEvent(now: Date, cfg: ScheduleConfig): ScheduledEvent {
  const distance = (e: ScheduledEvent) => Math.abs(e.eventAtUtc.getTime() - now.getTime());
  return eventsAround(now, cfg).reduce((best, e) => (distance(e) < distance(best) ? e : best));
}

/**
 * The event "Run something now" and `/api/snapshot` act on: the nearest scheduled event while its two
 * phases are not both complete; once the nearest one is complete, the next one (D55's closed-round idea
 * for scheduled events). `nearestDone` is whether `currentEvent(now)` has both snapshots complete.
 */
export function targetEvent(now: Date, cfg: ScheduleConfig, nearestDone: boolean): ScheduledEvent {
  const nearest = currentEvent(now, cfg);
  return nearestDone ? (eventsAround(nearest.eventAtUtc, cfg)[2] as ScheduledEvent) : nearest;
}

const windowMs = (cfg: ScheduleConfig) => cfg.SNAPSHOT_WINDOW_MIN * 60_000;

/**
 * The scheduled events that should have a row now: from a day before BEFORE until AFTER's window
 * closes (plan §3.1 "create it when within a day of it"). Usually none, at most one.
 */
export function eventsToCreate(now: Date, cfg: ScheduleConfig): ScheduledEvent[] {
  const t = now.getTime();
  return eventsAround(now, cfg).filter(
    (e) => t >= e.beforeAt.getTime() - DAY_MS && t < e.afterAt.getTime() + windowMs(cfg),
  );
}

/** The first event whose AFTER is still ahead of `now`, for the Friday message. */
export function nextEvent(now: Date, cfg: ScheduleConfig): ScheduledEvent {
  const events = eventsAround(now, cfg);
  return events.find((e) => e.afterAt > now) ?? (events.at(-1) as ScheduledEvent);
}

/** The first KvK whose AFTER is still ahead of `now`, for /admin's opponent form: an Origin of the Curse week is
 * passed over (#806). Two weeks ahead is enough: Origin of the Curse is one week in four. */
export function nextKvk(now: Date, cfg: ScheduleConfig): ScheduledEvent {
  const thisWeek = thisWeekOf(now, cfg);
  const day = [-7, 0, 7, 14]
    .map((n) => addDays(thisWeek, n))
    .find((d) => !isOriginOfChaosWeek(d) && eventOn(d, cfg).afterAt > now) as Day;
  return eventOn(day, cfg);
}

/** The KvK whose opponent Home shows (issue 1186): the next KvK, from 00:00 server time on the day before it
 * (Friday, when the opponent is read, #1030) until its End. Null the rest of the week, so also in an Origin of
 * the Curse week, whose next KvK is a week further on. */
export function homeOpponentKvk(now: Date, cfg: ScheduleConfig): ScheduledEvent | null {
  const kvk = nextKvk(now, cfg);
  const eve = addDays(wallClock(kvk.eventAtUtc, cfg.SERVER_TZ), -1);
  return now >= zonedToUtc(eve, "00:00", cfg.SERVER_TZ) ? kvk : null;
}

/** The most recent occurrence of "<day> HH:MM" (server time) at or before `now`. */
export function lastOccurrence(slot: string, now: Date, cfg: ScheduleConfig): Date {
  const [dayName = "", time = "00:00"] = slot.trim().split(/\s+/);
  const weekday = WEEKDAYS.indexOf(dayName as (typeof WEEKDAYS)[number]);
  const local = wallClock(now, cfg.SERVER_TZ);
  const day = addDays(local, -((local.weekday - weekday + 7) % 7));
  const at = zonedToUtc(day, time, cfg.SERVER_TZ);
  return at > now ? zonedToUtc(addDays(day, -7), time, cfg.SERVER_TZ) : at;
}

const inWindow = (now: Date, at: Date, cfg: ScheduleConfig) =>
  now >= at && now.getTime() < at.getTime() + windowMs(cfg);

/** The Friday check's occurrence whose window holds `now`, or null (plan §3.1). */
export function quotaCheckDue(now: Date, cfg: ScheduleConfig): Date | null {
  const at = lastOccurrence(cfg.QUOTA_CHECK_AT, now, cfg);
  return inWindow(now, at, cfg) ? at : null;
}

/** REHEARSAL_AT occurrences whose window holds `now` (plan §3.1); empty REHEARSAL_AT = none. */
export function rehearsalSlotsDue(now: Date, cfg: ScheduleConfig): Date[] {
  return cfg.REHEARSAL_AT.split(",")
    .filter((slot) => slot.trim() !== "")
    .map((slot) => lastOccurrence(slot, now, cfg))
    .filter((at) => inWindow(now, at, cfg))
    .sort((a, b) => a.getTime() - b.getTime());
}

/** Today's daily read (D60) while `now` is in its window: the server date it belongs to, else null. Only
 * today's DAILY_ROSTER_AT is looked at, so a window that runs past server midnight never gives the day
 * before a late read (D72). */
export function dailyReadDue(now: Date, cfg: ScheduleConfig): { day: string } | null {
  const today = wallClock(now, cfg.SERVER_TZ);
  const at = zonedToUtc(today, cfg.DAILY_ROSTER_AT, cfg.SERVER_TZ);
  return inWindow(now, at, cfg) ? { day: isoDate(today) } : null;
}

/**
 * True when a run of up to `runMs` that starts at `now` ends inside now's server day. The tick's daily
 * read and /admin's Retry start only then, so no roster read after the 00:00 reset is stored under the
 * day before (D72). INVARIANT daily-read.ends-before-midnight
 */
export function endsInServerDay(
  now: Date,
  runMs: number,
  cfg: Pick<ScheduleConfig, "SERVER_TZ">,
): boolean {
  const end = zonedToUtc(addDays(wallClock(now, cfg.SERVER_TZ), 1), "00:00", cfg.SERVER_TZ);
  return now.getTime() + runMs <= end.getTime();
}

/** The sample slot holding `at` (D69): `at` floored to the SAMPLE_EVERY_MIN grid, which starts on the hour
 * because the cadence divides 60 (15: :00, :15, :30, :45). The server is a whole-hour offset from UTC, so
 * the grid reads the same in server time. */
export function slotOf(at: Date, everyMin: number): Date {
  const ms = everyMin * 60_000;
  return new Date(Math.floor(at.getTime() / ms) * ms);
}

/**
 * The daily read whose DAILY_ROSTER_AT falls on `now`'s quota day (a UTC day): the day a squads read
 * pressed at `now` counts under, the same row as that quota day's nightly read (D117, amendment
 * 2026-11-19b). With the server at UTC−2 and 23:30, a press at 14:00 server time belongs to last
 * night's read.
 */
export function quotaDayRead(
  now: Date,
  cfg: Pick<ScheduleConfig, "SERVER_TZ" | "DAILY_ROSTER_AT">,
) {
  const utcDay = now.toISOString().slice(0, 10);
  const today = wallClock(now, cfg.SERVER_TZ);
  // Daily reads are a day apart and today's is within a day of `now`: one of these three is on its UTC day.
  const day = [-1, 0, 1]
    .map((n) => addDays(today, n))
    .find((d) =>
      zonedToUtc(d, cfg.DAILY_ROSTER_AT, cfg.SERVER_TZ).toISOString().startsWith(utcDay),
    );
  return isoDate(day ?? today);
}

/** True from a window's Before until its After's window closes, in any of the scheduled event's windows
 * (D160): between two windows nothing is paused. */
export function inEventWindow(now: Date, cfg: ScheduleConfig): boolean {
  return currentEvent(now, cfg).windows.some(
    (w) => now >= w.beforeAt && now.getTime() < w.afterAt.getTime() + windowMs(cfg),
  );
}

/** The server date `now` falls on, as a daily read's `day` ("2026-11-12"). */
export const serverDay = (now: Date, cfg: Pick<ScheduleConfig, "SERVER_TZ">) =>
  isoDate(wallClock(now, cfg.SERVER_TZ));

/** Minutes since midnight in server time (0..1439): the position of a slot on the server clock. */
export function serverMinuteOfDay(at: Date, cfg: Pick<ScheduleConfig, "SERVER_TZ">): number {
  const { hh, mm } = wallClock(at, cfg.SERVER_TZ);
  return hh * 60 + mm;
}

/** 0 = Sunday … 6 = Saturday, in server time. */
export function serverWeekday(at: Date, cfg: Pick<ScheduleConfig, "SERVER_TZ">): number {
  return wallClock(at, cfg.SERVER_TZ).weekday;
}

/** The instant a server date ("2026-11-15") and time ("13:46") stand for. */
export function serverInstant(
  day: string,
  hhmm: string,
  cfg: Pick<ScheduleConfig, "SERVER_TZ">,
): Date {
  const [y = 0, m = 0, d = 0] = day.split("-").map(Number);
  return zonedToUtc({ y, m, d }, hhmm, cfg.SERVER_TZ);
}
