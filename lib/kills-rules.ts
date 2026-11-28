// The rules behind lib/kills.ts (D173, issue 929), which is the only module that imports this one: a member's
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
  type Place,
} from "./kills-types";

export const sum = (xs: readonly number[]) => xs.reduce((t, x) => t + x, 0);
export const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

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
  missing: { from: number[]; to: number[] };
  fromAt: Place | null;
  toAt: Place | null;
  why: KillsResult["why"];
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

/** Some alliance's To data is not later than another's From data: the two readings' times overlap. */
const overlap = (from: Place | null, to: Place | null) =>
  from !== null && to !== null && to[0] <= from[1];

/** The expected alliances' rows at two readings, and why they can't be compared (null: they can). */
export function sidesOf(expected: readonly number[], a: KillsReading, b: KillsReading): Sides {
  const ids = [...new Set(expected)].sort((x, y) => x - y);
  const rowsOf = (r: KillsReading) =>
    new Map(r.rows.filter((x) => ids.includes(x.unionId)).map((x) => [x.unionId, x]));
  const from = rowsOf(a);
  const to = rowsOf(b);
  for (const [id, row] of to) if (row.at <= (from.get(id)?.at ?? -Infinity)) to.delete(id);
  const missing = { from: ids.filter((i) => !from.has(i)), to: ids.filter((i) => !to.has(i)) };
  const [fromAt, toAt] = [spanOf(from.values()), spanOf(to.values())];
  let why: KillsResult["why"] = null;
  if (ids.length === 0) why = "no_alliances";
  else if (missing.from.length + missing.to.length > 0) why = "not_read";
  else if (tooFar(fromAt) || tooFar(toAt) || overlap(fromAt, toAt)) why = "times";
  return { from, to, missing, fromAt, toAt, why };
}

/** Each uid's listings in these rows, by alliance id. */
function listingsOf(reading: string, rows: Rows) {
  const out = new Map<number, { name: string; listings: KillsListing[] }>();
  for (const { unionId, at, members } of [...rows.values()].sort((x, y) => x.unionId - y.unionId))
    for (const { uid, name, kills } of members) {
      const seen = out.get(uid) ?? { name, listings: [] };
      // Someone listed twice keeps the same name whatever the lists' order.
      if (compareText(name, seen.name) < 0) seen.name = name;
      seen.listings.push({ reading, unionId, at, kills });
      out.set(uid, seen);
    }
  return out;
}

/** Everyone listed at either reading, with no place yet and in no order. */
export function membersOf(
  a: string,
  b: string,
  sides: Sides,
  history: KillsHistory,
): KillsMember[] {
  const [was, now] = [listingsOf(a, sides.from), listingsOf(b, sides.to)];
  const unread = { from: sides.missing.from.length > 0, to: sides.missing.to.length > 0 };
  const unions = (xs: readonly KillsListing[]) => [...new Set(xs.map((x) => x.unionId))];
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
    };
  });
}

type Figures = Pick<
  KillsAlliance,
  "gain" | "most" | "counted" | "unresolved" | "never" | "joined" | "left" | "gainers" | "top5"
>;

const UNRESOLVED: ReadonlySet<GainStatus> = new Set(["two_lists", "unknown", "fell", "not_newer"]);
export const NOT_COMPARED: ReadonlySet<GainStatus> = new Set([
  "never",
  "only_earlier",
  "only_later",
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
