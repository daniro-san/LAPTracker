// The one read of D173's kills gained for the event pages (issue 929): Start to `end`, the End once it has
// finished or else the newest sample (lib/queries/kills.ts), through the D143 cache. The ledger and its link
// cards, the live strip and standings, and the alliance page all take it from here (`lib/kills-shown.ts`).
// Undefined while `D173_FIGURES_ON` is off: the pages keep today's figures. While the gains are paused (D173
// point 8, `killsGainsPaused`), each loader gives what "no gain known" gives: every kills change unknown.
import { cache } from "react";

import { getAppContext } from "@/lib/app-context";
import { killsGainsPaused } from "@/lib/flags";
import type { PlayerStep } from "@/lib/kills";
import type { PulseGains } from "@/lib/kills-shown";
import { D173_FIGURES_ON } from "@/lib/kills-switch";
import type { PulseSlot } from "@/lib/live";
import { withOwnDb } from "@/lib/page";
import { cachedEventKills, killsTotals, playerEventSteps } from "@/lib/queries/kills";
import { slotKey } from "@/lib/queries/kills-range";
import { pulsePairs } from "@/lib/queries/live";

/** Null: no comparable range (no reading after the Start yet, several windows, or an End being read again,
 * which is temporary: the next view reads it again). */
export const loadEventGains = cache(async (eventId: number) => {
  if (!D173_FIGURES_ON) return undefined;
  if (await killsGainsPaused()) return null;
  return cachedEventKills(getAppContext().publicCache, withOwnDb, eventId, "start", "end");
});

/** D173's kills gained between two of Kills by time's readings, by their stored keys. Null when they aren't one
 * window's range (D173 point 6), or a key no longer names that reading (an End read again: the next view reads
 * it again), so a sample is never shown as the End. Undefined while `D173_FIGURES_ON` is off. */
export async function loadRangeGains(eventId: number, from: string, to: string) {
  if (!D173_FIGURES_ON) return undefined;
  if (await killsGainsPaused()) return null;
  const result = await cachedEventKills(getAppContext().publicCache, withOwnDb, eventId, from, to);
  return result?.from === from && result.to === to ? result : null;
}

/**
 * D173's figures of a pulse: each interval's totals (`killsTotals`), in `pulsePairs`' order, null for an interval
 * with no pair or that is no range; and the total of the pulse's range, from the Start to its last reading,
 * whose members alone each interval counts (issue 1124), in the same read. Through the D143 cache: a pulse's
 * keys are the Start and samples' slots, never `end`, so each always names the same reading. Undefined while
 * `D173_FIGURES_ON` is off.
 */
export async function loadPulseGains(
  eventId: number,
  pulse: readonly PulseSlot[],
  startAt: Date,
): Promise<PulseGains | undefined> {
  if (!D173_FIGURES_ON) return undefined;
  const pairs = pulsePairs(pulse, startAt);
  const asked = pairs.flatMap((p) => (p ? [p] : []));
  const last = pulse.at(-1);
  if (!last || asked.length === 0 || (await killsGainsPaused()))
    return { intervals: pairs.map(() => null), total: null };
  const range = { from: "start", to: slotKey(last.to) };
  const totals = await getAppContext().publicCache.read(
    "kills-pulse",
    [eventId, range.to, ...asked.map((p) => `${p.from}>${p.to}`)],
    () => withOwnDb((db) => killsTotals(db, eventId, [...asked, range], range)),
  );
  let next = 0;
  const whole = totals?.at(-1);
  return {
    intervals: pairs.map((p) => (p ? (totals?.[next++] ?? null) : null)),
    total: whole ? { from: whole.from, to: whole.to, gain: whole.server.gain } : null,
  };
}

/** D173's kills gains of one player through one event ("Through the event", `playerEventSteps`), through the
 * D143 cache; undefined while `D173_FIGURES_ON` is off. */
export async function loadPlayerSteps(
  uid: number,
  eventId: number,
): Promise<readonly PlayerStep[] | undefined> {
  if (!D173_FIGURES_ON) return undefined;
  if (await killsGainsPaused()) return [];
  const read = await getAppContext().publicCache.read("player-steps", [uid, eventId], () =>
    withOwnDb(async (db) => ({ steps: await playerEventSteps(db, eventId, uid) })),
  );
  return read.steps;
}
