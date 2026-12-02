// The context under an alliance's kills gain (issue 924): on a KvK, the part from the KvK's own time
// (`event_at`, 12:00 ST) to the same End, with that part's tracker times, so prep fighting from the Start at
// 10:00 reads apart from the KvK; and how many of the members counted gained kills. The ledger, the event's
// alliance page and Event vs event take it from here. Every figure is lib/kills.ts's (D173), read through
// lib/queries/kills.ts and the D143 cache. Nothing while the gains are paused (D173 point 8) or the switch is off.
// An unknown part is never 0: an alliance with no reading at the KvK's own time gets a line that says so.
// A Start read after the event began (issue 960) puts lib/late-start.ts's line first, also under an unknown gain;
// with several windows, also a later window's Start read after its fight began (issue 1123).
import { cache } from "react";

import { getAppContext } from "@/lib/app-context";
import type { Dictionary } from "@/lib/copy";
import { killsGainsPaused } from "@/lib/flags";
import type { KillsResult } from "@/lib/kills";
import { D173_FIGURES_ON } from "@/lib/kills-switch";
import { lateStartLines, type WindowStarts } from "@/lib/late-start";
import { withOwnDb } from "@/lib/page";
import { slotKey, type RangeRead } from "@/lib/queries";
import { cachedEventKills, cachedKillsReadings } from "@/lib/queries/kills";
import { laterWindowStarts, type LaterStart } from "@/lib/queries/window-starts";
import { asOfText } from "@/lib/tracker-time";

import { publicAsOf } from "./AsOf";
import type { Clock } from "./format";
import { kvkOf } from "./kills-range-choice";
import { drillHref } from "./member-views";
import { sharedEvents, sharedRead } from "./public-reads";

/** A KvK's kills gained from its own time to `end` (the End, or the newest sample while there is none). */
export interface KvkGains {
  open: Date;
  /** Null: no reading at the KvK's own time, or no range from it (the readings say which alliance lacks it). */
  result: KillsResult | null;
}

/** Undefined when there is nothing to show: not a KvK, the KvK has not opened yet, the gains are paused, or
 * the switch is off. Two cached reads, shared with the event's other kills figures. */
export const loadKvkGains = cache(async (eventId: number): Promise<KvkGains | undefined> => {
  if (!D173_FIGURES_ON || (await killsGainsPaused())) return undefined;
  const kvk = await kvkOf(eventId);
  if (!kvk) return undefined;
  const { publicCache } = getAppContext();
  const info = await cachedKillsReadings(publicCache, withOwnDb, eventId);
  const open = kvk.at.getTime();
  const opened = info?.readings.some((r) => r.kind === "after" || (r.slotAt ?? 0) >= open);
  if (!opened) return undefined;
  const result = await cachedEventKills(publicCache, withOwnDb, eventId, slotKey(kvk.at), "end");
  return { open: kvk.at, result };
});

export interface KillsContext {
  /** The KvK's part (null: not a KvK): its gain and its "Tracker data: … to …" line (`asOfText`, issue 1034),
   * or `gain: null` when the alliance has no reading at the KvK's own time. */
  kvk: { time: string; gain: number | null; tracker: string | null } | null;
  /** Members who gained kills, of the members counted (in the alliance at both readings). */
  turnout: { gainers: number; counted: number } | null;
  /** The Start was read after the event began (issue 960): `lateStartText`'s line; null otherwise. */
  late: string | null;
  /** The ledger row's link to the alliance's members by kills gained (issue 900), beside `turnout`. */
  perMember?: string;
}

/** Each alliance's Start tracker time in the event's later windows (issue 1123); none with one window. Shared
 * until the next write (D143): a Start's run invalidates `reads`. */
export const loadLaterStarts = cache((eventId: number): Promise<LaterStart[]> =>
  sharedRead("later-starts", [eventId], (db) => laterWindowStarts(db, eventId)),
);

/** The late-Start lines (lib/late-start.ts) in the page's words, for each window's Start tracker time. */
export const lateStartLine = (
  starts: WindowStarts,
  event: { eventAtUtc: Date; manual: boolean } | null | undefined,
  clock: Clock,
  copy: Dictionary,
) =>
  lateStartLines(starts, event, getAppContext().env.SERVER_TZ, clock, {
    event: copy.killsContext.lateStart,
    window: copy.killsContext.lateStartWindow,
  }).join(" ") || null;

/** The same for one alliance: its Start tracker time `startAt`, and its later windows' from `later`
 * (`loadLaterStarts`). */
export const lateStartOf = (
  startAt: Date | null | undefined,
  event: { eventAtUtc: Date; manual: boolean } | null | undefined,
  later: readonly LaterStart[],
  unionId: number,
  clock: Clock,
  copy: Dictionary,
) =>
  lateStartLine(
    [
      { n: 1, at: startAt },
      ...later.filter((s) => s.unionId === unionId).map((s) => ({ n: s.window, at: s.at })),
    ],
    event,
    clock,
    copy,
  );

/** A Kills by time range from a Start read after its window began (issue 1123): its note, from that Start's
 * latest tracker time (the alliance's, or the server's latest); none for a range from a sample. */
export async function lateStartNotes(
  eventId: number,
  from: RangeRead,
  clock: Clock,
  copy: Dictionary,
): Promise<{ text: string }[]> {
  if (from.kind !== "before") return [];
  const event = (await sharedEvents()).find((e) => e.id === eventId);
  const text = lateStartLine([{ n: from.window, at: from.tracker?.[1] }], event, clock, copy);
  return text ? [{ text }] : [];
}

/** The KvK's part for one alliance; null when there is none to show (an unknown gain for another reason). */
export function kvkPart(
  kvk: KvkGains | undefined,
  unionId: number,
  clock: Clock,
  copy: Dictionary,
): KillsContext["kvk"] {
  if (!kvk) return null;
  const time = clock.hhmm(kvk.open);
  const a = kvk.result?.alliances.find((x) => x.unionId === unionId);
  if (!a || a.fromAt === null) return { time, gain: null, tracker: null };
  if (a.gain === null || a.toAt === null) return null;
  const tracker = asOfText({ from: a.fromAt, to: a.toAt }, clock, publicAsOf(copy), kvk.open);
  return { time, gain: a.gain, tracker };
}

/** The lines under an alliance's kills gain `gains` (`loadEventGains`); while that gain is unknown, only the
 * late-Start line `late` (`lateStartOf`), else null. */
export function killsContextOf(
  gains: KillsResult | null | undefined,
  kvk: KvkGains | undefined,
  unionId: number,
  clock: Clock,
  copy: Dictionary,
  late: string | null = null,
): KillsContext | null {
  const a = gains?.alliances.find((x) => x.unionId === unionId);
  if (!a || a.gain === null) return late ? { kvk: null, turnout: null, late } : null;
  return {
    kvk: kvkPart(kvk, unionId, clock, copy),
    turnout: a.counted > 0 ? { gainers: a.gainers, counted: a.counted } : null,
    late,
  };
}

/** Once the event has an End, a kills gain with its turnout links to the alliance's members by kills gained
 * (issue 900): while it runs, the alliance page may have no change to sort by, as War turnout's rows know. */
export const withPerMember = (
  context: KillsContext | null,
  eventId: number,
  unionId: number,
  ended: boolean,
): KillsContext | null =>
  context?.turnout && ended
    ? {
        ...context,
        perMember: drillHref(`/events/${eventId}/alliances/${unionId}`, { sort: "killsDelta" }),
      }
    : context;
