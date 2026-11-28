// Kills gained in an event (D173, issue 929): the one place that decides a member's status, a total, a place
// or an order. Pure: no database, clock, environment, flag or formatting. Array order never changes an answer.
// A row's `at` is the tracker's update time, not when a kill happened. An unknown gain is null, never 0.
// The types are in lib/kills-types.ts and the rules in lib/kills-rules.ts; import all of it from here.
import {
  compareText,
  conflicts,
  figuresOf,
  groupBy,
  isComplete,
  isKnown,
  membersOf,
  NOT_COMPARED,
  sidesOf,
  sum,
  type Sides,
} from "./kills-rules";
import type {
  KillsAlliance,
  KillsHistory,
  KillsInput,
  KillsMember,
  KillsReading,
  KillsResult,
  KillsRow,
  KillsSplit,
  NearbyGain,
  Place,
  PlayerPoint,
  PlayerStep,
} from "./kills-types";

export * from "./kills-types";

// A fixed language, so the order never depends on the machine's own.
const { compare: compareNames } = new Intl.Collator("en");

/** Inside one window: its Before, its samples by slot, then its After. */
const phaseOf = (key: string) => (/(^|-)start$/.test(key) ? 0 : /(^|-)end$/.test(key) ? 2 : 1);
const compareKeys = (a: string, b: string) => phaseOf(a) - phaseOf(b) || compareText(a, b);

/**
 * Two ranges in the same window: `inside`, the first usable reading at or after From and the last at or before
 * To; `around`, the last at or before From and the first at or after To. `newer` says whether a reading can be
 * the second one; one with no newer data can't, so the next usable one is taken.
 */
function nearby(
  usable: readonly string[],
  from: string,
  to: string,
  newer: (a: string, b: string) => boolean = () => true,
): Record<"inside" | "around", readonly [string, string] | null> {
  const keys = usable.toSorted(compareKeys);
  const pair = (a: string | undefined, second: (a: string) => string | undefined) => {
    const b = a === undefined ? undefined : second(a);
    return a === undefined || b === undefined ? null : ([a, b] as const);
  };
  const follows = (a: string, b: string) => compareKeys(a, b) < 0 && newer(a, b);
  return {
    inside: pair(
      keys.find((k) => compareKeys(k, from) >= 0),
      (a) => keys.findLast((k) => compareKeys(k, to) <= 0 && follows(a, k)),
    ),
    around: pair(
      keys.findLast((k) => compareKeys(k, from) <= 0),
      (a) => keys.find((k) => compareKeys(k, to) >= 0 && follows(a, k)),
    ),
  };
}

/** The readings by key, From and To included. */
const readingsOf = ({ from, to, nearby: near }: KillsInput) =>
  new Map([...near.filter((r) => r.window === from.window), from, to].map((r) => [r.key, r]));

type Members = KillsRow["members"];

/** The listings `history` holds, as each row's members (by `reading:unionId`). */
function historyRows(history: KillsHistory): Map<string, Members> {
  const listings = [...history].flatMap(([uid, all]) => all.map((x) => ({ ...x, uid, name: "" })));
  return groupBy(listings, (x) => `${x.reading}:${x.unionId}`);
}

/** An alliance's own figure between two of its real readings, as any other range's. */
function nearbyGain(
  input: KillsInput,
  id: number,
  a: KillsReading,
  b: KillsReading,
  others: ReadonlyMap<string, Members>,
): NearbyGain | null {
  // The other alliances' listings matter only for someone listed twice, and `history` has all of those.
  const withOthers = (r: KillsReading): KillsReading => ({
    ...r,
    rows: r.rows.map((row) =>
      row.unionId === id ? row : { ...row, members: others.get(`${r.key}:${row.unionId}`) ?? [] },
    ),
  });
  const sides = sidesOf(input.expected, withOthers(a), withOthers(b));
  const [f, t] = [sides.from.get(id), sides.to.get(id)];
  if (!f || !t) return null;
  const members = membersOf(a.key, b.key, sides, input.history);
  const { gain } = figuresOf(sides, id, new Map(members.map((m) => [m.uid, m])));
  return { from: a.key, to: b.key, fromAt: f.at, toAt: t.at, gain };
}

/** The nearest real readings of an alliance that was not read at From or To. */
function nearbyOf(
  input: KillsInput,
  id: number,
  readings: ReadonlyMap<string, KillsReading>,
  others: ReadonlyMap<string, Members>,
): NonNullable<KillsAlliance["nearby"]> {
  const ats = new Map(
    [...readings].flatMap(([key, r]) => {
      const row = r.rows.find((x) => x.unionId === id);
      return row ? [[key, row.at] as const] : [];
    }),
  );
  const ranges = nearby(
    [...ats.keys()],
    input.from.key,
    input.to.key,
    (a, b) => (ats.get(b) ?? 0) > (ats.get(a) ?? 0),
  );
  const figure = (range: readonly [string, string] | null) => {
    const [a, b] = [readings.get(range?.[0] ?? ""), readings.get(range?.[1] ?? "")];
    return a && b ? nearbyGain(input, id, a, b, others) : null;
  };
  return { inside: figure(ranges.inside), around: figure(ranges.around) };
}

/** The nearest pairs of complete readings that can be compared. */
function compareOf(
  input: KillsInput,
  readings: ReadonlyMap<string, KillsReading>,
): KillsResult["compare"] {
  const ranges = nearby(input.complete, input.from.key, input.to.key);
  const checked = (range: readonly [string, string] | null) => {
    const [a, b] = [readings.get(range?.[0] ?? ""), readings.get(range?.[1] ?? "")];
    return a && b && sidesOf(input.expected, a, b).why === null ? range : null;
  };
  return { inside: checked(ranges.inside), around: checked(ranges.around) };
}

/** The complete readings' keys, in the order given. */
export const completeKeys = (
  expected: readonly number[],
  readings: readonly { key: string; rows: readonly { unionId: number; at: number }[] }[],
): string[] => readings.filter((r) => isComplete(expected, r.rows)).map((r) => r.key);

/** How many of these sorted numbers are above `x`. */
function above(sorted: readonly number[], x: number): number {
  let [lo, hi] = [0, sorted.length];
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((sorted[mid] as number) > x) hi = mid;
    else lo = mid + 1;
  }
  return sorted.length - lo;
}

/** Each row's best and worst place for every value its gain, and the others', could have (null: no limit). */
export function placesOf(
  rows: readonly { id: number; low: number; high: number | null }[],
): Map<number, Place> {
  const ranges = rows.map((r) => ({ ...r, high: r.high ?? Infinity }));
  const ascending = (xs: number[]) => xs.sort((x, y) => x - y);
  const [lows, highs] = [ascending(ranges.map((r) => r.low)), ascending(ranges.map((r) => r.high))];
  return new Map(
    // A row's own low is never above its high; its own high can be above its low, so it is taken out.
    ranges.map((r) => [
      r.id,
      [1 + above(lows, r.high), above(highs, r.low) + (r.high > r.low ? 0 : 1)],
    ]),
  );
}

type Ranked = { gain: number | null; most: number | null };

/** The known rows' places; a row with an unknown gain has none, but widens the others'. */
function knownPlaces<T extends Ranked>(rows: readonly T[], idOf: (row: T) => number) {
  const places = placesOf(rows.map((r) => ({ id: idOf(r), low: r.gain ?? 0, high: r.most })));
  return (row: T): Place | null => (row.gain === null ? null : (places.get(idOf(row)) ?? null));
}

type Order<T> = (a: T, b: T) => number;
const byPlace: Order<{ place: Place | null }> = (a, b) => {
  if (!a.place || !b.place) return Number(!a.place) - Number(!b.place);
  return a.place[0] - b.place[0] || a.place[1] - b.place[1];
};
const byGain: Order<Ranked> = (a, b) => {
  if (a.gain === null || b.gain === null) return Number(a.gain === null) - Number(b.gain === null);
  return b.gain - a.gain;
};
const byName: Order<KillsMember> = (a, b) => compareNames(a.name, b.name) || a.uid - b.uid;
const byTag: Order<KillsAlliance> = (a, b) =>
  compareNames(a.tag ?? "", b.tag ?? "") || a.unionId - b.unionId;

const memberPlaces = (members: readonly KillsMember[]) =>
  knownPlaces(
    members.filter((m) => !NOT_COMPARED.has(m.status)),
    (m) => m.uid,
  );

/** An alliance's share of the result: every figure but its place, its split and its nearby ranges. */
function allianceOf(
  input: KillsInput,
  sides: Sides,
  id: number,
  byUid: ReadonlyMap<number, KillsMember>,
): KillsAlliance {
  const [f, t] = [sides.from.get(id), sides.to.get(id)];
  // The newest label first: the To row's, the From row's, then the one given.
  const named = [t, f, input.labels.get(id)].flatMap((x) => x ?? []);
  return {
    unionId: id,
    tag: named.find((x) => x.tag !== null)?.tag ?? null,
    name: named.find((x) => x.name !== null)?.name ?? null,
    fromAt: f?.at ?? null,
    toAt: t?.at ?? null,
    ...figuresOf(sides, id, byUid),
    place: null,
    split: null,
    nearby: null,
  };
}

/** Members by place; without places, by their alliance's tag and id, then by known gain inside it. */
function inOrder(
  members: readonly KillsMember[],
  alliances: readonly KillsAlliance[],
  comparable: boolean,
): KillsMember[] {
  if (comparable) return members.toSorted((a, b) => byPlace(a, b) || byName(a, b));
  const index = new Map(alliances.map((a, i) => [a.unionId, i]));
  const home = (m: KillsMember) =>
    Math.min(...(m.to.length > 0 ? m.to : m.from).map((id) => index.get(id) ?? Infinity));
  return members.toSorted((a, b) => home(a) - home(b) || byGain(a, b) || byName(a, b));
}

/** Kills gained from one reading to a later one of the same window, for the whole server. */
export function killsBetween(input: KillsInput): KillsResult {
  const { from, to, history } = input;
  // INVARIANT kills.one-window (D173): no figure ever spans the time between two windows.
  if (from.window !== to.window || compareKeys(from.key, to.key) >= 0)
    throw new RangeError("kills: From must come before To in the same window");
  const sides = sidesOf(input.expected, from, to);
  const comparable = sides.why === null;
  const unplaced = membersOf(from.key, to.key, sides, history);
  const byUid = new Map(unplaced.map((m) => [m.uid, m]));
  const figures = [...new Set(input.expected)].map((id) => allianceOf(input, sides, id, byUid));
  const alliancePlace = knownPlaces(comparable ? figures : [], (a) => a.unionId);
  const memberPlace = memberPlaces(comparable ? unplaced : []);
  const ordered = figures
    .map((a) => ({ ...a, place: comparable ? alliancePlace(a) : null }))
    .sort((a, b) => (comparable ? byPlace(a, b) : 0) || byTag(a, b));
  const readings = readingsOf(input);
  const gains = ordered.flatMap((a) => a.gain ?? []);
  const result: KillsResult = {
    from: from.key,
    to: to.key,
    window: from.window,
    fromAt: sides.fromAt,
    toAt: sides.toAt,
    comparable,
    why: sides.why,
    missing: sides.missing,
    alliances: ordered,
    members: inOrder(
      unplaced.map((m) => ({ ...m, place: comparable ? memberPlace(m) : null })),
      ordered,
      comparable,
    ),
    server: {
      gain: gains.length === 0 ? null : sum(gains),
      alliances: gains.length,
      expected: ordered.length,
    },
    compare: comparable ? { inside: null, around: null } : compareOf(input, readings),
  };
  const others = historyRows(comparable ? new Map() : history);
  const alliances = ordered.map((a) => {
    const [f, t] = [sides.from.get(a.unionId), sides.to.get(a.unionId)];
    return f && t
      ? { ...a, split: splitOf(result, a.unionId, { from: f, to: t }) }
      : { ...a, nearby: nearbyOf(input, a.unionId, readings, others) };
  });
  return { ...result, alliances };
}

/**
 * One alliance's members at either reading, in order. When it was read at both, places are among its To list,
 * switchers included; someone outside that list has none.
 */
export function ownMembers(result: KillsResult, unionId: number): readonly KillsMember[] {
  const alliance = result.alliances.find((a) => a.unionId === unionId);
  const read = alliance !== undefined && alliance.fromAt !== null && alliance.toAt !== null;
  const own = result.members.filter((m) => m.from.includes(unionId) || m.to.includes(unionId));
  const compared = own.filter((m) => read && m.to.includes(unionId));
  const placeOf = memberPlaces(compared);
  const inTo = new Set(compared.map((m) => m.uid));
  return own
    .map((m) => ({ ...m, place: inTo.has(m.uid) ? placeOf(m) : null }))
    .sort((a, b) => byPlace(a, b) || (read ? 0 : byGain(a, b)) || byName(a, b));
}

/** Every row with a known gain above 0 whose best place is in the top `n`; none when ties make it too many. */
export function topOf<T extends { gain: number | null; place: Place | null }>(
  rows: readonly T[],
  n: number,
): T[] {
  const top = rows.filter((r) => (r.gain ?? 0) > 0 && r.place !== null && r.place[0] <= n);
  return top.length > 2 * n ? [] : top;
}

/** Why one alliance's total kills changed, from its rows of the same reading pair as `result`. */
export function splitOf(
  result: KillsResult,
  unionId: number,
  { from, to }: { from: KillsRow; to: KillsRow },
): KillsSplit {
  const zero = (row: KillsRow) => new Map(row.members.map((m) => [m.uid, m.kills ?? 0]));
  const [was, now] = [zero(from), zero(to)];
  if (was.size !== from.members.length || now.size !== to.members.length) return null;
  const total = (kills: ReadonlyMap<number, number>) => sum([...kills.values()]);
  if (from.totalKills !== total(was) || to.totalKills !== total(now)) return null;
  const counted = new Map(
    result.members
      .filter((m) => m.status === "counted" && m.from.includes(unionId))
      .map((m) => [m.uid, m.gain ?? 0]),
  );
  const joined = [...now].filter(([uid]) => !was.has(uid)).map(([, k]) => k);
  const left = [...was].filter(([uid]) => !now.has(uid)).map(([, k]) => k);
  const other = [...now].flatMap(([uid, k]) => {
    const before = was.get(uid);
    return before === undefined || counted.has(uid) ? [] : [k - before];
  });
  const split = {
    gained: sum([...counted.values()]),
    joined: joined.length,
    joinedKills: sum(joined),
    left: left.length,
    leftKills: sum(left),
    other: sum(other),
  };
  const explained = split.gained + split.joinedKills - split.leftKills + split.other;
  return explained === total(now) - total(was) ? split : null;
}

/** One window's steps: from each safe reading to the next safe one with newer data. */
function windowSteps(window: number, points: readonly PlayerPoint[]): PlayerStep[] {
  const listed = groupBy(points, (p) => p.reading);
  // A known, clean value where the player is listed once: elsewhere the event's figure is `two_lists`.
  const safe = points
    .filter(isKnown)
    .filter((p) => p.inRange && listed.get(p.reading)?.length === 1 && !conflicts(points, p))
    .sort((a, b) => compareKeys(a.reading, b.reading));
  const steps: Omit<PlayerStep, "largest">[] = [];
  let a = safe[0];
  for (const b of safe) {
    if (!a || b.at <= a.at) continue;
    steps.push({
      window,
      from: a.reading,
      to: b.reading,
      fromAt: a.at,
      toAt: b.at,
      minutes: Math.round((b.at - a.at) / 60_000),
      gain: b.kills - a.kills,
      switched: a.unionId !== b.unionId,
    });
    a = b;
  }
  const most = Math.max(0, ...steps.map((s) => s.gain));
  const unique = most > 0 && steps.filter((s) => s.gain === most).length === 1;
  return steps.map((s) => ({ ...s, largest: unique && s.gain === most }));
}

/** One player's own timeline, window by window: no step crosses the time between two windows. */
export function playerSteps(points: readonly PlayerPoint[]): PlayerStep[] {
  return [...groupBy(points, (p) => p.window)]
    .sort(([a], [b]) => a - b)
    .flatMap(([window, own]) => windowSteps(window, own));
}

/** Two standalone lists, such as a KvK or raid opponent's: known members, no history and no places. */
export function listGain(
  from: KillsRow["members"],
  to: KillsRow["members"],
): { gain: number | null; counted: number; unresolved: number } {
  const byUid = (xs: KillsRow["members"]) => groupBy(xs, (m) => m.uid);
  const [was, now] = [byUid(from), byUid(to)];
  const both = [...was].flatMap(([uid, a]) => {
    const b = now.get(uid);
    return b ? [[a, b] as const] : [];
  });
  const gains = both.flatMap(([a, b]) => {
    const [k0, k1] = [a[0]?.kills ?? null, b[0]?.kills ?? null];
    const known = a.length === 1 && b.length === 1 && k0 !== null && k1 !== null && k1 >= k0;
    return known ? [k1 - k0] : [];
  });
  return {
    gain: gains.length === 0 ? null : sum(gains),
    counted: gains.length,
    unresolved: both.length - gains.length,
  };
}
