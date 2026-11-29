// The comparison inside the one-off kills check (lib/kills-check.ts, D173): the independent SQL's answer against
// the real reader's, field by field, in memory. It returns counts under fixed codes only: never a value, a uid
// or a name. Pure. Removed with the check.
import { createHash } from "node:crypto";

import {
  ownMembers,
  type KillsAlliance,
  type KillsMember,
  type KillsResult,
  type PlayerStep,
} from "./kills";
import type { KillsReadings, KillsTotals } from "./queries/kills";

export type Row = readonly unknown[];

/** KILLS_SCOPE_SQL's answer for one window. */
export interface SqlScope {
  kinds: [kind: string, plan: number | null, reason: string | null][];
  plan: [n: number, from: string, to: string][];
  off_list: number;
  snapshots: [id: number, status: string, finishedAt: number | null][];
  readings: Row[];
  end: string | null;
  /** The window's finished After, usable or not: its id and key. */
  after: [id: number, key: string] | null;
  end_failed: boolean;
  newest: boolean;
  matchup: boolean;
}

/** KILLS_ANSWER_SQL's answer for one range. */
export interface SqlAnswer {
  state: Row;
  links: Row[];
  alliances: Row[];
  members: Row[];
  /** Each alliance's own list, by `alliance:uid`: best and worst place, then three numbers it is ordered by. */
  own: Row[];
}

/** What each field of a row is called when it differs; the first field is the id, found by `missing`/`extra`. */
const STATE = [
  "why",
  ...["state_time", "state_time", "state_time", "state_time"],
  ...["absent", "absent", "expected", "server_total", "server_count"],
] as const;
const ALLIANCE = [
  "alliance",
  ...["alliance_time", "alliance_time", "alliance_total", "alliance_limit"],
  ...["alliance_count", "alliance_count", "alliance_count", "alliance_count", "alliance_count"],
  ...["alliance_count", "alliance_top5", "alliance_place", "alliance_place", "split", "nearby"],
] as const;
const MEMBER = [
  "member",
  ...["member_alliance", "member_alliance", "member_status", "member_gain", "member_limit"],
  ...["member_place", "member_place"],
] as const;
const OWN = ["own", "own_place", "own_place"] as const;
const TOTALS = [
  "totals",
  ...["totals_time", "totals_time", "totals_gain", "totals_count", "totals_count"],
] as const;

export type Mismatches = Record<string, number>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function add(into: Mismatches, code: string, n = 1) {
  if (n > 0) into[code] = (into[code] ?? 0) + n;
}

function compareRow(into: Mismatches, codes: readonly string[], a: Row, b: Row) {
  codes.forEach((code, i) => add(into, code, same(a[i], b[i]) ? 0 : 1));
}

/** Rows by their first field: one only the SQL has is `_missing` from the reader's, one only it has `_extra`. */
function compareRows(into: Mismatches, codes: readonly string[], sql: Row[], ours: Row[]) {
  const name = codes[0] ?? "";
  const byId = new Map(ours.map((r) => [r[0], r]));
  const ids = new Set(sql.map((r) => r[0]));
  add(into, `${name}_repeated`, ours.length - byId.size + (sql.length - ids.size));
  add(into, `${name}_extra`, [...byId.keys()].filter((id) => !ids.has(id)).length);
  for (const row of sql) {
    const other = byId.get(row[0]);
    if (other) compareRow(into, codes, row, other);
    else add(into, `${name}_missing`);
  }
}

const placeOf = (x: { place: readonly [number, number] | null }) => [
  x.place?.[0] ?? null,
  x.place?.[1] ?? null,
];

function allianceRow(a: KillsAlliance): Row {
  const near = (["around", "inside"] as const).flatMap((kind) => {
    const n = a.nearby?.[kind];
    return n ? [[kind, n.from, n.to, n.fromAt, n.toAt, n.gain]] : [];
  });
  const { gained, joined, joinedKills, left, leftKills, other } = a.split ?? {};
  return [
    ...[a.unionId, a.fromAt, a.toAt, a.gain, a.most, a.counted, a.unresolved, a.never],
    ...[a.joined, a.left, a.gainers, a.top5, ...placeOf(a)],
    a.split ? [gained, joined, joinedKills, left, leftKills, other] : null,
    near,
  ];
}

const ownRows = (r: KillsResult): Row[] =>
  r.alliances.flatMap(({ unionId }) =>
    ownMembers(r, unionId).members.map((m) => [`${unionId}:${m.uid}`, ...placeOf(m)]),
  );

/** How many rows come before a row they should follow. Names decide ties, which the SQL has no order for. */
function outOfOrder(keys: readonly (readonly number[] | undefined)[]): number {
  const known = keys.filter((k) => k !== undefined);
  const after = (a: readonly number[], b: readonly number[]) => {
    const i = a.findIndex((x, n) => x !== b[n]);
    return i >= 0 && (a[i] ?? 0) > (b[i] ?? 0);
  };
  return known.slice(1).filter((k, i) => after(known[i] ?? [], k)).length;
}

const LAST = Number.MAX_SAFE_INTEGER;

/** The order of the members, the alliances and each own list, by the SQL's own places. */
function compareOrders(found: Mismatches, sql: SqlAnswer, result: KillsResult) {
  const placed = (rows: Row[], i: number) =>
    new Map(rows.map((r) => [r[0], [Number(r[i] ?? LAST), Number(r[i + 1] ?? LAST)]]));
  if (result.comparable) {
    const [members, alliances] = [placed(sql.members, 6), placed(sql.alliances, 12)];
    add(found, "member_order", outOfOrder(result.members.map((m) => members.get(m.uid))));
    add(found, "alliance_order", outOfOrder(result.alliances.map((a) => alliances.get(a.unionId))));
  }
  const own = new Map(sql.own.map((r) => [r[0], r.slice(3).map(Number)]));
  for (const { unionId } of result.alliances) {
    const list = ownMembers(result, unionId).members;
    add(found, "own_order", outOfOrder(list.map((m) => own.get(`${unionId}:${m.uid}`))));
  }
}

const memberRow = (m: KillsMember): Row => [
  ...[m.uid, m.from, m.to, m.status, m.gain, m.most],
  ...placeOf(m),
];

function stateRow(r: KillsResult): Row {
  const times = [r.fromAt, r.toAt].flatMap((at) => [at?.[0] ?? null, at?.[1] ?? null]);
  const { gain, alliances, expected } = r.server;
  return [r.why, ...times, r.missing.from, r.missing.to, expected, gain, alliances];
}

/** A gain that can only be a bug: below 0, or from a To time that isn't later than its From time. */
function badGains(r: KillsResult): number {
  const byId = new Map(r.alliances.map((a) => [a.unionId, a]));
  return r.members.filter((m) => {
    const [from, to] = [byId.get(m.from[0] ?? -1)?.fromAt, byId.get(m.to[0] ?? -1)?.toAt];
    return m.gain !== null && (m.gain < 0 || from == null || to == null || to <= from);
  }).length;
}

/** Every difference between the two answers for one range, and between `killsTotals` and the reader's. */
export function compareAnswers(
  sql: SqlAnswer,
  result: KillsResult,
  totals: KillsTotals,
): Mismatches {
  const found: Mismatches = {};
  compareRow(found, STATE, sql.state, stateRow(result));
  // The reader's own two words for one fact.
  add(found, "why", result.comparable === (result.why.length === 0) ? 0 : 1);
  add(found, "totals_reason", same(totals.why, result.why) ? 0 : 1);
  add(found, "totals_server", same(totals.server, result.server) ? 0 : 1);
  const links = (["around", "inside"] as const).flatMap((kind) => {
    const link = result.compare[kind];
    return link ? [[kind, ...link]] : [];
  });
  add(found, "link", same(sql.links, links) ? 0 : 1);
  compareRows(found, ALLIANCE, sql.alliances, result.alliances.map(allianceRow));
  compareRows(found, MEMBER, sql.members, result.members.map(memberRow));
  compareRows(found, OWN, sql.own, ownRows(result));
  compareOrders(found, sql, result);
  // From the SQL's own figures: union, times, gain, counted, unresolved.
  compareRows(
    found,
    TOTALS,
    sql.alliances.map((a) => [0, 1, 2, 3, 5, 6].map((i) => a[i])),
    totals.alliances.map((a) => [
      ...[a.unionId, a.fromAt, a.toAt, a.gain, a.counted, a.unresolved],
    ]),
  );
  add(found, "bad_gain", badGains(result));
  return found;
}

const READING = [
  ...["reading", "reading_rows", "reading_time", "reading_time", "complete"],
  ...["reading_kind", "reading_slot"],
] as const;

/** The window's readings as the reader gives them, in order; and what `end` means and whether the End failed
 * when no later window has begun. */
export function compareReadings(sql: SqlScope, info: KillsReadings, window: number): Mismatches {
  const found: Mismatches = {};
  const own = info.readings.filter((r) => r.window === window);
  const rows = own.map(({ key, usable, at, kind, slotAt }) => {
    const complete = info.complete.includes(key);
    return [key, usable, at?.[0] ?? null, at?.[1] ?? null, complete, kind, slotAt];
  });
  compareRows(found, READING, sql.readings, rows);
  const keysOf = (list: Row[]) => list.map((r) => r[0]);
  add(found, "reading_order", same(keysOf(sql.readings), keysOf(rows)) ? 0 : 1);
  if (sql.newest) {
    add(found, "end", sql.end === info.end ? 0 : 1);
    add(found, "end_failed", sql.end_failed === info.endFailed ? 0 : 1);
  }
  return found;
}

/** Steps as KILLS_STEPS_SQL writes them. The hash only makes the comparison small: it is never stored. */
const hashOf = (steps: readonly PlayerStep[]) =>
  createHash("md5")
    .update(
      steps
        .map((s) =>
          [s.from, s.to, s.fromAt, s.toAt, s.gain, Number(s.switched), Number(s.largest)].join("|"),
        )
        .join(","),
    )
    .digest("hex");

/** One player's steps between two readings: the SQL's hash of them, undefined when it has none. */
export function compareTimeline(sql: string | undefined, ours: readonly PlayerStep[]): Mismatches {
  const found: Mismatches = {};
  const hash = ours.length > 0 ? hashOf(ours) : undefined;
  if (sql === hash) return found;
  add(
    found,
    sql === undefined ? "timeline_extra" : hash === undefined ? "timeline_missing" : "timeline",
  );
  return found;
}
