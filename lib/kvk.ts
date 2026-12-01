// The KvK matchup's rules (D152, issue 306), pure: which alliances each side compares, their figures at the
// Start, and Start to End over the members in both readings. No IO, no clock.

import { z } from "zod";

import { MAX_OPPONENT_TAGS } from "./budget";
import { listGain, timesWhy } from "./kills";
import { D173_FIGURES_ON } from "./kills-switch";
import type { OpponentInfo, OpponentRead } from "./repo/kvk";

/** A tag as one path segment of the by-tag lookup: 1–12 characters after NFC, no space, no `/ ? # % \`, no
 * control character, not dots only (`..` would leave the segment). Case-sensitive (plan §2). The /admin
 * route checks typed tags with it, and the ranks board's suggestion keeps only tags that pass it (D155). */
export const opponentTag = z
  .string()
  .transform((s) => s.normalize("NFC"))
  .refine((s) => [...s].length >= 1 && [...s].length <= 12)
  .refine((s) => !/[\s/?#%\\\p{Cc}]/u.test(s) && !/^\.+$/.test(s));

/** A KvK opponent's Start row the End and the matchup may use: data, fresh, and read before the war. */
export const usableStart = (
  r: {
    phase: string;
    error: string | null;
    unionId: number | null;
    isFresh: boolean;
    readAt: Date;
  },
  warAt: Date,
) =>
  r.phase === "before" && r.error === null && r.unionId !== null && r.isFresh && r.readAt < warAt;

/** Members with at least this might at the Start are counted on each side (the issue's table). */
export const HEAVY_MIGHT = 60_000_000;
/** "Kills per 1B might". */
const BILLION = 1_000_000_000;

/** One alliance's figures at the Start, and from Start to End over its members in both readings. */
export interface SideAlliance {
  unionId: number;
  tag: string | null;
  name: string | null;
  might: number;
  kills: number;
  /** Members at the Start, and those with a non-null might of at least HEAVY_MIGHT. */
  members: number;
  heavy: number;
  /** The Start reading's tracker time (epoch ms, `source_updated_at`), never when we read it (issue 1034);
   * null when the tracker sent none. */
  at: number | null;
  /** D173: the tracker times (epoch ms) of the Start and End rows, for the opponent's time rules; null: none. */
  tracker?: { start: number | null; end: number | null };
  /** Null until a usable End: no End, or one that is stale or failed (no change shown, REVIEW item 1). */
  change: MemberChange | null;
}

/** Start to End over the members in both readings; a member's null figure is left out of that figure. */
export interface MemberChange {
  might: number;
  /** D173 (`D173_FIGURES_ON`): the known kills gained (`listGain`), null when nobody's is known or the gains
   * are paused. */
  kills: number | null;
  /** The members in both readings. */
  members: number;
}

export interface Side {
  /** The top n by Start might, biggest first. */
  alliances: SideAlliance[];
  might: number;
  kills: number;
  /** Σ kills / Σ might × 1B over the same alliances; null with no might. */
  killsPer1B: number | null;
  members: number;
  heavy: number;
  /** The earliest and latest tracker time of the side's Start readings; null when one has none (issue 1034). */
  at: readonly [number, number] | null;
  /** Start to End: the side's n alliances with a usable End, null before the End. D173: `kills` is null when
   * no gain is known, or the alliances' times don't allow adding them (point 3). */
  change: { counted: number; might: number; kills: number | null; members: number } | null;
}

export interface Matchup {
  n: number;
  us: Side;
  them: Side;
}

/** Start to End of one alliance over its members in both readings (the D69 amendment's rule): a member left or
 * joined is not counted; a null figure in either reading leaves that member out of it. Kills: D173's `listGain`
 * while its switch is on (a fall, a null or a repeated uid is unknown, never 0), none while `paused`; D83's
 * rule while it is off (a fall counts as none). */
export function memberChange(
  start: {
    uids: readonly number[];
    might: readonly (number | null)[];
    kills: readonly (number | null)[];
  },
  end: {
    uids: readonly number[];
    might: readonly (number | null)[];
    kills: readonly (number | null)[];
  },
  paused = false,
): MemberChange {
  const at = new Map(end.uids.map((uid, i) => [uid, i]));
  let might = 0;
  let kills = 0;
  let members = 0;
  start.uids.forEach((uid, i) => {
    const j = at.get(uid);
    if (j === undefined) return;
    members++;
    const [m0, m1, k0, k1] = [start.might[i], end.might[j], start.kills[i], end.kills[j]];
    if (m0 != null && m1 != null) might += m1 - m0;
    if (k0 != null && k1 != null) kills += Math.max(k1 - k0, 0);
  });
  if (!D173_FIGURES_ON) return { might, kills, members };
  const list = (s: typeof start) =>
    s.uids.map((uid, i) => ({ uid, name: "", kills: s.kills[i] ?? null }));
  return { might, kills: paused ? null : listGain(list(start), list(end)).gain, members };
}

/** D173 point 3 on one side's own tracker times: every alliance counted has both, at most 5 minutes apart in
 * each reading, sharing at least 80% of the time. */
function timesAllow(counted: readonly SideAlliance[]): boolean {
  const ats = counted.map((a) => a.tracker);
  const [from, to] = [ats.map((t) => t?.start ?? null), ats.map((t) => t?.end ?? null)];
  const known = (xs: (number | null)[]): xs is number[] => xs.every((x) => x !== null);
  return known(from) && known(to) && timesWhy(from, to).length === 0;
}

/** Members at the Start with a known might of at least HEAVY_MIGHT. */
export const heavyCount = (might: readonly (number | null)[]) =>
  might.filter((m) => m !== null && m >= HEAVY_MIGHT).length;

const sum = (xs: readonly number[]) => xs.reduce((t, x) => t + x, 0);
const byMight = (a: SideAlliance, b: SideAlliance) => b.might - a.might || a.unionId - b.unionId;

/** The earliest and latest Start tracker time of `top`; null when any is unknown. */
function startTimes(top: readonly SideAlliance[]): readonly [number, number] | null {
  const ats = top.map((a) => a.at);
  if (!ats.every((x): x is number => x !== null)) return null;
  return [Math.min(...ats), Math.max(...ats)];
}

/** `addable`: the side's kills gains may be added (D173 point 3); "times" checks the side's own tracker times. */
function sideOf(top: SideAlliance[], ended: boolean, addable: boolean | "times"): Side {
  const might = sum(top.map((a) => a.might));
  const kills = sum(top.map((a) => a.kills));
  const counted = top.flatMap((a) => (a.change ? [a.change] : []));
  const known = counted.flatMap((c) => (c.kills === null ? [] : [c.kills]));
  const adds = addable === "times" ? timesAllow(top.filter((a) => a.change)) : addable;
  return {
    alliances: top,
    might,
    kills,
    killsPer1B: might > 0 ? (kills / might) * BILLION : null,
    members: sum(top.map((a) => a.members)),
    heavy: sum(top.map((a) => a.heavy)),
    at: startTimes(top),
    change: ended
      ? {
          counted: counted.length,
          might: sum(counted.map((c) => c.might)),
          kills: adds && (known.length > 0 || counted.length === 0) ? sum(known) : null,
          members: sum(counted.map((c) => c.members)),
        }
      : null,
  };
}

/**
 * Both sides' top n by Start might, n the smaller count of usable Start readings, so the two sums cover as many
 * alliances each. The set is fixed at the Start: Start to End covers the same n, never re-ranked at the End.
 * `ours` and `theirs` hold only usable Start readings. Null when either side has none. D173: `ourAddable` says
 * whether the event's Start → End times allow adding our gains; the opponent's side checks its own times.
 */
export function matchupOf(
  ours: readonly SideAlliance[],
  theirs: readonly SideAlliance[],
  ended: boolean,
  ourAddable = true,
): Matchup | null {
  const n = Math.min(ours.length, theirs.length);
  if (n === 0) return null;
  const top = (xs: readonly SideAlliance[]) => [...xs].sort(byMight).slice(0, n);
  const theirAddable = D173_FIGURES_ON ? "times" : true;
  return {
    n,
    us: sideOf(top(ours), ended, ourAddable),
    them: sideOf(top(theirs), ended, theirAddable),
  };
}

/**
 * What a phase of the opponent still reads (D152). Start: saved tags with no Start row, while the opponent has
 * fewer than MAX_OPPONENT_TAGS Start rows; rows are never deleted, so no tag is called twice (INVARIANT
 * kvk.one-call-per-row) and edited tags cannot pass the cap. End: each usable Start row whose tag is still
 * saved and has no End row, by its union id.
 */
export function opponentDue(
  o: OpponentInfo,
  reads: readonly OpponentRead[],
  phase: "before" | "after",
) {
  const done = new Set(reads.filter((r) => r.phase === phase).map((r) => r.tag));
  if (phase === "before") {
    const left = MAX_OPPONENT_TAGS - done.size;
    return o.tags
      .filter((tag) => !done.has(tag))
      .slice(0, Math.max(0, left))
      .map((tag) => ({ tag, start: null }));
  }
  return reads
    .filter((r) => usableStart(r, o.eventAtUtc) && o.tags.includes(r.tag) && !done.has(r.tag))
    .map((start) => ({ tag: start.tag, start }));
}

/**
 * The opponent's calls still due at `now` (D152), for the reserves outside the run: each Start read still due
 * counts twice (it is read again at the End), each End read due once; no Start read at or after the war.
 */
export function opponentCallsDue(
  o: OpponentInfo,
  reads: readonly OpponentRead[],
  now: Date,
): number {
  const start = now < o.eventAtUtc ? opponentDue(o, reads, "before").length : 0;
  return 2 * start + opponentDue(o, reads, "after").length;
}
