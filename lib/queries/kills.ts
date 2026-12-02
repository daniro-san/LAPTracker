// The only database reader of kills gained in an event (D173, issue 929). The pages read it only through
// app/_ui/event-gains.ts, the End's Discord message and picture through lib/run-notify.ts, the merge
// simulator's turnout through lib/queries/turnout.ts, kill share's earlier events through
// lib/queries/carried.ts, the histories through lib/queries/history-gains.ts, the KvK matchup through
// lib/queries/kvk.ts, the desk's Last KvKs and a member's own last KvK through lib/private/last-kvks.ts and
// lib/private/me.ts (issues 1031, 1035), and a KvK's part from its own time through app/_ui/kills-context.ts
// (issue 924), only while `D173_FIGURES_ON` (lib/kills-switch.ts) is on.
// Each answer comes from one read-only repeatable-read transaction, so all of its rows are of one state.
// lib/kills.ts decides every status, figure, place and order; SQL only picks rows and, in `killsTotals`, adds
// the members whose values have nothing unusual. Fields served: uid, public name, the alliance's id, tag, name
// and stored total kills, kills, might (each member's change, issue 920), and the tracker's times. raw_json
// and the map-place arrays are never read.
import { sql } from "drizzle-orm";

import type { Db } from "../db";
import {
  completeKeys,
  gainsWithin,
  killsBetween,
  listedTimes,
  playerTimeline,
  serverGain,
  type KillsAlliance,
  type KillsHistory,
  type KillsInput,
  type KillsMember,
  type KillsReading,
  type KillsResult,
  type KillsRow,
  type Place,
  type PlayerStep,
} from "../kills";
import { packKills, unpackKills } from "../kills-pack";
import type { PublicCache } from "../public-cache";
import type { SnapshotPhase } from "../repo";
import {
  listings,
  readOrdinary,
  readHistory,
  readIndex,
  readMembers,
  type Found,
  type Head,
  type Index,
  type Listed,
  type Tx,
} from "./kills-rows";

/** One finished reading, in time order in `KillsReadings`. */
export interface KillsReadingInfo {
  key: string;
  kind: SnapshotPhase;
  window: number;
  /** A sample's slot, epoch ms. */
  slotAt: number | null;
  /** The earliest and latest tracker time; null with no usable row. */
  at: Place | null;
  /** The expected alliances with a usable row. */
  usable: readonly number[];
}

export interface KillsReadings {
  expected: readonly number[];
  readings: readonly KillsReadingInfo[];
  complete: readonly string[];
  /** What `end` means now: the newest started window's After, else its newest sample; null: no figure yet. */
  end: string | null;
  /** That window's After has finished without a usable row: it is not final. */
  endFailed: boolean;
  /** Readings that have started and not finished, running or abandoned. */
  unfinished: readonly string[];
  /** Each window's planned After, epoch ms; an event with no stored window is one, with the event's time.
   * Null for a manual round: it has no planned End (its stored time is when it was created). */
  windows: readonly { window: number; afterAt: number | null }[];
}

const completeIn = (index: Index, readings: readonly Found[]) =>
  completeKeys(index.expected, readings);

/** What `end` means (D173): see `KillsReadings.end`. */
function endOf(readings: readonly Found[]): Pick<KillsReadings, "end" | "endFailed"> {
  const newest = readings.at(-1)?.window;
  const own = readings.filter((r) => r.window === newest);
  const after = own.find((r) => r.kind === "after");
  if (after && after.rows.length > 0) return { end: after.key, endFailed: false };
  const sample = own.findLast((r) => r.kind === "sample" && r.rows.length > 0);
  return { end: sample?.key ?? null, endFailed: after !== undefined };
}

function infoOf(index: Index): KillsReadings {
  return {
    expected: index.expected,
    readings: index.readings.map(({ key, kind, window, slotAt, rows }) => {
      const ats = rows.map((r) => r.at);
      return {
        key,
        kind,
        window,
        slotAt,
        at: ats.length === 0 ? null : [Math.min(...ats), Math.max(...ats)],
        usable: rows.map((r) => r.unionId).sort((a, b) => a - b),
      };
    }),
    complete: completeIn(index, index.readings),
    ...endOf(index.readings),
    unfinished: index.unfinished,
    windows: index.windows,
  };
}

type Ranged = Pick<KillsReadingInfo, "key" | "window">;

/** The stored readings two keys name, when they are one window's and From comes first; else null. */
function rangeOf<T extends Ranged>(
  { readings, end }: { readings: readonly T[]; end: string | null },
  from: string,
  to: string,
): { from: T; to: T } | null {
  const at = (key: string) => readings.findIndex((r) => r.key === (key === "end" ? end : key));
  const [i, j] = [at(from), at(to)];
  const [a, b] = [readings[i], readings[j]];
  return a && b && i < j && a.window === b.window ? { from: a, to: b } : null;
}

const rangeIn = (index: Index, from: string, to: string) =>
  rangeOf({ readings: index.readings, end: endOf(index.readings).end }, from, to);

/** The two readings these stored keys name: `end` is only the End itself, never a sample in its place, and
 * the End is not a reading without a usable row (D173). */
const exactRangeIn = ({ readings }: Index, from: string, to: string) =>
  rangeOf(
    { readings: readings.filter((r) => r.key !== "end" || r.rows.length > 0), end: "end" },
    from,
    to,
  );

/** A reading with the members `membersOf` gives each row. */
export const withMembers = (
  { key, window, rows }: Found,
  membersOf: (row: Head) => KillsRow["members"],
): KillsReading => ({
  key,
  window,
  rows: rows.map(({ id, ...row }) => ({ ...row, members: membersOf({ id, ...row }) })),
});

/** The input of `killsBetween` for two readings, with the rest of their window beside them. */
function inputOf(
  index: Index,
  range: { from: Found; to: Found },
  history: KillsHistory,
  membersOf: (row: Head) => KillsRow["members"],
): KillsInput {
  const own = index.readings.filter((r) => r.window === range.from.window);
  return {
    expected: index.expected,
    labels: index.labels,
    from: withMembers(range.from, membersOf),
    to: withMembers(range.to, membersOf),
    nearby: own.map((r) => withMembers(r, membersOf)),
    complete: completeIn(index, own),
    history,
  };
}

/** The rows whose members a range's figures use: both readings', and a missing alliance's nearby ones. */
function rowsNeeded(index: Index, range: { from: Found; to: Found }): number[] {
  const plan = killsBetween(inputOf(index, range, new Map(), () => []));
  const idOf = (key: string | undefined, unionId: number) =>
    index.readings.find((r) => r.key === key)?.rows.find((row) => row.unionId === unionId)?.id ??
    [];
  const needed = plan.alliances.flatMap(({ unionId, nearby }) => {
    const near = [nearby?.inside, nearby?.around].flatMap((n) => [n?.from, n?.to]);
    // A To row with no newer data too: someone also in it is listed twice.
    return [plan.from, plan.to, ...near].flatMap((key) => idOf(key, unionId));
  });
  return [...new Set(needed)];
}

/** Three selects: the result, and the index and history it came from; null for a range that isn't one. */
async function readResult(
  tx: Tx,
  eventId: number,
  from: string,
  to: string,
  rangeFor: typeof rangeIn = rangeIn,
) {
  const index = await readIndex(tx, eventId);
  const range = index && rangeFor(index, from, to);
  if (!index || !range) return null;
  const members = await readMembers(tx, rowsNeeded(index, range));
  const own = index.readings.filter((r) => r.window === range.from.window);
  const history = (await readHistory(tx, own)).get(range.from.window) ?? new Map();
  const input = inputOf(index, range, history, (row) => members.get(row.id) ?? []);
  return { result: killsBetween(input), own, expected: index.expected };
}

/** INVARIANT kills.one-state (D173): every answer is read in one snapshot of the database. */
export const inOneState = <T>(db: Db, read: (tx: Tx) => Promise<T>): Promise<T> =>
  db.transaction(read, { isolationLevel: "repeatable read", accessMode: "read only" });

/** The public event's finished readings; null when it is not public. One select. */
export const killsReadings = (db: Db, eventId: number): Promise<KillsReadings | null> =>
  inOneState(db, async (tx) => {
    const index = await readIndex(tx, eventId);
    return index && infoOf(index);
  });

/**
 * Kills gained between two readings, for the whole server: one alliance's view filters it. Null when the event
 * is not public, a key names no finished reading, or the two aren't one window's in time order. Three selects.
 */
export const eventKills = (
  db: Db,
  eventId: number,
  from: string,
  to: string,
): Promise<KillsResult | null> =>
  inOneState(db, async (tx) => (await readResult(tx, eventId, from, to))?.result ?? null);

/** `killsReadings` kept once per event (D143): the one entry `cachedEventKills` resolves its keys with. */
export const cachedKillsReadings = (
  cache: PublicCache,
  load: <T>(read: (db: Db) => Promise<T>) => Promise<T>,
  eventId: number,
) => cache.read("kills-readings", [eventId], () => load((db) => killsReadings(db, eventId)));

/**
 * `eventKills` kept once per event and stored range (D143), in its compact form: a bad key makes no entry.
 * The readings can be older than the figures, so `end` is resolved once, from the readings. When a key no
 * longer names the same reading, the answer is null and nothing is kept: a sample is never kept as the End.
 * At most four selects.
 */
export async function cachedEventKills(
  cache: PublicCache,
  load: <T>(read: (db: Db) => Promise<T>) => Promise<T>,
  eventId: number,
  from: string,
  to: string,
): Promise<KillsResult | null> {
  const info = await cachedKillsReadings(cache, load, eventId);
  const range = info && rangeOf(info, from, to);
  if (!range) return null;
  const keys = [range.from.key, range.to.key] as const;
  const packed = await cache.read("kills", [eventId, ...keys], async () => {
    const read = await load((db) =>
      inOneState(db, (tx) => readResult(tx, eventId, ...keys, exactRangeIn)),
    );
    const result = read?.result;
    return result?.from === keys[0] && result.to === keys[1] ? packKills(result) : null;
  });
  return packed && unpackKills(packed);
}

/** A player's figure between two readings, with the range it is for, and their timeline inside it. */
export type PlayerKills = Omit<KillsResult, "alliances" | "members"> & {
  /** Null: not listed at either reading. */
  member: KillsMember | null;
  /** The alliance the rule counts them in for this range: their To list's, else their From list's (issue 974);
   * its `gainers` and `counted` are the turnout the event pages show. Null when not listed. */
  alliance: KillsAlliance | null;
  /** Their Start list's alliance, which differs from `alliance` for someone who moved during the range. */
  startAlliance: KillsAlliance | null;
  /** The tracker times of the rows that list them (`listedTimes`): their gain's and their might change's. */
  times: { fromAt: number | null; toAt: number | null };
  steps: PlayerStep[];
};

const headOf = ({ alliances: _, members: __, ...head }: KillsResult) => head;

/** One player's timeline in a window, from their listings by row: their steps between any two readings. */
function timelineOf(
  { own, expected }: { own: readonly Found[]; expected: readonly number[] },
  uid: number,
  listed: readonly Listed[],
): (range: { from: string; to: string }) => PlayerStep[] {
  const byRow = groupListed(listed);
  const keys = own.map((r) => r.key);
  const stepsIn = playerTimeline({
    uid,
    expected,
    readings: own.map((r) =>
      withMembers(r, (row) => (byRow.get(row.id) ?? []).map((kills) => ({ uid, name: "", kills }))),
    ),
  });
  return ({ from, to }) => stepsIn(keys.slice(keys.indexOf(from), keys.indexOf(to) + 1));
}

function groupListed(listed: readonly Listed[]): Map<number, (number | null)[]> {
  const byRow = new Map<number, (number | null)[]>();
  for (const [id, kills] of listed) byRow.set(id, [...(byRow.get(id) ?? []), kills]);
  return byRow;
}

/** Null as `eventKills`. At most four selects. */
export const playerEventKills = (
  db: Db,
  eventId: number,
  uid: number,
  range: { from: string; to: string },
): Promise<PlayerKills | null> =>
  inOneState(db, async (tx) => {
    const read = await readResult(tx, eventId, range.from, range.to);
    if (!read) return null;
    const { result } = read;
    const ids = read.own.flatMap((r) => r.rows.map((row) => row.id));
    const stored = await tx.execute<{ listed: Listed[] }>(sql`
      select coalesce(json_agg(json_build_array(l.id, l.kills)), '[]'::json) as listed
      from (${listings(ids, uid)}) l`);
    const member = result.members.find((m) => m.uid === uid) ?? null;
    const id = member && (member.to[0] ?? member.from[0]);
    return {
      ...headOf(result),
      member,
      alliance: result.alliances.find((a) => a.unionId === id) ?? null,
      startAlliance: result.alliances.find((a) => a.unionId === member?.from[0]) ?? null,
      times: member ? listedTimes(result, member) : { fromAt: null, toAt: null },
      steps: timelineOf(read, uid, stored.rows[0]?.listed ?? [])(result),
    };
  });

/**
 * A player's steps in each window of the event, from the window's first reading to its last, so never across
 * the time between two windows (D173 point 6). Each window is one `playerEventKills`; none for a window with
 * one reading, or whose range is no longer one (a reading being read again).
 */
export async function playerEventSteps(db: Db, eventId: number, uid: number) {
  const info = await killsReadings(db, eventId);
  const steps: PlayerStep[] = [];
  for (const window of new Set(info?.readings.map((r) => r.window))) {
    const keys = (info?.readings ?? []).filter((r) => r.window === window).map((r) => r.key);
    const [from, to] = [keys[0], keys.at(-1)];
    if (from === undefined || to === undefined || from === to) continue;
    steps.push(...((await playerEventKills(db, eventId, uid, { from, to }))?.steps ?? []));
  }
  return steps;
}

/**
 * For the one-off check only (lib/kills-check-run.ts; removed with it): every player of a window, and the
 * timeline `playerEventKills` gives each of them. Two selects for all of them.
 */
export const windowTimelines = (db: Db, eventId: number, window: number) =>
  inOneState(db, async (tx) => {
    const index = await readIndex(tx, eventId);
    if (!index) return null;
    const own = index.readings.filter((r) => r.window === window);
    const ids = own.flatMap((r) => r.rows.map((row) => row.id));
    const { rows } = await tx.execute<{ uid: string; listed: Listed[] }>(sql`
      select l.uid, json_agg(json_build_array(l.id, l.kills)) as listed
      from (${listings(ids)}) l group by l.uid`);
    const players = new Map(rows.map((r) => [Number(r.uid), r.listed]));
    const read = { own, expected: index.expected };
    return {
      uids: [...players.keys()],
      timelineOf: (uid: number) => timelineOf(read, uid, players.get(uid) ?? []),
    };
  });

/** One range's totals, with no places: alliances by id, not by kills. */
export interface KillsTotals {
  from: string;
  to: string;
  window: number;
  why: KillsResult["why"];
  server: KillsResult["server"];
  alliances: readonly Pick<
    KillsResult["alliances"][number],
    "unionId" | "fromAt" | "toAt" | "gain" | "counted" | "unresolved"
  >[];
}

/** The members of a row that are in their window's history. */
function unusualMembers(histories: ReadonlyMap<number, KillsHistory>, window: number) {
  const out = new Map<string, { uid: number; name: string; kills: number | null }[]>();
  for (const [uid, all] of histories.get(window) ?? [])
    for (const { reading, unionId, kills } of all) {
      const key = `${reading}:${unionId}`;
      out.set(key, [...(out.get(key) ?? []), { uid, name: "", kills }]);
    }
  return out;
}

type Range = NonNullable<ReturnType<typeof rangeIn>>;

/** Whether `range` is inside `outer`: in its window, from its first reading to its last. */
function isInside(index: Index, range: Range, outer: Range) {
  const at = (r: Found) => index.readings.indexOf(r);
  return (
    range.from.window === outer.from.window &&
    at(range.from) >= at(outer.from) &&
    at(range.to) <= at(outer.to)
  );
}

/**
 * Each alliance's `eventKills` totals for several ranges, in the order given, without moving their members out
 * of the database; a range that isn't one is null, and the whole answer when the event is not public. SQL adds
 * the members outside every history. lib/kills.ts does the rest, and says which rows are readings. With
 * `within`, each range inside it counts only the members `within` counts in the same alliance (`gainsWithin`,
 * issue 1124); one outside it, or every one when `within` is no range (two windows), counts all of its own.
 * Three selects.
 */
export const killsTotals = (
  db: Db,
  eventId: number,
  pairs: readonly { from: string; to: string }[],
  within?: { from: string; to: string },
): Promise<(KillsTotals | null)[] | null> =>
  inOneState(db, async (tx) => {
    const index = await readIndex(tx, eventId);
    if (!index) return null;
    const outer = within && rangeIn(index, within.from, within.to);
    const ranges = pairs.map((p) => rangeIn(index, p.from, p.to));
    const inside = ranges.map((r) => Boolean(r && outer && isInside(index, r, outer)));
    const windows = new Set([...ranges, outer].flatMap((r) => r?.from.window ?? []));
    const histories = await readHistory(
      tx,
      index.readings.filter((r) => windows.has(r.window)),
    );
    const between = (range: Range) => {
      const unusual = unusualMembers(histories, range.from.window);
      const membersOf = (key: string) => (row: Head) => unusual.get(`${key}:${row.unionId}`) ?? [];
      return killsBetween({
        expected: index.expected,
        labels: index.labels,
        from: withMembers(range.from, membersOf(range.from.key)),
        to: withMembers(range.to, membersOf(range.to.key)),
        nearby: [],
        complete: [],
        history: histories.get(range.from.window) ?? new Map(),
      });
    };
    const results = ranges.map((range) => range && between(range));
    const kept = outer && between(outer);
    const idAt = (r: Found | undefined, unionId: number) =>
      r?.rows.find((row) => row.unionId === unionId)?.id;
    // With `within`, an alliance's members count only when it was read at both of its readings too.
    const keptRows = (i: number, unionId: number): readonly [number, number] | null | undefined => {
      if (!outer || !kept || !inside[i]) return undefined;
      const a = kept.alliances.find((x) => x.unionId === unionId);
      const [from, to] = [idAt(outer.from, unionId), idAt(outer.to, unionId)];
      const read =
        a && a.fromAt !== null && a.toAt !== null && from !== undefined && to !== undefined;
      return read ? [from, to] : null;
    };
    const rowPairs = results.flatMap((result, i) =>
      (result?.alliances ?? []).flatMap(({ unionId, fromAt, toAt }) => {
        const [from, to] = [idAt(ranges[i]?.from, unionId), idAt(ranges[i]?.to, unionId)];
        const within = keptRows(i, unionId);
        const read = fromAt !== null && toAt !== null && from !== undefined && to !== undefined;
        if (!read || within === null) return [];
        return [{ key: `${i}:${unionId}`, from, to, ...(within && { within }) }];
      }),
    );
    const sums = await readOrdinary(tx, rowPairs, histories);
    const ordinary = new Map(rowPairs.map((p, n) => [p.key, sums.get(n)]));
    return results.map((result, i) => {
      if (!result) return null;
      const figures = kept && inside[i] ? gainsWithin(result, kept) : result.alliances;
      const alliances = figures.map(({ unionId, fromAt, toAt, gain, counted, unresolved }) => {
        const more = ordinary.get(`${i}:${unionId}`);
        return {
          unionId,
          fromAt,
          toAt,
          gain: more ? (gain ?? 0) + more.gain : gain,
          counted: counted + (more?.counted ?? 0),
          unresolved,
        };
      });
      return {
        from: result.from,
        to: result.to,
        window: result.window,
        why: result.why,
        server: serverGain(
          result.why,
          alliances.map((a) => a.gain),
        ),
        alliances: alliances.sort((a, b) => a.unionId - b.unionId),
      };
    });
  });
