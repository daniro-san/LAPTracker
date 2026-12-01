// The event page's data, loaded once per request for both the page and its <title> (React `cache`).
// What depends only on the database for one event is shared: its reads under `reads` (D143), its live
// section's rows in the event cache (issue 327).
import type { Metadata } from "next";
import { cache } from "react";

import { getAppContext } from "@/lib/app-context";
import { copy, type Dictionary } from "@/lib/copy";
import { discordCopy } from "@/lib/copy-discord";
import { discordClock } from "@/lib/discord-format";
import { DONE_MAX_AGE_S, LIVE_MAX_AGE_S } from "@/lib/event-cache";
import { isOn, killsGainsPaused } from "@/lib/flags";
import { progressWithGains } from "@/lib/kills-shown";
import { lateStartLines } from "@/lib/late-start";
import { withOwnDb, withPageDb } from "@/lib/page";
import { isDone } from "@/lib/queries";
import { getEventPage } from "@/lib/queries/event-page";
import {
  eventPulses,
  getFightClock,
  type EventPulse,
  type PulseOptions,
  type RowsOf,
} from "@/lib/queries/fight-clock";
import { slotKey } from "@/lib/queries/kills-range";
import {
  eventProgressOf,
  progressPlan,
  progressRows,
  pulsePairs,
  readingKey,
} from "@/lib/queries/live";
import { withGaps } from "@/lib/queries/window-gaps";

import { loadEventGains, loadPulseGains, loadRangeGains } from "./event-gains";
import { comparisonRows } from "./event-rows";
import { allianceCard } from "./link-card-facts";
import { requestClock, requestCopy } from "./locale";
import { sharedEvents, sharedRead } from "./public-reads";

// Like every shared-cache loader here, a shared read opens its own connection (withOwnDb): Next can run it
// in the background after the request's connection is closed, and a viewer of another request can be the
// one waiting for it.
// War turnout and kill share vs might share are read only while their flags are on (D91); the flags are
// read per request, while the event list is, and are part of the shared entry's key, as is D173's pause.
// The event's reads (detail, names, ranks, roster changes, movers, turnout, kill share) are one entry of the
// public cache (D143, issue 538), shared until the next write: every run that claimed a row invalidates it.
export const loadEventPage = cache(async (id: number | null) => {
  const sections = Promise.all([
    isOn("war-turnout"),
    isOn("kill-vs-might"),
    isOn("kvk-matchup"),
    killsGainsPaused(),
  ]).then(([turnout, carried, matchup, paused]) => ({ turnout, carried, matchup, paused }));
  return withPageDb((db) =>
    getEventPage(
      db,
      id,
      getAppContext().env.SNAPSHOT_WINDOW_MIN,
      (key, load) => sharedRead("event-page", key, load),
      sections,
      sharedEvents,
      loadEventGains,
    ),
  );
});

/** `Sat, Oct 31 · Event Ledger`: the event's day, so tabs and shared links tell events apart. */
export async function eventTitle({
  page,
}: Awaited<ReturnType<typeof loadEventPage>>): Promise<Metadata> {
  if (!page) return {};
  const [clock, copy] = await Promise.all([requestClock(), requestCopy()]);
  return { title: `${clock.weekday(page.detail.eventAtUtc)} · ${copy.site.name}` };
}

/** The event's ledger rows as its page orders them, for the link preview cards (issue 830), with `words`'
 * labels (the pictures' English by default); null for no such (public) event. */
export async function eventCardRows(id: number, words: Dictionary = copy) {
  const [{ page }, gains] = await Promise.all([loadEventPage(id), loadEventGains(id)]);
  if (!page) return null;
  const { detail, changes, names, ranks } = page;
  return {
    detail,
    rows: comparisonRows(detail.snapshots, changes, names, ranks, words, detail.between, gains),
  };
}

/**
 * One alliance in one event's link preview: its ledger row, the same figures as the page's summary band
 * (D160), and the page's rank: the End's by might, else the Start's. Its picture and og:description are this
 * one card (#1010). `several`: the event has several windows. Null: no such event, or the alliance is not in it.
 */
export async function eventAllianceCard(
  eventId: number,
  unionId: number,
  words: Dictionary,
  locale: string,
) {
  const read = await eventCardRows(eventId, words);
  const row = read?.rows.find((r) => r.unionId === unionId);
  if (!read || !row) return null;
  const zone = getAppContext().env.SERVER_TZ;
  const clock = discordClock(zone);
  const day = clock.day(read.detail.eventAtUtc);
  const rank = row.ranks.might.after ?? row.ranks.might.before;
  const { several } = read.detail;
  const image = discordCopy.image;
  const [late = null] = lateStartLines(
    [{ n: 1, at: row.before?.sourceUpdatedAt }],
    read.detail,
    zone,
    { day: clock.day, hhmm: clock.time },
    { event: image.lateStart, window: image.lateStartWindow },
  );
  return { card: allianceCard({ ...row, rank }, day, words, locale, several, late), several };
}

/**
 * The live section's data (issue 307). Its rows are shared between requests (a database connection is
 * opened only on a miss); the figures are computed from them per request, because they depend on `now`.
 * An event whose End has a row gets no more samples, so its entry is kept longer, under its own key.
 */
export async function loadProgress(
  detail: { id: number; snapshots: readonly { phase: string }[] },
  now: Date,
) {
  const done = detail.snapshots.some((s) => s.phase === "after");
  const [rows, plan] = await Promise.all([
    progressRowsOf(detail.id, done),
    sharedRead("event-plan", [detail.id], (db) => progressPlan(db, detail.id)),
  ]);
  const { SAMPLE_EVERY_MIN: everyMin, SNAPSHOT_WINDOW_MIN: windowMin } = getAppContext().env;
  const progress = eventProgressOf(rows, { now, everyMin, windowMin, ...plan });
  if (!progress) return progress;
  // After the End these figures are the last sample's (the ledger has the End), so their gains end there too.
  const last = progress.ended ? progress.latestAt : null;
  const gains = last
    ? await loadRangeGains(detail.id, "start", slotKey(last))
    : await loadEventGains(detail.id);
  if (gains === undefined) return progress;
  // D173: the live strip, the standings, the pulse and the alliance page's figures so far take the same gains.
  const totals = await loadPulseGains(detail.id, pulsePairs(progress.pulse, progress.startAt));
  return progressWithGains(progress, gains, totals ?? []);
}

/** The key of the event's newest finished reading, for the pages' poll; null for no such (public) event or no
 * reading. Through the shared cache, "no reading" too, and never read for an id not in the event list. */
export async function newestReading(eventId: number): Promise<string | null> {
  if (!(await sharedEvents()).some((e) => e.id === eventId)) return null;
  const read = await sharedRead("reading-key", [eventId], async (db) => ({
    key: await readingKey(db, eventId),
  }));
  return read.key;
}

/**
 * The progress of an event of the event list that has no End there, for the pages other than the event's
 * own; null with an End and before the Start. `soFar`: the progress has no End either. When it has one, the
 * two disagree: the page shows nothing as "so far" and asks again (LivePage).
 */
export async function liveOf(event: Parameters<typeof isDone>[0] & { id: number }) {
  if (isDone(event)) return null;
  const progress = await loadProgress(event, getAppContext().now());
  return progress && { progress, soFar: !progress.ended };
}

/** `liveOf` the event with this id, once per request; null for no such (public) event. */
export const loadLive = cache(async (eventId: number) => {
  const event = (await sharedEvents()).find((e) => e.id === eventId);
  return event ? liveOf(event) : null;
});

export type Live = NonNullable<Awaited<ReturnType<typeof loadLive>>>;

/** `loadLive`'s progress for the words and figures so far; null when there are none. */
export const loadSoFar = async (eventId: number) => {
  const live = await loadLive(eventId);
  return live?.soFar ? live.progress : null;
};

/** An event's progress rows through the shared cache, under the key its End picks (issue 327): the
 * event page and the views across events (D86) read the same entry. */
export const progressRowsOf: RowsOf = (eventId, done) =>
  getAppContext().eventCache.read(
    eventId,
    done ? "progress-done" : "progress",
    done ? DONE_MAX_AGE_S : LIVE_MAX_AGE_S,
    () => withOwnDb((db) => progressRows(db, eventId)),
  );

/** What the views across events need to read each event's slots (D86). */
export const pulseOptions = (): PulseOptions => {
  const { env } = getAppContext();
  return {
    everyMin: env.SAMPLE_EVERY_MIN,
    serverTz: env.SERVER_TZ,
    rowsOf: progressRowsOf,
    pulseGains: loadPulseGains,
  };
};

/** The server fight clock's data (D86), once per request. Its rows come through the shared event cache. */
export const loadFightClock = cache(async () => {
  const options = pulseOptions();
  const { env, now: clock } = getAppContext();
  const now = clock();
  const data = await withPageDb((db) => getFightClock(db, now, options));
  const events = data.events.map((e) => withGaps(e, now, env.SNAPSHOT_WINDOW_MIN));
  return { ...data, events, everyMin: options.everyMin };
});

/** Events A and B of the compare page on their samples (D86), once per request. */
export const loadComparePulses = cache(
  async (a: number, aDone: boolean, b: number, bDone: boolean) => {
    const options = pulseOptions();
    const [pa, pb] = await withPageDb((db) =>
      eventPulses(
        db,
        [
          { id: a, done: aDone },
          { id: b, done: bDone },
        ],
        options,
      ),
    );
    return { pulses: { a: pa as EventPulse, b: pb as EventPulse }, everyMin: options.everyMin };
  },
);
