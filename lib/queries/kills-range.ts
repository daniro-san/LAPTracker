// Kills by time (issue: officers' ask of 2026-11-28): members ranked by kills gained between two of an
// event's readings (its Start, a 15-minute sample, its End), for one alliance or for every tracked alliance.
// Fields served: uid, name, kills and the alliance's union id, tag and name. A Start's or End's members are
// their member_snapshots rows; a sample's are its alliance row's member_uids, member_names and member_kills
// arrays (D69). raw_json, avatar_url and a sample's map-place arrays are never selected.
// A range across an event's windows sums each window's change (D160): what changed between the windows (the
// Befores and Afters between them) is taken out, as the event's Movers do.
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { endReadAt, knownKills, rankBy } from "../compute";
import type { Db } from "../db";
import type { SnapshotPhase } from "../repo";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { coverageOf, expectedAlliances, type Coverage } from "./coverage";
import { betweenPairs, severalWindows } from "./events";
import { numbers } from "./history-readings";
import { RANGE_PARAMS } from "./kills-range-params";
import { finishedRun, publicEvent } from "./visibility";

/** One reading the picker offers. `key`: `start`, `end`, or a sample's slot as `2026-11-28T12:00Z`. */
export interface RangeRead {
  key: string;
  /** The snapshot row's id. */
  id: number;
  kind: SnapshotPhase;
  /** A sample's slot; the event's before_at for its Start; for its End, after_at or an early End's own time. */
  at: Date;
  window: number;
  /** With an alliance: it has a fresh row that was read here. Without: at least one alliance has. */
  usable: boolean;
  /** Without an alliance: each of the event's alliances has (`expectedAlliances`). */
  full?: boolean;
  /** The event is configured with several windows; absent with one. */
  several?: true;
}

/** A slot's key in the URL. */
export const slotKey = (at: Date) => `${at.toISOString().slice(0, 16)}Z`;

/** The public event's Start, samples and End in time order, with whether `unionId` (else any alliance) was
 * read at each; a reading still running and the rows between windows are left out. Null for an event that
 * is not public. */
export async function rangeReads(
  db: Db,
  eventId: number,
  unionId?: number,
): Promise<RangeRead[] | null> {
  const [event] = await db
    .select({
      beforeAt: events.beforeAt,
      afterAt: events.afterAt,
      several: severalWindows(eventId),
    })
    .from(events)
    .where(and(eq(events.id, eventId), publicEvent));
  if (!event) return null;
  const expected =
    unionId === undefined ? (await expectedAlliances(db, [eventId])).get(eventId) : undefined;
  const several = event.several ? { several: true as const } : {};
  const rows = await db
    .select({
      id: snapshots.id,
      phase: snapshots.phase,
      slotAt: snapshots.slotAt,
      window: snapshots.windowN,
      startedAt: snapshots.startedAt,
      finishedAt: snapshots.finishedAt,
      // The usable rows' earliest data time, for an End run early (`endReadAt`).
      readAt: sql<
        string | null
      >`min(${allianceSnapshots.sourceUpdatedAt}) filter (where ${allianceSnapshots.isFresh} and ${allianceSnapshots.error} is null)`,
      // Every usable row is of a listed alliance, or the list is not trusted.
      unions: sql<number>`count(distinct ${allianceSnapshots.unionId}) filter (where ${allianceSnapshots.isFresh} and ${allianceSnapshots.error} is null)::int`,
      usable: sql<boolean>`coalesce(bool_or(${allianceSnapshots.isFresh} and ${allianceSnapshots.error} is null), false)`,
    })
    .from(snapshots)
    .leftJoin(
      allianceSnapshots,
      and(
        eq(allianceSnapshots.snapshotId, snapshots.id),
        unionId === undefined ? undefined : eq(allianceSnapshots.unionId, unionId),
      ),
    )
    .where(and(eq(snapshots.eventId, eventId), finishedRun, eq(snapshots.betweenWindows, false)))
    .groupBy(snapshots.id);
  const ORDER: Record<SnapshotPhase, number> = { before: 0, sample: 1, after: 2 };
  return rows
    .map((r) => {
      const at =
        r.phase === "before"
          ? event.beforeAt
          : r.phase === "after"
            ? endReadAt(event.afterAt, r, r.readAt === null ? null : new Date(r.readAt))
            : r.slotAt;
      const key =
        r.phase === "before" ? "start" : r.phase === "after" ? "end" : slotKey(at as Date);
      return {
        key,
        id: r.id,
        kind: r.phase,
        at: at as Date,
        window: r.window,
        usable: r.usable,
        ...(unionId === undefined && { full: r.unions === expected?.length }),
        ...several,
      };
    })
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.at.getTime() - b.at.getTime());
}

const KEY = z.union([
  z.literal("start"),
  z.literal("end"),
  z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/),
]);
const PARAMS = z.object({ [RANGE_PARAMS.from]: KEY, [RANGE_PARAMS.to]: KEY });

/** The event has no End yet: its last reading is not the last one it will have. */
export const isRunning = (reads: readonly RangeRead[]) => reads.at(-1)?.kind !== "after";

/** The reading a range to the End runs to: the End, or while there is none the newest usable reading after
 * the Start (the newest at all when none is usable). */
export const latestRead = (reads: readonly RangeRead[]): RangeRead | undefined =>
  (isRunning(reads) ? reads.findLast((r) => r.kind === "sample" && r.usable) : undefined) ??
  reads.at(-1);

/** The readings a range covers. `toKey`: the later one as the URL keeps it. While the event runs that is
 * `end` for the newest reading, or a slot still ahead, so the same address moves on with each new reading. */
export interface PickedRange {
  from: RangeRead;
  to: RangeRead;
  toKey: string;
}

/** The URL's later reading. `end`: `latestRead`. A slot that was read: that one. A slot that was not (still
 * ahead, missed, or after an early End): the newest usable reading before it. */
function pickTo(reads: readonly RangeRead[], key: string): Omit<PickedRange, "from"> | null {
  const latest = latestRead(reads);
  if (!latest) return null;
  if (key === "end") return { to: latest, toKey: key };
  const exact = reads.find((r) => r.key === key);
  if (exact) return { to: exact, toKey: key };
  const slot = Date.parse(key);
  const to = reads.findLast((r) => r.usable && r.at.getTime() <= slot);
  if (!to) return null;
  const ahead = isRunning(reads) && (reads.at(-1) as RangeRead).at.getTime() < slot;
  return { to, toKey: ahead ? key : to.key };
}

/**
 * The two readings the URL names, from earlier to later; else the first reading and the End, or the newest
 * reading while the event runs. Null with fewer than two readings.
 */
export function pickRange(
  reads: readonly RangeRead[],
  search: Record<string, unknown>,
): PickedRange | null {
  const [first, last] = [reads[0], latestRead(reads)];
  if (!first || !last || first === last) return null;
  const parsed = PARAMS.safeParse(search);
  if (parsed.success) {
    const from = reads.find((r) => r.key === parsed.data[RANGE_PARAMS.from]);
    const picked = pickTo(reads, parsed.data[RANGE_PARAMS.to]);
    if (from && picked && reads.indexOf(from) < reads.indexOf(picked.to))
      return { from, ...picked };
  }
  return { from: first, to: last, toKey: "end" };
}

/**
 * The latest range up to `range`'s end whose two readings have each of the event's alliances, from its own
 * start when that has, else from the nearest such reading before it, else from the first one; null when there
 * is none. The rows between two windows (D160) are not checked here: `killsRange`'s `coverage` is.
 */
export function completeRange(
  reads: readonly RangeRead[],
  range: PickedRange,
): Pick<PickedRange, "from" | "to"> | null {
  const full = reads.slice(0, reads.indexOf(range.to) + 1).filter((r) => r.full);
  const upTo = reads.slice(0, reads.indexOf(range.from) + 1);
  const from = full.findLast((r) => upTo.includes(r)) ?? full[0];
  const to = full.at(-1);
  return from && to && from !== to ? { from, to } : null;
}

/** The usable reading nearest in time to `target` among `candidates`; the earlier one on a tie. */
export function nearestUsable(
  candidates: readonly RangeRead[],
  target: RangeRead,
): RangeRead | null {
  let best: RangeRead | null = null;
  for (const r of candidates) {
    if (!r.usable) continue;
    const d = Math.abs(r.at.getTime() - target.at.getTime());
    if (!best || d < Math.abs(best.at.getTime() - target.at.getTime())) best = r;
  }
  return best;
}

export interface RangedMember {
  uid: number;
  name: string;
  /** The alliance at the later reading: a member who switched counts there (as Movers, D53). */
  unionId: number;
  tag: string | null;
  /** Kills gained in the range. */
  kills: number;
  /** Kills at the later reading; null when unknown there but known in an earlier window. */
  total: number | null;
  place: number;
}

export interface RangeAlliance {
  unionId: number;
  tag: string | null;
  name: string | null;
  /** Its members at the later reading that lists them, else at the earlier one; null when neither does. */
  members: number | null;
}

export interface KillsRange {
  /** Members read in both readings (and between the windows the range spans), most kills first. */
  ranked: RangedMember[];
  /** Members missing from one of those reads, or with no known gain in any window (D15), by name. */
  unpaired: { uid: number; name: string; unionId: number; tag: string | null }[];
  /** The alliances counted. */
  alliances: RangeAlliance[];
  /** The alliances with no usable row at one of the readings, or no row at all: left out, so the totals
   * stay honest. */
  unread: RangeAlliance[];
  /** The server's list: its alliances against the event's (`expectedAlliances`); null for one alliance. */
  coverage: Coverage | null;
  /** The ranked members' kills gained; null when nobody has a known one in an event with several windows. */
  total: number | null;
  /** How many of the event's windows the range touches; above 1, the time between them is not counted. */
  windows: number;
}

interface Side {
  usable: boolean;
  tag: string | null;
  name: string | null;
  /** Kills by uid, with the member's name. */
  members: Map<number, { name: string; kills: number | null }>;
}

/** Each alliance row of these snapshots, keyed `snapshotId:unionId`, with its members' names and kills. */
async function sides(
  db: Db,
  reads: readonly { id: number; kind: SnapshotPhase }[],
  unionId: number | undefined,
): Promise<Map<string, Side>> {
  const ids = (sample: boolean) =>
    reads.filter((r) => (r.kind === "sample") === sample).map((r) => r.id);
  const byUnion = unionId === undefined ? undefined : eq(allianceSnapshots.unionId, unionId);
  const head = {
    snapshotId: allianceSnapshots.snapshotId,
    unionId: allianceSnapshots.unionId,
    tag: allianceSnapshots.tag,
    name: allianceSnapshots.name,
    usable: sql<boolean>`${allianceSnapshots.isFresh} and ${allianceSnapshots.error} is null`,
  };
  const [phaseIds, sampleIds] = [ids(false), ids(true)];
  const [heads, members, samples] = await Promise.all([
    phaseIds.length
      ? db
          .select(head)
          .from(allianceSnapshots)
          .where(and(inArray(allianceSnapshots.snapshotId, phaseIds), byUnion))
      : [],
    phaseIds.length
      ? db
          .select({
            snapshotId: allianceSnapshots.snapshotId,
            unionId: allianceSnapshots.unionId,
            uid: memberSnapshots.uid,
            name: memberSnapshots.name,
            kills: memberSnapshots.kills,
          })
          .from(memberSnapshots)
          .innerJoin(
            allianceSnapshots,
            eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId),
          )
          .where(
            and(
              inArray(allianceSnapshots.snapshotId, phaseIds),
              isNull(allianceSnapshots.error),
              byUnion,
            ),
          )
      : [],
    sampleIds.length
      ? db
          .select({
            ...head,
            uids: allianceSnapshots.memberUids,
            names: allianceSnapshots.memberNames,
            // As text: Drizzle reads a null bigint element as 0, and a null stays null (D15).
            kills: sql<(string | null)[] | null>`${allianceSnapshots.memberKills}::text[]`,
          })
          .from(allianceSnapshots)
          .where(and(inArray(allianceSnapshots.snapshotId, sampleIds), byUnion))
      : [],
  ]);
  const out = new Map<string, Side>();
  const keyOf = (r: { snapshotId: number; unionId: number }) => `${r.snapshotId}:${r.unionId}`;
  for (const h of heads) out.set(keyOf(h), { ...h, members: new Map() });
  for (const m of members) out.get(keyOf(m))?.members.set(m.uid, { name: m.name, kills: m.kills });
  for (const s of samples) {
    const kills = numbers(s.kills);
    const list = new Map(
      (s.uids ?? []).map((uid, i) => [uid, { name: s.names?.[i] ?? "", kills: kills[i] ?? null }]),
    );
    out.set(keyOf(s), { usable: s.usable, tag: s.tag, name: s.name, members: list });
  }
  return out;
}

/** The rows between windows `from` and `to` of the event, paired by `betweenPairs` (D160). */
export async function betweenIds(db: Db, eventId: number, from: number, to: number) {
  if (from >= to) return [];
  // No status filter, as `eventBetweenIds` (Movers) reads them: Movers' rule wins, so Start to End here
  // matches Movers. A row still running holds only the alliances already read; one it lacks is unread.
  const rows = await db
    .select({
      id: snapshots.id,
      phase: snapshots.phase,
      window: snapshots.windowN,
      between: snapshots.betweenWindows,
    })
    .from(snapshots)
    .where(and(eq(snapshots.eventId, eventId), eq(snapshots.betweenWindows, true)));
  return betweenPairs(rows, from, to);
}

type Seen = { name: string; kills: number | null; union: RangeAlliance };
/** Kills by uid in one row between windows. */
type GapKills = Map<number, number | null>;

const labelOf = (union: number, sides: readonly (Side | undefined)[]): RangeAlliance => {
  const known = sides.filter((s) => s !== undefined).reverse();
  return {
    unionId: union,
    tag: known.find((s) => s.tag !== null)?.tag ?? null,
    name: known.find((s) => s.name !== null)?.name ?? null,
    // A failed read lists nobody: its count is unknown, not 0 (D75).
    members: known.find((s) => s.members.size > 0)?.members.size ?? null,
  };
};

const put = (into: Map<number, Seen>, side: Side, union: RangeAlliance) => {
  for (const [uid, m] of side.members) into.set(uid, { ...m, union });
};

/** The alliances read at both readings (and between the windows) and those that were not, with the counted
 * alliances' members by uid: a member who switched between the readings is matched by uid (§3.8) and
 * counts in the later reading's alliance (D53). `expected`: the event's alliances, which may have no row. */
function split(
  rows: Map<string, Side>,
  expected: readonly number[],
  from: number,
  to: number,
  pairs: (number | null)[][],
) {
  const sideOf = (snapshotId: number | null | undefined, union: number) =>
    snapshotId == null ? undefined : rows.get(`${snapshotId}:${union}`);
  const read = [...rows.keys()].map((k) => Number(k.split(":")[1]));
  const unions = [...new Set([...read, ...expected])].sort((a, b) => a - b);
  const alliances: RangeAlliance[] = [];
  const unread: RangeAlliance[] = [];
  const [was, now] = [new Map<number, Seen>(), new Map<number, Seen>()];
  const gapMaps: [GapKills, GapKills][] = pairs.map(() => [new Map(), new Map()]);
  for (const union of unions) {
    const [a, b] = [sideOf(from, union), sideOf(to, union)];
    const gaps = pairs.map((pair) => pair.map((id) => sideOf(id, union)));
    const label = labelOf(union, [a, b]);
    if (!a || !b || ![a, b, ...gaps.flat()].every((x) => x?.usable)) {
      unread.push(label);
      continue;
    }
    alliances.push(label);
    put(was, a, label);
    put(now, b, label);
    gaps.forEach((pair, k) =>
      pair.forEach((side, j) => {
        for (const [uid, m] of side?.members ?? []) gapMaps[k]?.[j]?.set(uid, m.kills);
      }),
    );
  }
  return { alliances, unread, was, now, gapMaps };
}

/** A member's kills at the rows between the windows in order, or null when one of them lacks the member. */
function innerKills(gapMaps: readonly [GapKills, GapKills][], uid: number) {
  const kills = gapMaps.flat().map((m) => m.get(uid));
  return kills.includes(undefined) ? null : kills.map((k) => k ?? null);
}

/** Each member's kills gained, from `was` to `now`, window by window (D160, `knownKills`); a member missing
 * from one of those reads, or with no known gain, is unpaired. */
function gainsOf(was: Map<number, Seen>, now: Map<number, Seen>, gapMaps: [GapKills, GapKills][]) {
  const gains: Omit<RangedMember, "place">[] = [];
  const unpaired: KillsRange["unpaired"] = [];
  for (const uid of new Set([...was.keys(), ...now.keys()])) {
    const [w, n] = [was.get(uid), now.get(uid)];
    const seen = (n ?? w) as Seen;
    const row = {
      uid,
      name: seen.name || String(uid),
      unionId: seen.union.unionId,
      tag: seen.union.tag,
    };
    const inner = innerKills(gapMaps, uid);
    const kills = w && n && inner ? knownKills([w.kills, ...inner, n.kills]) : null;
    if (kills === null) unpaired.push(row);
    else gains.push({ ...row, kills, total: n?.kills ?? null });
  }
  return { gains, unpaired };
}

/**
 * Kills gained from `from` to `to` per member of `unionId`, or of every alliance read at both when omitted.
 * Reads the two readings' rows (and, across windows, the rows between them) of that alliance or of the
 * event's alliances: bounded by the event's tracked alliances. An alliance with no usable row at one of them
 * is in `unread`, and its members are not counted.
 */
export async function killsRange(
  db: Db,
  eventId: number,
  from: Pick<RangeRead, "id" | "kind" | "window" | "several">,
  to: Pick<RangeRead, "id" | "kind" | "window">,
  unionId?: number,
): Promise<KillsRange> {
  const pairs = await betweenIds(db, eventId, from.window, to.window);
  const between = pairs
    .flat()
    .flatMap((id) => (id === null ? [] : [{ id, kind: "after" as const }]));
  const rows = await sides(db, [from, to, ...between], unionId);
  const expected =
    unionId === undefined
      ? ((await expectedAlliances(db, [eventId])).get(eventId) ?? null)
      : undefined;
  const { alliances, unread, was, now, gapMaps } = split(
    rows,
    expected ?? [],
    from.id,
    to.id,
    pairs,
  );
  const { gains, unpaired } = gainsOf(was, now, gapMaps);
  const places = rankBy(gains.map((g) => [g.uid, g.kills] as const));
  const ranked = gains
    .map((g) => ({ ...g, place: places.get(g.uid) ?? 0 }))
    .sort((x, y) => x.place - y.place || x.name.localeCompare(y.name) || x.uid - y.uid);
  return {
    ranked,
    unpaired: unpaired.sort((x, y) => x.name.localeCompare(y.name) || x.uid - y.uid),
    alliances,
    unread,
    coverage:
      expected === undefined
        ? null
        : coverageOf(
            expected,
            alliances.map((a) => a.unionId),
          ),
    total: from.several && ranked.length === 0 ? null : ranked.reduce((s, m) => s + m.kills, 0),
    windows: to.window - from.window + 1,
  };
}

/** Members per page of the server-wide list. */
export const RANGE_PAGE = 50;

/** One page of `ranked` after a name search (case-insensitive, any part of the name); `page` from 1, clamped
 * to the pages there are. Places stay the whole list's. */
export function rangePage(ranked: readonly RangedMember[], q: string, page: number) {
  const needle = q.trim().toLocaleLowerCase();
  const matches = needle
    ? ranked.filter((m) => m.name.toLocaleLowerCase().includes(needle))
    : ranked;
  const pages = Math.max(1, Math.ceil(matches.length / RANGE_PAGE));
  const n = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return {
    rows: matches.slice((n - 1) * RANGE_PAGE, n * RANGE_PAGE),
    matches: matches.length,
    page: n,
    pages,
  };
}
