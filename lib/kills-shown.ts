// How the event pages show D173's kills gained (issue 929) while `D173_FIGURES_ON` is on: each alliance's kills
// change is its members' known gain from lib/kills.ts, never its stored total's change. Pure: the pages pass one
// `KillsResult` (app/_ui/event-gains.ts), so the ledger, its link cards, the live strip and standings and the
// alliance page, Biggest changes, and the End's picture and Discord message show the same figure for the same
// readings (D173 point 7). A null result (no comparable range yet, or an event with several windows: D173
// point 6) leaves every kills change unknown, never 0 (D15).
import type { Dictionary } from "./copy";
import {
  topOf,
  type KillsAlliance,
  type KillsResult,
  type NotComparable,
  type OwnList,
  type Place,
} from "./kills";
import { busiestOf, type PulseSlot, type Standing } from "./live";

/** The alliance's known gain; null when the result has none for it, or there is no result. */
export const gainOf = (result: KillsResult | null, unionId: number): number | null =>
  result?.alliances.find((a) => a.unionId === unionId)?.gain ?? null;

/**
 * Metrics whose kills change (the one labelled `killsLabel`) is `gain`, with no percent (the gain counts
 * members, not the stored total) and no mark of the stored total's fall; `split` replaces its `*` (the split
 * of Total kills' change, or none). The rest as they are.
 */
export function withKillsGain<M extends { label: string; delta: number | null }, S>(
  metrics: readonly M[],
  killsLabel: string,
  gain: number | null,
  split?: S,
): M[] {
  return metrics.map((m) =>
    m.label === killsLabel
      ? { ...m, delta: gain, base: null, memberMark: false, detailNote: undefined, split }
      : m,
  );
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

/** One pulse interval's D173 figures (`killsTotals` of its two readings): the server's known gain, null when
 * the alliances' times don't allow adding them (`serverGain`), and each alliance's. */
export interface IntervalGains {
  server: { gain: number | null };
  alliances: readonly { unionId: number; gain: number | null }[];
}

/** The pulse's D173 figures (`loadPulseGains`): each interval's, in `pulsePairs`' order, counting only the
 * members the pulse's range counts (issue 1124), and that range's own total; null with none. */
export interface PulseGains {
  intervals: readonly (IntervalGains | null)[];
  total: { from: string; to: string; gain: number | null } | null;
}

/**
 * The pulse on D173's figures (D173 point 3 and PR C's "D must"): each interval's kills are the server's known
 * gain between its two readings, and its parts each alliance's known gain. An interval today's pulse has as
 * missing (a reading missed, or between two windows) stays missing, and so does one whose times don't allow
 * a total. `totals` is in the pulse's order (`pulsePairs`).
 */
export function pulseWithGains(
  pulse: readonly PulseSlot[],
  totals: readonly (IntervalGains | null | undefined)[],
): PulseSlot[] {
  return pulse.map((slot, i) => {
    const t = totals[i];
    if (slot.state === "missing" || !t || t.server.gain === null)
      return { ...slot, kills: null, alliances: 0, state: "missing", parts: [] };
    const parts = t.alliances.flatMap((a) =>
      a.gain === null ? [] : [{ unionId: a.unionId, kills: a.gain }],
    );
    const state = parts.some((p) => p.kills !== 0) ? "moved" : "still";
    return { ...slot, kills: t.server.gain, alliances: parts.length, state, parts };
  });
}

/**
 * The total a share of the pulse divides by (issue 1124): `total`, the range's D173 gain whose members alone
 * the bars count, once its bars add up to no more than it; else null, and no share. An unknown total, or one
 * of no range (paused, several windows), gives none either.
 */
export function shareTotal(pulse: readonly PulseSlot[], total: number | null): number | null {
  if (total === null) return null;
  const bars = pulse.reduce((sum, s) => sum + Math.max(0, s.kills ?? 0), 0);
  return bars <= total ? total : null;
}

/**
 * An event's progress on D173's figures: the standings' kills, the server's total only when the alliances'
 * times allow adding them (`ServerGain`), and the pulse's intervals (`pulseWithGains`). The busiest time's share
 * divides by that total only when the pulse's range is the result's own, with the same total (`shareTotal`), and
 * never in an event with several windows (D69).
 */
export function progressWithGains<
  P extends {
    standings: Standing[];
    killsTotal: number | null;
    pulse: PulseSlot[];
    noTotal?: number[] | undefined;
    several?: true | undefined;
    busiest: unknown;
  },
>(progress: P, result: KillsResult | null, gains: PulseGains | undefined): P {
  const pulse = pulseWithGains(progress.pulse, gains?.intervals ?? []);
  const killsTotal = result?.server.gain ?? null;
  const range = gains?.total;
  // An event with several windows has no share (D69), even while only its first has readings.
  const same = !progress.several && range && result?.from === range.from && result.to === range.to;
  return {
    ...progress,
    noTotal: undefined,
    standings: standingsWithGains(progress.standings, result),
    killsTotal,
    pulse,
    busiest: busiestOf(
      pulse,
      same && range.gain === killsTotal ? shareTotal(pulse, killsTotal) : null,
    ),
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

/** The line every use of an alliance's own list carries when its places are only among the members in it at
 * both readings (`OwnList.covers`, D173 point 3); null otherwise. */
export const bothListsNote = (covers: OwnList["covers"] | undefined, copy: Dictionary) =>
  covers === "both_lists" ? copy.ledger.killsBothLists : null;

/** The lines a kills list carries for the reasons its range has no places or total (D173 point 3, PR C's texts):
 * the alliances' data times too far apart, or not sharing enough of the range's time. */
export const whyNotes = (why: readonly NotComparable[] | undefined, copy: Dictionary): string[] => [
  ...(why?.includes("times_apart") ? [copy.ledger.killsTimesApart] : []),
  ...(why?.includes("overlap") ? [copy.ledger.killsOverlap] : []),
];

/** A Kills by time row's place as drawn: today's number, or on D173's figures (`places`) one number, a range,
 * or none. */
export const rangePlace = (m: { place: number; places?: Place | null }) =>
  m.places === undefined ? String(m.place) : m.places ? placeText(m.places) : "";
