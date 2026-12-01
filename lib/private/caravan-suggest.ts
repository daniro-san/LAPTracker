// Caravan suggestions (issues 300, 354, 1059), pure: up to three members for each of an Alliance Caravan's
// seats and two standby members ready to step in for one. Each pick blends the week's known signals (owner,
// issue 1059): daily quest points (`active`, D127), tech donated (`daily_tech`), Alliance Help coins
// (`daily_honor`), might lost at the last KvK (only within 7 days after it) and days since the last caravan
// role. Each signal is a percentile within the alliance, so none dominates; the blend is the weighted
// average of the signals a member has, with the weights per pick in WEIGHTS. A standby whose usual hours
// hold the caravan's time (`usualOf`, issue 873) comes first. Not suggested: members away on that day (D80),
// anyone with a caravan role in the 7 days up to it, anyone already seated (and, for standby, already on
// standby). Standby is not a caravan role. People-first (D75): no score leaves this file; each suggestion
// carries its top one or two reasons, all good news; a missing signal is skipped, never counted as zero and
// never a reason. D71/D76: own alliance only, desk only, never logged. Issue 1130 (D179): a member who asked
// for the role gets the reason "Asked for this role"; the ranking and who qualifies never change with asks,
// so a member who never asks is never treated worse. The askers who qualify are listed apart, oldest ask first.
import type { CaravanAskRole } from "../schema";
import { daysBetween } from "./calendar-time";

export const SUGGESTIONS = 3;
/** How many standby members a caravan has, and how many are suggested. */
export const STANDBY = 2;
/** A role this many days or fewer before the caravan keeps a member out of its suggestions. */
export const RECENT_DAYS = 7;
/** Might lost at a KvK counts for a caravan this many days or fewer after it. */
export const REBUILD_DAYS = 7;
/** A signal is a reason when the member is at least this far up the alliance (percentile). */
const REASON_FROM = 0.75;
const REASONS = 2;

/** What is being picked: the Coachman, the VIP or Guardian seat, or a standby member. */
export type CaravanPick = "coach" | "second" | "standby";

/** The blend's signals. Kills gained (#929) join here and in WEIGHTS once their switch is on. */
export type Signal = "quests" | "tech" | "coins" | "lost" | "wait";

/** Each pick's weight per signal: the one place they live. The Coachman gets the most resources, so might
 * lost at the last KvK weighs more there (owner, issue 1059). */
export const WEIGHTS: Record<CaravanPick, Record<Signal, number>> = {
  coach: { quests: 2, tech: 1, coins: 1, lost: 3, wait: 2 },
  second: { quests: 2, tech: 1, coins: 1, lost: 1, wait: 2 },
  standby: { quests: 2, tech: 1, coins: 1, lost: 1, wait: 2 },
};

export interface Candidate {
  uid: number;
  name: string;
  /** Daily quest points of the game week (D127); null when no read of the week lists the member. */
  active: number | null;
  /** Tech donated over the game week; null when not known. */
  tech: number | null;
  /** Alliance Help coins over the game week; null when not known. */
  coins: number | null;
  /** Might lost from Start to End of the last KvK (a gain is below zero); null when not known. */
  lost: number | null;
  /** Whether the caravan's server hour is in the member's usual hours; null with too few readings. */
  usual: boolean | null;
  /** On a break, or an away note that runs on the caravan's day. */
  away: boolean;
}

/** A seat held on an Alliance Caravan: who, on which server day, and which caravan week (`entry:week`). */
export interface Role {
  uid: number;
  day: string;
  key: string;
}

/** Why a member is suggested, in good news only; `wait` names the days since their last role (null: none). */
export type Reason =
  | { kind: "usual" | "quests" | "tech" | "coins" | "lost" | "asked" | "askedAny" }
  | { kind: "wait"; days: number | null };

export interface Suggestion {
  uid: number;
  name: string;
  /** One or two, the strongest first. */
  reasons: Reason[];
}

/** The share of the known values at or below `v` (0 to 1]; null when `v` is unknown. */
function percentile(values: readonly (number | null)[], v: number | null): number | null {
  if (v === null) return null;
  const known = values.filter((x): x is number => x !== null);
  return known.filter((x) => x <= v).length / known.length;
}

export interface Caravan {
  key: string;
  day: string;
  seated: readonly number[];
  /** The members on standby now. */
  standby: readonly number[];
  /** The server day of the last KvK with a might reading, or null. */
  kvk: string | null;
}

/** Days from each member's last caravan role before this caravan to its day; null: no role yet. */
function gaps(roles: readonly Role[], caravan: Caravan): (uid: number) => number | null {
  const last = new Map<number, string>();
  for (const r of roles) {
    if (r.key === caravan.key || r.day > caravan.day) continue;
    if ((last.get(r.uid) ?? "") < r.day) last.set(r.uid, r.day);
  }
  return (uid) => {
    const day = last.get(uid);
    return day === undefined ? null : daysBetween(day, caravan.day);
  };
}

/** Who may be put forward for `pick`: not away, not already in it, no caravan role in the last 7 days. */
function qualifying(
  candidates: readonly Candidate[],
  caravan: Caravan,
  pick: CaravanPick,
  gap: (uid: number) => number | null,
): Candidate[] {
  const out = pick === "standby" ? [...caravan.seated, ...caravan.standby] : caravan.seated;
  return candidates.filter((c) => {
    const days = gap(c.uid);
    return !c.away && !out.includes(c.uid) && (days === null || days > RECENT_DAYS);
  });
}

/** Whether an ask for `role` is an ask for `pick`: VIP is the second seat; standby takes any ask. */
export function askedFor(pick: CaravanPick, role: CaravanAskRole): boolean {
  if (pick === "standby" || role === "either") return true;
  return pick === "coach" ? role === "coach" : role === "vip";
}

/** The suggestions for `pick` on the caravan `key` on server day `day`, whose seats hold `seated`. */
export function suggest(
  candidates: readonly Candidate[],
  roles: readonly Role[],
  caravan: Caravan,
  pick: CaravanPick,
  /** Issue 1130: each member's open ask; a reason only, never a change of rank. */
  asks: ReadonlyMap<number, CaravanAskRole> = new Map(),
): Suggestion[] {
  const gap = gaps(roles, caravan);
  const sinceKvk = caravan.kvk === null ? null : daysBetween(caravan.kvk, caravan.day);
  const afterKvk = sinceKvk !== null && sinceKvk > 0 && sinceKvk <= REBUILD_DAYS;
  // Never a role waited longest of all.
  const raw = (c: Candidate): Record<Signal, number | null> => ({
    quests: c.active,
    tech: c.tech,
    coins: c.coins,
    lost: afterKvk ? c.lost : null,
    wait: gap(c.uid) ?? Infinity,
  });
  const signals = Object.keys(WEIGHTS[pick]) as Signal[];
  const all = candidates.map(raw);
  const ranked = new Map(
    candidates.map((c, i) => {
      const values = all[i] as Record<Signal, number | null>;
      const parts = signals.flatMap((s) => {
        const p = percentile(
          all.map((v) => v[s]),
          values[s],
        );
        return p === null ? [] : [{ s, p, w: WEIGHTS[pick][s] * p, value: values[s] as number }];
      });
      const weight = parts.reduce((n, x) => n + WEIGHTS[pick][x.s], 0);
      const score = weight === 0 ? 0 : parts.reduce((n, x) => n + x.w, 0) / weight;
      return [c.uid, { score, parts }];
    }),
  );
  const usualFirst = (c: Candidate) => (pick === "standby" && c.usual === true ? 1 : 0);
  const asked = (c: Candidate): Reason[] => {
    const role = asks.get(c.uid);
    if (role === undefined || !askedFor(pick, role)) return [];
    return [{ kind: pick === "standby" ? "askedAny" : "asked" }];
  };
  return qualifying(candidates, caravan, pick, gap)
    .sort(
      (a, b) =>
        usualFirst(b) - usualFirst(a) ||
        (ranked.get(b.uid)?.score ?? 0) - (ranked.get(a.uid)?.score ?? 0) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, pick === "standby" ? STANDBY : SUGGESTIONS)
    .map((c) => {
      const good = (ranked.get(c.uid)?.parts ?? [])
        .filter((x) => x.s !== "wait" && x.value > 0 && (x.s === "quests" || x.p >= REASON_FROM))
        .sort((a, b) => b.w - a.w)
        .map((x): Reason => ({ kind: x.s as Exclude<Signal, "wait"> }));
      const reasons: Reason[] = [
        ...(usualFirst(c) ? [{ kind: "usual" as const }] : []),
        ...asked(c),
        ...good,
        { kind: "wait", days: gap(c.uid) },
      ];
      return { uid: c.uid, name: c.name, reasons: reasons.slice(0, REASONS) };
    });
}

/** A member who asked for a caravan role (issue 1130): who, what and on which server day. */
export interface Ask {
  uid: number;
  name: string;
  role: CaravanAskRole;
  day: string;
}

/**
 * The members who asked for `pick` and qualify for it under the suggestions' rules (not away, not already in
 * it, no caravan role in the last 7 days), oldest ask first, leaving out those already in `suggested`.
 */
export function askers(
  candidates: readonly Candidate[],
  roles: readonly Role[],
  caravan: Caravan,
  pick: CaravanPick,
  asks: readonly Ask[],
  suggested: readonly Suggestion[],
): Ask[] {
  const ok = new Set(qualifying(candidates, caravan, pick, gaps(roles, caravan)).map((c) => c.uid));
  return asks.filter(
    (a) => askedFor(pick, a.role) && ok.has(a.uid) && !suggested.some((s) => s.uid === a.uid),
  );
}
