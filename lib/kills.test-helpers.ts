// Test-only: invented event windows for lib/kills.ts. `historyOf` and `completeOf` are written from D173's
// definitions, in the plainest way, so they also check the SQL of lib/queries/kills.ts.
import { readFileSync } from "node:fs";

import {
  killsBetween,
  ownMembers,
  SAME_READ_MS,
  type KillsInput,
  type KillsListing,
  type KillsReading,
  type KillsResult,
  type KillsRow,
} from "./kills";

export const MIN = 60_000;

/** The key of the sample `i` steps of 15 minutes after 12:00Z. */
export const slot = (i: number) =>
  `${new Date(Date.UTC(2026, 10, 28, 12, i * 15)).toISOString().slice(0, 16)}Z`;

/** A list's members as `{ uid: kills }`, or as pairs when a uid is repeated. */
export type Listed =
  | Readonly<Record<number, number | null>>
  | readonly (readonly [uid: number, kills: number | null])[];

const pairsOf = (members: Listed) =>
  Array.isArray(members)
    ? (members as [number, number | null][])
    : Object.entries(members).map(([uid, kills]) => [Number(uid), kills] as const);

/** One alliance's row; `at` in minutes. Its stored total is the members' sum, a null as 0. */
export const row = (
  unionId: number,
  at: number,
  members: Listed,
  tag = `T${unionId}`,
): KillsRow => ({
  unionId,
  tag,
  name: `Alliance ${unionId}`,
  at: Math.round(at * MIN),
  totalKills: pairsOf(members).reduce((sum, [, kills]) => sum + (kills ?? 0), 0),
  members: pairsOf(members).map(([uid, kills]) => ({ uid, name: `Member ${uid}`, kills })),
});

export const reading = (key: string, rows: KillsRow[], window = 1): KillsReading => ({
  key,
  window,
  rows,
});

export const [RED, BLUE, GREEN] = [1, 2, 3];
export const BOTH = [RED, BLUE];

/** Readings 15 minutes apart, each alliance read exactly then: `lists[reading][alliance]`, null = not read. */
export const every15 = (...lists: (Listed | null)[][]): KillsReading[] =>
  lists.map((rows, r) =>
    reading(
      slot(r),
      rows.flatMap((members, i) => (members ? [row(i + 1, r * 15, members)] : [])),
    ),
  );

export const of = (result: KillsResult, id: number) => {
  const found = result.alliances.find((a) => a.unionId === id);
  if (!found) throw new Error(`no alliance ${id}`);
  return found;
};
export const member = (result: KillsResult, uid: number) => {
  const found = result.members.find((m) => m.uid === uid);
  if (!found) throw new Error(`no member ${uid}`);
  return found;
};

type Dated = { at: number; kills: number | null };
const contradicts = (a: Dated, b: Dated) =>
  a.kills !== null &&
  b.kills !== null &&
  ((a.at < b.at && a.kills > b.kills) || (a.at === b.at && a.kills !== b.kills));

/** D173's history of one window: every listing of each uid with a null, a conflict or a repeated listing. */
export function historyOf(readings: readonly KillsReading[]): Map<number, KillsListing[]> {
  const all = new Map<number, KillsListing[]>();
  for (const r of readings)
    for (const { unionId, at, members } of r.rows)
      for (const { uid, kills } of members)
        all.set(uid, [...(all.get(uid) ?? []), { reading: r.key, unionId, at, kills }]);
  return new Map(
    [...all].filter(
      ([, xs]) =>
        xs.some((x) => x.kills === null) ||
        xs.some((x) => xs.some((y) => contradicts(x, y))) ||
        new Set(xs.map((x) => x.reading)).size < xs.length,
    ),
  );
}

/** The complete readings' keys. */
export const completeOf = (readings: readonly KillsReading[], expected: readonly number[]) =>
  readings
    .filter((r) => {
      const ats = r.rows.map((x) => x.at);
      const all = expected.every((id) => r.rows.some((x) => x.unionId === id));
      return expected.length > 0 && all && Math.max(...ats) - Math.min(...ats) <= SAME_READ_MS;
    })
    .map((r) => r.key);

/** Everything `killsBetween` needs for two of these readings, which are one window's, in time order. */
export function inputOf(
  readings: readonly KillsReading[],
  expected: readonly number[],
  from: string,
  to: string,
): KillsInput {
  const find = (key: string) => {
    const found = readings.find((r) => r.key === key);
    if (!found) throw new Error(`no reading ${key}`);
    return found;
  };
  return {
    expected,
    labels: new Map(expected.map((id) => [id, { tag: `T${id}`, name: `Alliance ${id}` }])),
    from: find(from),
    to: find(to),
    nearby: readings,
    complete: completeOf(readings, expected),
    history: historyOf(readings),
  };
}

export const between = (
  readings: readonly KillsReading[],
  expected: readonly number[],
  from: string,
  to: string,
) => killsBetween(inputOf(readings, expected, from, to));

type Figures = [status: string | boolean, gain: number | null, most: number | null, place: unknown];
/** What the reference code says about one range, by uid and by alliance id. */
export interface ReferenceAnswer {
  comparable: boolean;
  known: number;
  members: Record<string, Figures>;
  alliances: Record<string, Figures>;
  own: Record<string, Record<string, unknown>>;
}

/** One invented case. Made by the review's reference code with the rules decided on 2026-11-28 added. */
export interface ReferenceCase {
  name?: string;
  unions: number[];
  rows: [unionId: number, reading: number, at: number, members: [number, number | null][]][];
  from: number;
  to: number;
  final: ReferenceAnswer;
}

export const referenceCases = (path: string): ReferenceCase[] =>
  readFileSync(path, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as ReferenceCase);

/** A result in the reference's shape. */
export function asReference(result: KillsResult): ReferenceAnswer {
  const own = (id: number, read: boolean) =>
    read
      ? Object.fromEntries(
          ownMembers(result, id).members.flatMap((m) => (m.place ? [[m.uid, [...m.place]]] : [])),
        )
      : {};
  return {
    comparable: result.comparable,
    known: result.server.gain ?? 0,
    members: Object.fromEntries(
      result.members.map((m) => [m.uid, [m.status, m.gain, m.most, m.place]]),
    ),
    alliances: Object.fromEntries(
      result.alliances.map((a) => [
        a.unionId,
        [a.nearby === null, a.gain, a.nearby === null ? a.most : null, a.place],
      ]),
    ),
    own: Object.fromEntries(
      result.alliances.map((a) => [a.unionId, own(a.unionId, a.nearby === null)]),
    ),
  };
}

/** `lib/kills.ts`'s answer to a generated case. */
export function answerTo(c: ReferenceCase): KillsResult {
  const last = Math.max(c.to, ...c.rows.map(([, r]) => r));
  const readings = Array.from({ length: last + 1 }, (_, i) =>
    reading(
      slot(i),
      c.rows.filter(([, r]) => r === i).map(([id, , at, members]) => row(id, at / MIN, members)),
    ),
  );
  return between(readings, c.unions, slot(c.from), slot(c.to));
}
