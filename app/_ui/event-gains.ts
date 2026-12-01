// The one read of D173's kills gained for the event pages (issue 929): Start to `end`, the End once it has
// finished or else the newest sample (lib/queries/kills.ts), through the D143 cache. The ledger and its link
// cards, the live strip and standings, and the alliance page all take it from here (`lib/kills-shown.ts`).
// Undefined while `D173_FIGURES_ON` is off: the pages keep today's figures. While the gains are paused (D173
// point 8, `killsGainsPaused`), each loader gives what "no gain known" gives: every kills change unknown.
import { cache } from "react";

import { getAppContext } from "@/lib/app-context";
import { killsGainsPaused } from "@/lib/flags";
import type { PlayerStep } from "@/lib/kills";
import type { IntervalGains } from "@/lib/kills-shown";
import { D173_FIGURES_ON } from "@/lib/kills-switch";
import { withOwnDb } from "@/lib/page";
import { cachedEventKills, killsTotals, playerEventSteps } from "@/lib/queries/kills";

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

type Pair = { from: string; to: string } | null;

/**
 * D173's totals of each pulse interval (`killsTotals`), in the pulse's order (`pulsePairs`); null for an
 * interval with no pair, or that is no range. Through the D143 cache: a pulse's keys are the Start and samples'
 * slots, never `end`, so each always names the same reading. Undefined while `D173_FIGURES_ON` is off.
 */
export async function loadPulseGains(
  eventId: number,
  pairs: readonly Pair[],
): Promise<(IntervalGains | null)[] | undefined> {
  if (!D173_FIGURES_ON) return undefined;
  if (await killsGainsPaused()) return pairs.map(() => null);
  const asked = pairs.flatMap((p) => (p ? [p] : []));
  const totals =
    asked.length === 0
      ? []
      : await getAppContext().publicCache.read(
          "kills-pulse",
          [eventId, ...asked.map((p) => `${p.from}>${p.to}`)],
          () => withOwnDb((db) => killsTotals(db, eventId, asked)),
        );
  let next = 0;
  return pairs.map((p) => (p ? (totals?.[next++] ?? null) : null));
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
