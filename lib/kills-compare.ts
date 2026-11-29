// The comparison inside the one-off kills check (lib/kills-check.ts, D173): the independent SQL's answer against
// the real reader's, field by field, in memory. It returns counts under fixed codes only: never a value, a uid
// or a name. Pure. Removed with the check.
import type { KillsAlliance, KillsMember, KillsResult } from "./kills";
import type { KillsTotals } from "./queries/kills";

type Row = readonly unknown[];

/** KILLS_ANSWER_SQL's answer for one range. */
export interface SqlAnswer {
  state: Row;
  links: Row[];
  alliances: Row[];
  members: Row[];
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
  add(found, "why", result.comparable === (result.why === null) ? 0 : 1);
  const links = (["around", "inside"] as const).flatMap((kind) => {
    const link = result.compare[kind];
    return link ? [[kind, ...link]] : [];
  });
  add(found, "link", same(sql.links, links) ? 0 : 1);
  compareRows(found, ALLIANCE, sql.alliances, result.alliances.map(allianceRow));
  compareRows(found, MEMBER, sql.members, result.members.map(memberRow));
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
