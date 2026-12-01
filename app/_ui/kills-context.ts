// The context under an alliance's kills gain (issue 924): on a KvK, the part from the KvK's own time
// (`event_at`, 12:00 ST) to the same End, with that part's tracker times, so prep fighting from the Start at
// 10:00 reads apart from the KvK; and how many of the members counted gained kills. The ledger, the event's
// alliance page and Event vs event take it from here. Every figure is lib/kills.ts's (D173), read through
// lib/queries/kills.ts and the D143 cache. Nothing while the gains are paused (D173 point 8) or the switch is off.
// An unknown part is never 0: an alliance with no reading at the KvK's own time gets a line that says so.
// A Start read after the event began (issue 960) puts lib/late-start.ts's line first, also under an unknown gain.
import { cache } from "react";

import { getAppContext } from "@/lib/app-context";
import type { Dictionary } from "@/lib/copy";
import { killsGainsPaused } from "@/lib/flags";
import type { KillsResult } from "@/lib/kills";
import { D173_FIGURES_ON } from "@/lib/kills-switch";
import { lateStartText } from "@/lib/late-start";
import { withOwnDb } from "@/lib/page";
import { slotKey } from "@/lib/queries";
import { cachedEventKills, cachedKillsReadings } from "@/lib/queries/kills";
import { asOfText } from "@/lib/tracker-time";

import { publicAsOf } from "./AsOf";
import type { Clock } from "./format";
import { kvkOf } from "./kills-range-choice";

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
}

/** The late-Start line (lib/late-start.ts) in the page's words, for one alliance's Start tracker time. */
export const lateStartOf = (
  startAt: Date | null | undefined,
  eventAt: Date | null | undefined,
  clock: Clock,
  copy: Dictionary,
) => lateStartText(startAt, eventAt, clock, copy.killsContext.lateStart);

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
