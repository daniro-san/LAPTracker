// How the event pages show D173's kills gained (issue 929) while `D173_FIGURES_ON` is on: each alliance's kills
// change is its members' known gain from lib/kills.ts, never its stored total's change. Pure: the pages pass one
// `KillsResult` (app/_ui/event-gains.ts), so the ledger, its link cards, the live strip and standings and the
// alliance page, Biggest changes, and the End's picture and Discord message show the same figure for the same
// readings (D173 point 7). A null result (no comparable range yet, or an event with several windows: D173
// point 6) leaves every kills change unknown, never 0 (D15).
import { topOf, type KillsAlliance, type KillsResult, type Place } from "./kills";
import type { Standing } from "./live";

/** The alliance's known gain; null when the result has none for it, or there is no result. */
export const gainOf = (result: KillsResult | null, unionId: number): number | null =>
  result?.alliances.find((a) => a.unionId === unionId)?.gain ?? null;

/** Metrics whose kills change (the one labelled `killsLabel`) is `gain`; the rest as they are. */
export function withKillsGain<M extends { label: string; delta: number | null }>(
  metrics: readonly M[],
  killsLabel: string,
  gain: number | null,
): M[] {
  return metrics.map((m) => (m.label === killsLabel ? { ...m, delta: gain } : m));
}

/** The standings with each kills change the alliance's gain, most known kills first, then by id. An alliance
 * with no usable reading keeps no change at all. */
export function standingsWithGains(
  rank: readonly Standing[],
  result: KillsResult | null,
): Standing[] {
  return rank
    .map((s) =>
      s.change ? { ...s, change: { ...s.change, kills: gainOf(result, s.unionId) } } : s,
    )
    .sort(
      (a, b) =>
        (b.change?.kills ?? Number.NEGATIVE_INFINITY) -
          (a.change?.kills ?? Number.NEGATIVE_INFINITY) || a.unionId - b.unionId,
    );
}

/** An event's progress on D173's figures: the standings' kills, and the server's total only when the
 * alliances' times allow adding them (`ServerGain`). The pulse keeps its own rule until it moves too, so the
 * busiest time shows no share of a total it does not count the same way. */
export function progressWithGains<
  P extends {
    standings: Standing[];
    killsTotal: number | null;
    busiest: { share: number | null } | null;
  },
>(progress: P, result: KillsResult | null): P {
  return {
    ...progress,
    standings: standingsWithGains(progress.standings, result),
    killsTotal: result?.server.gain ?? null,
    busiest: progress.busiest && { ...progress.busiest, share: null },
  };
}

/** One row of a kills top list on D173's figures: the alliance's known gain and its place among every known gain
 * (a range when unknown gains could change it). No percent: the gain counts members, not the stored total. */
export interface KillsTop<R> {
  row: R;
  place: Place;
  rank: number;
  delta: number;
  base: null;
}

/** The earliest and latest tracker time of a reading, as `13:58–14:01`, or one time when they are the same
 * minute (D173 point 5: kills show tracker times, never when a run started or finished). */
export function trackerTimes(at: Place | null, time: (d: Date) => string): string | null {
  if (!at) return null;
  const [from, to] = at.map((ms) => time(new Date(ms)));
  return from === to ? (from ?? null) : `${from}–${to}`;
}

/** A place as the lists show it: one number, or the range every unknown gain allows (`2–3`). */
export const placeText = ([best, worst]: Place) =>
  best === worst ? `${best}` : `${best}–${worst}`;

/**
 * The alliances with the most known kills gained, for Biggest changes and the End's picture and Discord message
 * (`topOf`, D173 point 3): places only in a comparable range, so never a leader from data of different times,
 * and none when ties make the list too long or there is no result. `rowOf` gives the caller's row of an
 * alliance, from its own rows or else from the result's label, so no place is ever left out of the list.
 */
export function topAllianceGains<R>(
  result: KillsResult | null,
  n: number,
  rowOf: (alliance: KillsAlliance) => R,
): KillsTop<R>[] {
  return topOf(result?.alliances ?? [], n).flatMap((a) =>
    a.place && a.gain !== null
      ? [{ row: rowOf(a), place: a.place, rank: a.place[0], delta: a.gain, base: null }]
      : [],
  );
}
