// The rules behind lib/kills.ts (D173, issue 929), which imports this one with lib/kills-timeline.ts: a member's
// status and gain, the rows two readings have, and an alliance's figures. Pure, as lib/kills.ts.
import {
  SAME_READ_MS,
  type GainStatus,
  type KillsAlliance,
  type KillsHistory,
  type KillsListing,
  type KillsMember,
  type KillsReading,
  type KillsResult,
  type KillsRow,
  type NotComparable,
  type Place,
  type ServerGain,
} from "./kills-types";

export const sum = (xs: readonly number[]) => xs.reduce((t, x) => t + x, 0);
export const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Inside one window: its Before, its samples by slot, then its After. */
const phaseOf = (key: string) => (/(^|-)start$/.test(key) ? 0 : /(^|-)end$/.test(key) ? 2 : 1);
export const compareKeys = (a: string, b: string) => phaseOf(a) - phaseOf(b) || compareText(a, b);

export function groupBy<K, T>(xs: readonly T[], keyOf: (x: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>();
  for (const x of xs) {
    const group = out.get(keyOf(x));
    if (group) group.push(x);
    else out.set(keyOf(x), [x]);
  }
  return out;
}

type Known = { at: number; kills: number };
export const isKnown = <T extends { kills: number | null }>(p: T): p is T & { kills: number } =>
  p.kills !== null;

/** Whether another value of the same uid contradicts `p`: kills never go down, and one time has one value. */
export const conflicts = (points: readonly { at: number; kills: number | null }[], p: Known) =>
  points
    .filter(isKnown)
    .some(
      (q) =>
        (q.at < p.at && q.kills > p.kills) ||
        (q.at > p.at && q.kills < p.kills) ||
        (q.at === p.at && q.kills !== p.kills),
    );

type Outcome = Pick<KillsMember, "status" | "gain" | "most">;
const noGain = (status: GainStatus, most: number | null = null): Outcome => ({
  status,
  gain: null,
  most,
});

/**
 * The most an unknown gain can be over the whole period of the member's listings at both readings (a switcher's
 * To can be before their From), from their clean values only; null: no limit.
 */
function mostOf(listings: readonly KillsListing[], points: readonly KillsListing[]): number | null {
  const ats = listings.map((p) => p.at);
  const [startAt, endAt] = [Math.min(...ats), Math.max(...ats)];
  const clean = points.filter(isKnown).filter((p) => !conflicts(points, p));
  const after = clean.filter((p) => p.at >= endAt).map((p) => p.kills);
  if (after.length === 0) return null;
  const lower = Math.max(0, ...clean.filter((p) => p.at <= startAt).map((p) => p.kills));
  return Math.max(0, Math.min(...after) - lower);
}

/** Someone listed at both readings: the first status that fits. */
function listedAtBoth(
  from: readonly KillsListing[],
  to: readonly KillsListing[],
  points: readonly KillsListing[],
): Outcome {
  if (!points.some(isKnown)) return noGain("never");
  const [a, b] = [from[0], to[0]];
  const limit = () => mostOf([...from, ...to], points);
  if (!a || !b || from.length > 1 || to.length > 1) return noGain("two_lists", limit());
  if (!isKnown(a) || !isKnown(b)) return noGain("unknown", limit());
  if (conflicts(points, a) || conflicts(points, b)) return noGain("fell", limit());
  if (b.at <= a.at) return noGain("not_newer", limit());
  const gain = b.kills - a.kills;
  return { status: a.unionId === b.unionId ? "counted" : "switched", gain, most: gain };
}

function outcomeOf(
  from: readonly KillsListing[],
  to: readonly KillsListing[],
  points: readonly KillsListing[],
  unread: { from: boolean; to: boolean },
): Outcome {
  if (from.length === 0) return noGain(unread.from ? "not_read" : "only_later");
  if (to.length === 0) return noGain(unread.to ? "not_read" : "only_earlier");
  return listedAtBoth(from, to, points);
}

type Rows = ReadonlyMap<number, KillsRow>;

export interface Sides {
  from: Rows;
  /** Without the rows that are not newer than their From row: the tracker sent no newer data. */
  to: Rows;
  /** With them: only to find someone who is listed twice. */
  toListed: Rows;
  missing: { from: number[]; to: number[] };
  fromAt: Place | null;
  toAt: Place | null;
  why: NotComparable[];
}

const spanOf = (rows: Iterable<{ at: number }>): Place | null => {
  const ats = [...rows].map((r) => r.at);
  return ats.length === 0 ? null : [Math.min(...ats), Math.max(...ats)];
};
const tooFar = (span: Place | null) => span !== null && span[1] - span[0] > SAME_READ_MS;

/** Every expected alliance has a row, and their times are close enough. */
export const isComplete = (
  expected: readonly number[],
  rows: readonly { unionId: number; at: number }[],
) => {
  const own = rows.filter((r) => expected.includes(r.unionId));
  return (
    expected.length > 0 &&
    expected.every((id) => own.some((r) => r.unionId === id)) &&
    !tooFar(spanOf(own))
  );
};

/** Every reason the two readings can't be compared, in order, from the rows there are. */
function reasonsOf(
  expected: number,
  { missing, fromAt, toAt }: Pick<Sides, "missing" | "fromAt" | "toAt">,
): NotComparable[] {
  if (expected === 0) return ["no_alliances"];
  const reasons: [boolean, NotComparable][] = [
    [missing.from.length + missing.to.length > 0, "not_read"],
    [tooFar(fromAt) || tooFar(toAt), "times_apart"],
    [sharesTooLittle(fromAt, toAt), "overlap"],
  ];
  return reasons.flatMap(([applies, reason]) => (applies ? [reason] : []));
}

/** `times_apart` and `overlap` for one side's tracker times at two readings (D173 point 3), such as a KvK
 * opponent's alliances, whose lists have no event of their own. */
export const timesWhy = (from: readonly number[], to: readonly number[]): NotComparable[] =>
  reasonsOf(1, {
    missing: { from: [], to: [] },
    fromAt: spanOf(from.map((at) => ({ at }))),
    toAt: spanOf(to.map((at) => ({ at }))),
  });

/**
 * The alliances don't share at least 80% of the time from the earliest From to the latest To, so two of their
 * gains can be over very different times. In whole numbers, so the limit is exact.
 */
function sharesTooLittle(from: Place | null, to: Place | null): boolean {
  if (from === null || to === null) return false;
  const [shared, span] = [to[0] - from[1], to[1] - from[0]];
  return shared <= 0 || 5 * shared < 4 * span;
}

/** The expected alliances' rows at two readings, and why they can't be compared. */
export function sidesOf(expected: readonly number[], a: KillsReading, b: KillsReading): Sides {
  const wanted = new Set(expected);
  const ids = [...wanted].sort((x, y) => x - y);
  const rowsOf = (r: KillsReading) =>
    new Map(r.rows.filter((x) => wanted.has(x.unionId)).map((x) => [x.unionId, x]));
  const from = rowsOf(a);
  const toListed = rowsOf(b);
  const to = new Map(toListed);
  for (const [id, row] of to) if (row.at <= (from.get(id)?.at ?? -Infinity)) to.delete(id);
  const missing = { from: ids.filter((i) => !from.has(i)), to: ids.filter((i) => !to.has(i)) };
  const [fromAt, toAt] = [spanOf(from.values()), spanOf(to.values())];
  const why = reasonsOf(ids.length, { missing, fromAt, toAt });
  return { from, to, toListed, missing, fromAt, toAt, why };
}

/** Each uid's listings in these rows, by alliance id. */
function listingsOf(reading: string, rows: Rows) {
  const out = new Map<number, { name: string; listings: KillsListing[] }>();
  const listed = [...rows.values()].filter((r) => r.members.length > 0);
  for (const { unionId, at, members } of listed.sort((x, y) => x.unionId - y.unionId))
    for (const { uid, name, kills } of members) {
      const seen = out.get(uid) ?? { name, listings: [] };
      // Someone listed twice keeps the same name whatever the lists' order.
      if (compareText(name, seen.name) < 0) seen.name = name;
      seen.listings.push({ reading, unionId, at, kills });
      out.set(uid, seen);
    }
  return out;
}

/** Each member's might at one reading, when one row lists them, with a known might (issue 920). */
function mightsOf(rows: Rows): Map<number, number | null> {
  const out = new Map<number, number | null>();
  for (const row of rows.values())
    for (const { uid, might } of row.members) out.set(uid, out.has(uid) ? null : (might ?? null));
  return out;
}

/** `b − a` when both are known; else null, never 0. */
const changeOf = (a: number | null | undefined, b: number | null | undefined) =>
  a == null || b == null ? null : b - a;

/** Everyone listed at either reading, with no place yet and in no order. */
export function membersOf(
  a: string,
  b: string,
  sides: Sides,
  history: KillsHistory,
): KillsMember[] {
  const [was, now] = [listingsOf(a, sides.from), listingsOf(b, sides.to)];
  // Someone listed at To keeps their other listings there, whatever those rows' times: they are listed twice.
  for (const [uid, all] of listingsOf(b, sides.toListed)) if (now.has(uid)) now.set(uid, all);
  const unread = { from: sides.missing.from.length > 0, to: sides.missing.to.length > 0 };
  const unions = (xs: readonly KillsListing[]) => [...new Set(xs.map((x) => x.unionId))];
  const [mightFrom, mightTo] = [mightsOf(sides.from), mightsOf(sides.to)];
  return [...new Set([...was.keys(), ...now.keys()])].map((uid) => {
    const [f, t] = [was.get(uid), now.get(uid)];
    const [from, to] = [f?.listings ?? [], t?.listings ?? []];
    return {
      uid,
      name: t?.name ?? f?.name ?? "",
      from: unions(from),
      to: unions(to),
      ...outcomeOf(from, to, history.get(uid) ?? [...from, ...to], unread),
      place: null,
      might: changeOf(mightFrom.get(uid), mightTo.get(uid)),
    };
  });
}

/** The server's figure: gains over different times are never added. */
export function serverGain(
  why: readonly NotComparable[],
  gains: readonly (number | null)[],
): ServerGain {
  const known = gains.filter((g) => g !== null);
  const apart = why.includes("times_apart") || why.includes("overlap");
  return {
    gain: apart || known.length === 0 ? null : sum(known),
    alliances: known.length,
    expected: gains.length,
  };
}

type Figures = Pick<
  KillsAlliance,
  "gain" | "most" | "counted" | "unresolved" | "never" | "joined" | "left" | "gainers" | "top5"
>;

/** Unknown gains of someone in one alliance's list at both readings. */
export const UNRESOLVED: ReadonlySet<GainStatus> = new Set(["two_lists", "unknown", "fell"]);
export const NOT_COMPARED: ReadonlySet<GainStatus> = new Set([
  "never",
  "only_earlier",
  "only_later",
  "not_newer",
]);

const uidsOf = (row: KillsRow | undefined) => new Set(row?.members.map((m) => m.uid));

/** One alliance's figures from its two lists; none when it was not read at both readings. */
export function figuresOf(
  sides: Sides,
  id: number,
  byUid: ReadonlyMap<number, KillsMember>,
): Figures {
  const [from, to] = [sides.from.get(id), sides.to.get(id)];
  const read = from !== undefined && to !== undefined;
  const [was, now] = read ? [uidsOf(from), uidsOf(to)] : [uidsOf(undefined), uidsOf(undefined)];
  const both = [...was].flatMap((uid) => (now.has(uid) ? (byUid.get(uid) ?? []) : []));
  const gains = both.flatMap((m) => (m.status === "counted" ? (m.gain ?? []) : []));
  const open = both.filter((m) => UNRESOLVED.has(m.status));
  const known = sum(gains);
  const noLimit = !read || open.some((m) => m.most === null);
  return {
    gain: gains.length === 0 ? null : known,
    most: noLimit ? null : known + sum(open.map((m) => m.most ?? 0)),
    counted: gains.length,
    unresolved: open.length,
    never: both.filter((m) => m.status === "never").length,
    joined: now.size - both.length,
    left: was.size - both.length,
    gainers: gains.filter((g) => g > 0).length,
    top5: sum(gains.toSorted((x, y) => y - x).slice(0, 5)),
  };
}

/**
 * Each alliance's figures from `inner` counting only the members `outer` counts in that same alliance (issue
 * 1124): members in it at `outer`'s readings as well as at `inner`'s. The parts of `outer` then add up to at most
 * its gain (D173 point 3), so no share of its total is above 1. Both of one window, `inner` inside `outer`.
 * `unresolved` counts only the members unresolved in `inner` that `outer` counts in that alliance.
 */
export function gainsWithin(inner: KillsResult, outer: KillsResult) {
  const home = new Map(
    outer.members.flatMap((m) => (m.status === "counted" ? [[m.uid, m.from[0]] as const] : [])),
  );
  return inner.alliances.map(({ unionId, fromAt, toAt }) => {
    const both = (m: KillsMember) => m.from.includes(unionId) && m.to.includes(unionId);
    const own =
      fromAt === null || toAt === null
        ? []
        : inner.members.filter((m) => home.get(m.uid) === unionId && both(m));
    const gains = own.flatMap((m) => (m.status === "counted" ? (m.gain ?? []) : []));
    return {
      unionId,
      fromAt,
      toAt,
      gain: gains.length === 0 ? null : sum(gains),
      counted: gains.length,
      unresolved: own.filter((m) => UNRESOLVED.has(m.status)).length,
    };
  });
}
