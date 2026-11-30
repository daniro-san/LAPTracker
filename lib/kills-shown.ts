// How the event pages show D173's kills gained (issue 929) while `D173_FIGURES_ON` is on: each alliance's kills
// change is its members' known gain from lib/kills.ts, never its stored total's change. Pure: the pages pass one
// `KillsResult` (app/_ui/event-gains.ts), so the ledger, its link cards, the live strip and standings and the
// alliance page show the same figure for the same readings (D173 point 7). A null result (no comparable range
// yet, or an event with several windows: D173 point 6) leaves every kills change unknown, never 0 (D15).
import type { KillsResult } from "./kills";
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
