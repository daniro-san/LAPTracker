// Read models for the alliance page (plan Phase 5c, 5e). Served member fields: uid, name, power,
// kills, lv only (§12.1), plus whether a photo exists (never its URL, D22); raw_json is never selected.
import { and, asc, eq, inArray, ne, not } from "drizzle-orm";

import {
  comparable,
  delta,
  leftInWindows,
  rosterDiff,
  seriesDeltas,
  windowedStart,
  type Change,
  type SeriesStep,
} from "../compute";
import type { Db } from "../db";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { allianceEventGains } from "./history-gains";
import { rolesOf, type Role } from "./leadership";
import { type Photo, photoColumns } from "./photo";
import { historyRanks, type Ranks } from "./ranks";
import { chainEvent, phaseColumn, publicEvent, unfinishedEnd } from "./visibility";
import {
  betweenMembers,
  betweenSlots,
  memberGap,
  unknownKills,
  withKnownKills,
  type MemberGap,
} from "./windows";

export interface AllianceRow {
  id: number;
  phase: "before" | "after";
  tag: string | null;
  name: string | null;
  badgeId: number | null;
  memberCount: number | null;
  /** The most members the alliance can hold; null on rows stored before the column existed. */
  capacity: number | null;
  totalPower: number | null;
  totalKills: number | null;
  serverRank: number | null;
  isFresh: boolean;
  sourceUpdatedAt: Date | null;
  failed: boolean;
}

export interface MemberRow extends Photo {
  uid: number;
  name: string;
  power: number | null;
  kills: number | null;
  lv: number | null;
}

const allianceColumns = {
  id: allianceSnapshots.id,
  tag: allianceSnapshots.tag,
  name: allianceSnapshots.name,
  badgeId: allianceSnapshots.badgeId,
  memberCount: allianceSnapshots.memberCount,
  capacity: allianceSnapshots.capacity,
  totalPower: allianceSnapshots.totalPower,
  totalKills: allianceSnapshots.totalKills,
  serverRank: allianceSnapshots.serverRank,
  isFresh: allianceSnapshots.isFresh,
  sourceUpdatedAt: allianceSnapshots.sourceUpdatedAt,
  error: allianceSnapshots.error,
};

const toRow = ({ error, ...row }: Omit<AllianceRow, "failed"> & { error: string | null }) => ({
  ...row,
  failed: error !== null,
});

async function membersOf(db: Db, allianceSnapshotIds: number[]) {
  if (allianceSnapshotIds.length === 0) return [];
  return db
    .select({
      allianceSnapshotId: memberSnapshots.allianceSnapshotId,
      uid: memberSnapshots.uid,
      name: memberSnapshots.name,
      power: memberSnapshots.power,
      kills: memberSnapshots.kills,
      lv: memberSnapshots.lv,
      ...photoColumns,
    })
    .from(memberSnapshots)
    .where(inArray(memberSnapshots.allianceSnapshotId, allianceSnapshotIds));
}

/** One alliance in one event: its before and after rows and both rosters. Null for a test event. With
 * several windows (D160) and an End, `changeFrom` is the Start its change is measured from
 * (`windowedStart`), `windows` how many there are, and `gaps` what changed between them per End member
 * (`memberGap`). */
export async function getAllianceDetail(db: Db, eventId: number, unionId: number) {
  const read = await db
    .select({
      ...allianceColumns,
      snapshotId: allianceSnapshots.snapshotId,
      phase: phaseColumn,
      window: snapshots.windowN,
      between: snapshots.betweenWindows,
    })
    .from(allianceSnapshots)
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(
      and(
        eq(events.id, eventId),
        publicEvent,
        ne(snapshots.phase, "sample"),
        not(unfinishedEnd),
        eq(allianceSnapshots.unionId, unionId),
      ),
    );
  const rows = read.filter((r) => !r.between);
  const windows = rows.find((r) => r.phase === "after")?.window ?? 1;
  if (rows.length === 0) return null;
  const alliances = rows.map(({ window: _, between: __, snapshotId: ___, ...r }) => toRow(r));
  const between = betweenRows(read);
  const fixes = await unknownKills(db, between.length > 0 ? [eventId] : [], unionId);
  const start = alliances.find((a) => a.phase === "before");
  const changeFrom =
    start && between.length > 0
      ? windowedStart(
          start,
          between.map((r) => r && withKnownKills(toRow(r), { ...r, unionId }, fixes)),
        )
      : undefined;
  const ids = alliances.map((a) => a.id);
  const [members, roles] = await Promise.all([membersOf(db, ids), rolesOf(db, ids)]);
  const roleMapOf = (phase: "before" | "after") => {
    const id = alliances.find((a) => a.phase === phase)?.id;
    return (id === undefined ? undefined : roles.get(id)) ?? new Map<number, Role>();
  };
  const rosterOf = (phase: "before" | "after"): MemberRow[] => {
    const id = alliances.find((a) => a.phase === phase)?.id;
    return members
      .filter((m) => m.allianceSnapshotId === id)
      .map(({ allianceSnapshotId: _, ...m }) => m);
  };
  const membersAfter = rosterOf("after");
  return {
    before: start ?? null,
    after: alliances.find((a) => a.phase === "after") ?? null,
    membersBefore: rosterOf("before"),
    membersAfter,
    /** R5 and titled R4 members by uid, as each snapshot's alliance read lists them. */
    rolesBefore: roleMapOf("before"),
    rolesAfter: roleMapOf("after"),
    ...(changeFrom && { changeFrom, windows, gaps: await gapsOf(db, between, membersAfter) }),
  };
}

/** The alliance's rows between windows (D160) as `betweenSlots` orders them; none for a one-window event or
 * one with no End yet. */
function betweenRows<R extends { phase: string; window: number; between: boolean }>(read: R[]) {
  const end = read.find((r) => r.phase === "after" && !r.between);
  const inner = read.filter((r) => r.between).map((r) => ({ ...r, value: r }));
  return betweenSlots(inner, end?.window ?? 1);
}

/** Each member's gap between the windows; a switcher's rows are found in any alliance, as Movers (D53). */
async function gapsOf(
  db: Db,
  between: readonly ({ snapshotId: number } | undefined)[],
  members: readonly MemberRow[],
): Promise<Map<number, MemberGap | null>> {
  const uids = members.map((m) => m.uid);
  const slots = await betweenMembers(
    db,
    between.map((r) => r?.snapshotId ?? null),
    uids,
  );
  return new Map(uids.map((uid) => [uid, memberGap(uid, slots)]));
}

export interface HistoryRow {
  eventId: number;
  eventName: string;
  eventAtUtc: Date;
  /** `before` marks the fallback: the after snapshot is missing or has no data (Phase 5e). */
  reference: "before" | "after";
  /** When the reference row's data was read upstream: the time its figures are from. */
  updatedAt: Date | null;
  tag: string | null;
  name: string | null;
  memberCount: number | null;
  totalPower: number | null;
  totalKills: number | null;
  serverRank: number | null;
  /** Ledger ranks among every tracked alliance's reference row of the event. */
  ledger: Ranks | null;
  isFresh: boolean;
  step: SeriesStep;
  /** Members who joined / left since the previous event's reference; null when either is stale. */
  joined: number | null;
  left: number | null;
  previous: { tag: string | null; name: string | null } | null;
  /** The event has several windows (D160); absent with one. */
  several?: true;
  /** The event's before → after change, with when the before was read and how many of its members left
   * (inside its windows, D160); kills are null when unknown (`Change`). Null unless both rows exist, are fresh and did not fail (INVARIANT freshness.no-stale-delta). */
  inEvent: {
    fromAt: Date | null;
    fromPower: number;
    /** Null on D173's figures (`D173_FIGURES_ON`): a kills gain has no percent. */
    fromKills: number | null;
    power: number;
    kills: number | null;
    members: number | null;
    left: number;
  } | null;
}

const fresh = (row: AllianceRow | undefined) => ({
  isFresh: row !== undefined && row.isFresh && !row.failed,
  totalPower: row?.totalPower ?? null,
  totalKills: row?.totalKills ?? null,
});

/** `rosters`: the rows whose rosters are compared, each window's Before and After in order. */
type Pair = { b: AllianceRow; a: AllianceRow; change: Change; rosters: AllianceRow[] };

/** Each event's before and after rows with their change, when both are usable. `between`: an event's rows
 * between its windows (D160), whose change is then the sum of its windows' changes. */
function inEventPairs(
  rows: { eventId: number; phase: "before" | "after"; row: AllianceRow }[],
  eventIds: number[],
  between: (eventId: number) => (AllianceRow | undefined)[],
): Map<number, Pair> {
  const sideOf = (eventId: number, phase: "before" | "after") =>
    rows.find((r) => r.eventId === eventId && r.phase === phase)?.row;
  return new Map(
    eventIds.flatMap((eventId) => {
      const [b, a] = [sideOf(eventId, "before"), sideOf(eventId, "after")];
      const inner = between(eventId);
      const change = delta(windowedStart(fresh(b), inner.map(fresh)), fresh(a));
      if (!b || !a || !change) return [];
      const rosters = [b, ...inner.flatMap((r) => r ?? []), a];
      return [[eventId, { b, a, change, rosters }] as const];
    }),
  );
}

function inEventOf(
  { b, a, change, rosters }: Pair,
  rosterOf: (id: number) => { uid: number; name: string }[],
): HistoryRow["inEvent"] {
  return {
    fromAt: b.sourceUpdatedAt,
    // delta() gave a change, so both totals are non-null (a stored total always is).
    fromPower: b.totalPower as number,
    fromKills: b.totalKills as number,
    ...change,
    members:
      a.memberCount !== null && b.memberCount !== null ? a.memberCount - b.memberCount : null,
    left: leftInWindows(rosters.map((r) => rosterOf(r.id))),
  };
}

/** The after row, or the before row when after is missing or failed (Phase 5e). */
function pickReferences(
  rows: { eventId: number; phase: "before" | "after"; row: AllianceRow }[],
): Map<number, { reference: "before" | "after"; row: AllianceRow }> {
  const picked = new Map<number, { reference: "before" | "after"; row: AllianceRow }>();
  for (const { eventId, phase, row } of rows) {
    const usable = !row.failed && row.totalPower !== null;
    const current = picked.get(eventId);
    if (usable && (!current || phase === "after")) picked.set(eventId, { reference: phase, row });
  }
  return picked;
}

/** The alliance's Befores and Afters in chain events: the Start and End, and the rows between windows
 * (`between`, D160), in one read. */
const chainRows = (db: Db, unionId: number) =>
  db
    .select({
      ...allianceColumns,
      snapshotId: allianceSnapshots.snapshotId,
      phase: phaseColumn,
      window: snapshots.windowN,
      between: snapshots.betweenWindows,
      eventId: events.id,
      eventName: events.name,
      eventAtUtc: events.eventAtUtc,
    })
    .from(allianceSnapshots)
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(
      and(
        eq(allianceSnapshots.unionId, unionId),
        chainEvent,
        ne(snapshots.phase, "sample"),
        not(unfinishedEnd),
      ),
    )
    .orderBy(asc(events.eventAtUtc));

/** The alliance's reference row per event, oldest first, with deltas vs the previous event. `paused`: D173's
 * kills gains are paused (point 8). */
export async function allianceHistory(
  db: Db,
  unionId: number,
  paused = false,
): Promise<HistoryRow[]> {
  const rows = await historyRows(db, unionId);
  // D173: the kills change inside each event is the alliance's known gain (lib/queries/history-gains.ts).
  const gains = await allianceEventGains(
    db,
    rows.flatMap((r) => (r.inEvent ? [r.eventId] : [])),
    unionId,
    paused,
  );
  if (!gains) return rows;
  return rows.map((r) => ({
    ...r,
    inEvent: r.inEvent && { ...r.inEvent, kills: gains.get(r.eventId) ?? null, fromKills: null },
  }));
}

/** `allianceHistory` on the stored totals. */
async function historyRows(db: Db, unionId: number): Promise<HistoryRow[]> {
  const read = await chainRows(db, unionId);
  const found = read.filter((r) => !r.between);
  const stored = read.filter((r) => r.between);
  const fixes = await unknownKills(db, [...new Set(stored.map((r) => r.eventId))], unionId);
  const inner = stored.map((r) => withKnownKills(r, { ...r, unionId }, fixes));
  const meta = new Map(found.map((r) => [r.eventId, r]));
  const rows = found.map((r) => ({ eventId: r.eventId, phase: r.phase, row: toRow(r) }));
  const picked = pickReferences(rows);
  // D160: an event's rows between windows, up to the window of its End.
  const endWindow = (eventId: number) =>
    found.find((r) => r.eventId === eventId && r.phase === "after")?.window ?? 1;
  const between = (eventId: number) =>
    betweenSlots(
      inner.filter((r) => r.eventId === eventId).map((r) => ({ ...r, value: toRow(r) })),
      endWindow(eventId),
    );
  const pairs = inEventPairs(rows, [...picked.keys()], between);
  const ordered = [...picked].sort(
    ([a], [b]) =>
      (meta.get(a)?.eventAtUtc.getTime() ?? 0) - (meta.get(b)?.eventAtUtc.getTime() ?? 0),
  );
  const [rosters, ranks] = await Promise.all([
    membersOf(db, [
      ...new Set([
        ...ordered.map(([, p]) => p.row.id),
        ...[...pairs.values()].flatMap((p) => p.rosters.map((r) => r.id)),
      ]),
    ]),
    historyRanks(db),
  ]);
  const steps = seriesDeltas(
    ordered.map(([, { row }]) => ({
      isFresh: row.isFresh,
      power: row.totalPower,
      kills: row.totalKills,
      lv: null,
      members: row.memberCount,
      name: row.name,
      tag: row.tag,
      unionId,
    })),
  );
  const ledgerOf = (eventId: number) => ranks.get(eventId)?.get(unionId) ?? null;
  return ordered.flatMap(([eventId, { reference, row }], i) => {
    const event = meta.get(eventId);
    if (!event) return [];
    const prev = i > 0 ? ordered[i - 1] : undefined;
    const rosterOfRow = (id: number) => rosters.filter((m) => m.allianceSnapshotId === id);
    const diff =
      prev && comparable(prev[1].row, row)
        ? rosterDiff(rosterOfRow(prev[1].row.id), rosterOfRow(row.id))
        : null;
    const pair = pairs.get(eventId);
    return [
      {
        eventId,
        eventName: event.eventName,
        eventAtUtc: event.eventAtUtc,
        reference,
        updatedAt: row.sourceUpdatedAt,
        tag: row.tag,
        name: row.name,
        memberCount: row.memberCount,
        totalPower: row.totalPower,
        totalKills: row.totalKills,
        serverRank: row.serverRank,
        ledger: ledgerOf(eventId),
        isFresh: row.isFresh,
        step: steps[i] as SeriesStep,
        joined: diff?.joined.length ?? null,
        left: diff?.left.length ?? null,
        previous: prev ? { tag: prev[1].row.tag, name: prev[1].row.name } : null,
        ...(endWindow(eventId) > 1 && { several: true as const }),
        inEvent: pair ? inEventOf(pair, rosterOfRow) : null,
      },
    ];
  });
}
