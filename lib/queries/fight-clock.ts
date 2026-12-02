// The read model for the views that set events side by side on their 15-minute samples (issue 284, D86):
// the server fight clock and the compare page's server pulse. Alliance totals only, never rosters.
//
// One notion of "sampled" (`sampledEventIds`): a public event with at least one usable sample, i.e. a
// `phase = 'sample'` snapshot that finished and holds an alliance row that was read and is fresh. Every
// view reads it from here. It is its own query, not a count on `listEvents`: `listEvents` runs on every
// page (the header's event list), and only these views need the answer.
//
// An event that is not sampled is listed all the same, marked, with no slots, and costs no row read. A
// sampled event's rows come from `rowsOf`, the event cache's `progress-done` key once its End has a row
// (D79), so a finished event costs nothing after the first view; a live one is read at most once a minute.
import { and, eq, exists, inArray, isNull, ne } from "drizzle-orm";

import type { Db } from "../db";
import { eventClock, offReason, type EventClock, type OffReason } from "../fight-clock";
import { pulseWithGains, shareTotal, type PulseGains } from "../kills-shown";
import { comparedIn, type PulseSlot, type Slice } from "../live";
import { serverMinuteOfDay } from "../schedule";
import { allianceSnapshots, events, snapshots } from "../schema";
import { coverageOf, expectedAlliances, type Coverage } from "./coverage";
import { listEvents, type EventSummary } from "./events";
import { pulseOf, readingsOf, type ProgressRow } from "./live";
import { publicEvent } from "./visibility";

/** The ids among `ids` (all public events when omitted) that have a usable sample. */
export async function sampledEventIds(db: Db, ids?: readonly number[]): Promise<Set<number>> {
  if (ids?.length === 0) return new Set();
  const rows = await db
    .selectDistinct({ id: events.id })
    .from(events)
    .innerJoin(snapshots, eq(snapshots.eventId, events.id))
    .where(
      and(
        publicEvent,
        ids ? inArray(events.id, [...ids]) : undefined,
        eq(snapshots.phase, "sample"),
        ne(snapshots.status, "running"),
        exists(
          db
            .select({ one: allianceSnapshots.id })
            .from(allianceSnapshots)
            .where(
              and(
                eq(allianceSnapshots.snapshotId, snapshots.id),
                eq(allianceSnapshots.isFresh, true),
                isNull(allianceSnapshots.error),
              ),
            ),
        ),
      ),
    );
  return new Set(rows.map((r) => r.id));
}

/** An event's rows for the pulse, as the event cache keeps them: `done` says its End has a row. */
export type RowsOf = (eventId: number, done: boolean) => Promise<ProgressRow[]>;

export interface PulseOptions {
  /** `SAMPLE_EVERY_MIN`. */
  everyMin: number;
  /** `SERVER_TZ`: the clock the slots line up on. */
  serverTz: string;
  rowsOf: RowsOf;
  /** D173's figures of an event's pulse (`loadPulseGains`); undefined, or a function that gives undefined
   * (`D173_FIGURES_ON` off), keeps today's pulse. */
  pulseGains?: (
    eventId: number,
    pulse: readonly PulseSlot[],
    startAt: Date,
  ) => Promise<PulseGains | undefined>;
}

export interface EventPulse {
  id: number;
  sampled: boolean;
  /** Null when the event is not sampled; its slots may be empty when its Start or samples cannot be read. */
  clock: EventClock | null;
  /** The alliances its Start read and the event's others: a slot's split names the ones not in its parts
   * (D158 rule 7 (b)). */
  allianceIds: number[];
  /** The alliances its total and shares are from; null when the event is not sampled. */
  coverage: Coverage | null;
  /** The alliances left out of its slots and shares (`EventProgress.noTotal`); absent when there is none. */
  noTotal?: number[];
  /** The event is configured with several windows: no shares (D69), and the windows note. */
  several?: true;
}

type Today = Omit<ReturnType<typeof pulseOf>, "noTotal"> & { noTotal?: number[] | undefined };

/** The event's pulse on D173's figures (`pulseWithGains`), as the event page's: the shares of the pulse's
 * range's total (`shareTotal`, issue 1124), none with several windows (D69), and no alliance left out of the
 * slots. Today's while `pulseGains` gives nothing. */
async function onGains(
  today: Today,
  eventId: number,
  { start, several }: { start: Slice | undefined; several: boolean },
  pulseGains: PulseOptions["pulseGains"],
): Promise<Today> {
  const gains = start && (await pulseGains?.(eventId, today.pulse, start.at));
  if (!gains) return today;
  const pulse = pulseWithGains(today.pulse, gains.intervals);
  const total = several ? null : shareTotal(pulse, gains.total?.gain ?? null);
  return { ...today, noTotal: undefined, pulse, total: total ?? 0, shares: total !== null };
}

/**
 * The slots of each event on the server clock, in the order given: for a sampled event the per-slot kills,
 * shares, states and its busiest 30 minutes; for an unsampled one `sampled: false` and no slots. Events
 * are read one after the other: a cold cache holds as many database connections as one.
 */
export async function eventPulses(
  db: Db,
  refs: readonly { id: number; done: boolean }[],
  { everyMin, serverTz, rowsOf, pulseGains }: PulseOptions,
): Promise<EventPulse[]> {
  const sampled = await sampledEventIds(
    db,
    refs.map((r) => r.id),
  );
  const lists = await expectedAlliances(db, [...sampled]);
  const out: EventPulse[] = [];
  for (const { id, done } of refs) {
    if (!sampled.has(id)) {
      out.push({ id, sampled: false, clock: null, allianceIds: [], coverage: null });
      continue;
    }
    const read = readingsOf(await rowsOf(id, done));
    const { start } = read;
    // The event page's pulse and denominator (issue 902): the same share of the kills on both views.
    const today = start
      ? pulseOf(start, read, everyMin)
      : { pulse: [], total: 0, noTotal: undefined, shares: false, rank: [] };
    const { pulse, total, noTotal, shares, rank } = await onGains(today, id, read, pulseGains);
    const coverage = coverageOf(lists.get(id) ?? null, comparedIn(rank));
    out.push({
      id,
      sampled: true,
      clock: eventClock(
        pulse,
        everyMin,
        (at) => serverMinuteOfDay(at, { SERVER_TZ: serverTz }),
        total,
        shares,
      ),
      allianceIds: [...new Set([...(start?.alliances.keys() ?? []), ...coverage.missing])],
      coverage,
      ...(noTotal && { noTotal }),
      ...(read.several && { several: true }),
    });
  }
  return out;
}

export type FightClockEvent = EventSummary & {
  pulse: EventPulse;
  /** Why the event is off; null when it is sampled. */
  off: OffReason | null;
};

/** The newest scheduled events the fight clock shows: about three months of weekly events (D86). */
export const FIGHT_CLOCK_EVENTS = 12;

/** The End has a row: the event is over and its reads can be kept for a day (D79). */
export const isDone = (e: Pick<EventSummary, "snapshots">) =>
  e.snapshots.some((s) => s.phase === "after");

/**
 * The server fight clock's data: the newest `FIGHT_CLOCK_EVENTS` public scheduled events (a manual round
 * has no schedule), newest first, each sampled or off. `listed` is the whole event list, for the header's selector.
 */
export async function getFightClock(db: Db, now: Date, options: PulseOptions) {
  const listed = await listEvents(db);
  const allScheduled = listed.filter((e) => !e.manual);
  const scheduled = allScheduled.slice(0, FIGHT_CLOCK_EVENTS);
  const pulses = await eventPulses(
    db,
    scheduled.map((e) => ({ id: e.id, done: isDone(e) })),
    options,
  );
  // The first sampled event over every scheduled event, not only the ones shown: once the window slides, an
  // older unsampled event must not name a later date. The shown events' pulses already say whether they are
  // sampled, so only the older ones are read again (none while there are 12 events or fewer).
  const older = allScheduled.slice(FIGHT_CLOCK_EVENTS);
  const olderSampled = await sampledEventIds(
    db,
    older.map((e) => e.id),
  );
  const sampledAt = [
    ...scheduled.filter((_, i) => pulses[i]?.sampled),
    ...older.filter((e) => olderSampled.has(e.id)),
  ].map((e) => e.eventAtUtc.getTime());
  const firstSampledAt = sampledAt.length ? new Date(Math.min(...sampledAt)) : null;
  const rows = scheduled.map((e, i): FightClockEvent => {
    const pulse = pulses[i] as EventPulse;
    return {
      ...e,
      pulse,
      off: pulse.sampled
        ? null
        : offReason({ eventAtUtc: e.eventAtUtc, ended: isDone(e) }, firstSampledAt, now),
    };
  });
  return { listed, events: rows };
}
