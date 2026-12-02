// Event vs event (#177, D57): two events' in-event changes side by side, per alliance and, for one
// alliance, per member. Each event gives, per alliance or member, its in-event change (compute.delta:
// none when a side is missing, stale or failed) and its reference value (after, else before). Member
// fields served: uid, name, power, kills (§12.1); raw_json and avatar_url are never selected.
import { and, eq, inArray } from "drizzle-orm";

import {
  delta,
  leftInWindows,
  rankDelta,
  rosterDiff,
  windowedStart,
  type Change,
  type Measured,
} from "../compute";
import type { Db } from "../db";
import type { KillsResult } from "../kills";
import { allianceSnapshots, memberSnapshots } from "../schema";
import { addable, allianceGain, compareGains, personGain, withGain } from "./compare-gains";
import {
  getEventDetail,
  homeEvent,
  listEventsAt,
  type EventSummary,
  type ListedEvent,
} from "./events";
import { type Photo, photoColumns } from "./photo";
import { eventRanks, type Ranks } from "./ranks";

export type Detail = NonNullable<Awaited<ReturnType<typeof getEventDetail>>>;
type Snapshot = Detail["snapshots"][number];
type Side = Snapshot["alliances"][number];

/** Whether one snapshot side was readable: what the page's freshness mark shows. */
export interface SideState {
  isFresh: boolean;
  failed: boolean;
}

/** One alliance in one event. */
export interface AllianceEventFigures {
  /** The in-event change of might and kills; null when a side is missing, stale or failed. */
  change: Change | null;
  /** The before values, for the percent. */
  opening: { power: number | null; kills: number | null };
  /** Members after − before, with how many left during the event (inside its windows, D160); null without
   * a change. */
  members: { change: number | null; left: number | null };
  /** Ledger rank by might at the after snapshot, and its move from before (null without a change). */
  rank: { n: number | null; move: number | null };
  /** The after row, else the before row, when it holds data. */
  reference: { power: number | null; kills: number | null; members: number | null } | null;
  before: SideState | null;
  after: SideState | null;
  /** The Start row's tracker time, for the late-Start line (issue 1123, lib/late-start.ts); null when unknown. */
  startAt: Date | null;
}

export interface AllianceComparison {
  unionId: number;
  tag: string | null;
  name: string | null;
  badgeId: number | null;
  a: AllianceEventFigures | null;
  b: AllianceEventFigures | null;
  /** Members who joined or left from A's reference roster to B's; null unless both are usable. */
  between: { joined: number; left: number } | null;
}

interface MemberSide {
  power: number | null;
  change: Change | null;
  /** Kills null on D173's figures (`D173_FIGURES_ON`): a gain has no percent. */
  opening: { power: number; kills: number | null } | null;
  /** D173: the event's two readings list the member in different alliances. */
  switched?: true;
}

export interface MemberComparison extends Photo {
  uid: number;
  name: string;
  /** Null: the member is in neither of the alliance's rosters of that event. */
  a: MemberSide | null;
  b: MemberSide | null;
}

interface RosterRow extends Photo {
  snapshotId: number;
  unionId: number;
  uid: number;
  name: string;
  power: number | null;
  kills: number | null;
}

export const usable = (s: Side | undefined) => s !== undefined && !s.failed && s.isFresh;
const measured = (s: Side): Measured => ({
  isFresh: usable(s),
  totalPower: s.totalPower,
  totalKills: s.totalKills,
});

/** The event's two snapshots and each alliance's row in them. */
export function sidesOf(detail: Detail) {
  const before = detail.snapshots.find((s) => s.phase === "before");
  const after = detail.snapshots.find((s) => s.phase === "after");
  const row = (s: Snapshot | undefined, unionId: number) =>
    s?.alliances.find((x) => x.unionId === unionId);
  return { before, after, row };
}

/** The snapshot whose roster is the alliance's reference in this event (Phase 5e). */
function referenceSnapshot(detail: Detail, unionId: number): Snapshot | undefined {
  const { before, after, row } = sidesOf(detail);
  const a = row(after, unionId);
  return a && !a.failed && a.totalPower !== null ? after : before;
}

const uidsOf = (rows: RosterRow[], snapshotId: number | undefined, unionId: number) =>
  rows
    .filter((r) => r.snapshotId === snapshotId && r.unionId === unionId)
    .map((r) => ({ uid: r.uid, name: r.name }));

const stateOf = (s: Side | undefined): SideState | null =>
  s ? { isFresh: s.isFresh, failed: s.failed } : null;

const minus = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b);

/** The usable before and after rows, or null: the pair a change is measured on. `between`: the alliance's
 * rows between the event's windows (D160); the change is then the sum of the windows' changes. */
function changedPair(
  b: Side | undefined,
  a: Side | undefined,
  between: readonly (Side | undefined)[] = [],
) {
  if (!a || !b) return null;
  const from = windowedStart(
    measured(b),
    between.map((s) => s && measured(s)),
  );
  const change = delta(from, measured(a));
  return change ? { b, a, change } : null;
}

/** The ids of the event's rows between windows (D160); none for a one-window event. */
const betweenIdsOf = (detail: Detail) => (detail.between ?? []).map((s) => s.id);

function allianceFigures(
  detail: Detail,
  ranks: Map<number, Partial<Record<"before" | "after", Ranks>>>,
  rosters: RosterRow[],
  unionId: number,
): AllianceEventFigures | null {
  const { before, after, row } = sidesOf(detail);
  const b = row(before, unionId);
  const a = row(after, unionId);
  if (!a && !b) return null;
  const pair = changedPair(
    b,
    a,
    (detail.between ?? []).map((s) => s.alliances.find((x) => x.unionId === unionId)),
  );
  const refRow = row(referenceSnapshot(detail, unionId), unionId);
  const roster = (s: Snapshot | undefined) => uidsOf(rosters, s?.id, unionId);
  return {
    change: pair ? pair.change : null,
    opening: openingOf(b),
    members: pair
      ? {
          change: minus(pair.a.memberCount, pair.b.memberCount),
          left: leftInWindows([
            roster(before),
            ...(detail.between ?? []).map((s) => uidsOf(rosters, s.id ?? undefined, unionId)),
            roster(after),
          ]),
        }
      : { change: null, left: null },
    rank: rankOf(ranks.get(unionId), pair !== null),
    reference: refRow && !refRow.failed ? referenceOf(refRow) : null,
    before: stateOf(b),
    after: stateOf(a),
    startAt: b?.sourceUpdatedAt ?? null,
  };
}

const openingOf = (b: Side | undefined) => ({
  power: b ? b.totalPower : null,
  kills: b ? b.totalKills : null,
});

/** The ledger rank by might at after; it moves only when the event has a change. */
function rankOf(r: Partial<Record<"before" | "after", Ranks>> | undefined, moved: boolean) {
  const after = r?.after?.might ?? null;
  return { n: after, move: moved ? rankDelta(r?.before?.might, after) : null };
}

const referenceOf = (s: Side) => ({
  power: s.totalPower,
  kills: s.totalKills,
  members: s.memberCount,
});

/** Joined and left from A's reference roster to B's, when both reference rows are usable. */
function betweenOf(a: Detail, b: Detail, rosters: RosterRow[], unionId: number) {
  const [sa, sb] = [referenceSnapshot(a, unionId), referenceSnapshot(b, unionId)];
  const rowA = sidesOf(a).row(sa, unionId);
  const rowB = sidesOf(b).row(sb, unionId);
  if (!usable(rowA) || !usable(rowB)) return null;
  const diff = rosterDiff(uidsOf(rosters, sa?.id, unionId), uidsOf(rosters, sb?.id, unionId));
  return { joined: diff.joined.length, left: diff.left.length };
}

/** A member's figures in a roster, as fresh as the alliance's row of that roster. */
const memberMeasured = (m: RosterRow, s: Side | undefined): Measured => ({
  isFresh: usable(s),
  totalPower: m.power,
  totalKills: m.kills,
});

/** D160: a member's rows between the event's windows, each as fresh as the alliance's row in it. */
const memberBetween = (detail: Detail, rosters: RosterRow[], unionId: number, uid: number) =>
  (detail.between ?? []).map((s) => {
    const m = rosters.find((r) => r.snapshotId === s.id && r.unionId === unionId && r.uid === uid);
    return (
      m &&
      memberMeasured(
        m,
        s.alliances.find((x) => x.unionId === unionId),
      )
    );
  });

/** One member's side in one event, read in this alliance's rosters only. */
function memberSide(detail: Detail, rosters: RosterRow[], unionId: number, uid: number) {
  const { before, after, row } = sidesOf(detail);
  const find = (s: Snapshot | undefined) =>
    rosters.find((r) => r.snapshotId === s?.id && r.unionId === unionId && r.uid === uid);
  const [mb, ma] = [find(before), find(after)];
  if (!mb && !ma) return null;
  const both = mb && ma ? { b: mb, a: ma } : null;
  const start = (b: RosterRow) =>
    windowedStart(
      memberMeasured(b, row(before, unionId)),
      memberBetween(detail, rosters, unionId, uid),
    );
  return {
    power: (ma ?? mb)?.power ?? null,
    change: both ? delta(start(both.b), memberMeasured(both.a, row(after, unionId))) : null,
    opening: both ? { power: both.b.power ?? 0, kills: both.b.kills ?? 0 } : null,
  };
}

/** D173's result of each event (`compareGains`); undefined while `D173_FIGURES_ON` is off. */
type Gains = { a: KillsResult | null; b: KillsResult | null } | undefined;

/** A member's side on D173's figures: their own gain in that event. */
const sideOnGains = (
  side: MemberSide | null,
  result: KillsResult | null | undefined,
  uid: number,
) => {
  if (!side || result === undefined) return side;
  const { gain, switched } = personGain(result, uid);
  return withGain(side, gain, switched);
};

function membersOf(a: Detail, b: Detail, rosters: RosterRow[], unionId: number, gains: Gains) {
  // The member's name and photo as the second event's roster has them, else the first's.
  const inB = new Set(b.snapshots.map((s) => s.id));
  const latest = new Map<number, RosterRow>();
  for (const r of rosters) if (!latest.has(r.uid) || inB.has(r.snapshotId)) latest.set(r.uid, r);
  return [...latest.values()]
    .map(({ uid, name, hasAvatar, frameId }): MemberComparison => ({
      uid,
      name,
      hasAvatar,
      frameId,
      a: sideOnGains(memberSide(a, rosters, unionId, uid), gains?.a, uid),
      b: sideOnGains(memberSide(b, rosters, unionId, uid), gains?.b, uid),
    }))
    .sort(
      (x, y) =>
        (y.b?.power ?? y.a?.power ?? -1) - (x.b?.power ?? x.a?.power ?? -1) || x.uid - y.uid,
    );
}

/** Sums over the alliances with a change in BOTH events (owner, 2026-11-08), so A and B cover one set. On D173's
 * figures (`gains`) an event's kills total is hidden when its alliances' times don't allow adding them, `why`
 * says so, and kills have no percent base. */
export function compareTotals(alliances: AllianceComparison[], gains?: Gains) {
  const both = alliances.filter((r) => r.a?.change && r.b?.change);
  // An unknown kills change (several windows, D15) is left out of both events' kills, which are null with none
  // known; `noKills` says how many are, when any.
  const known = both.filter((r) => r.a?.change?.kills != null && r.b?.change?.kills != null);
  const sum = (pick: (f: AllianceEventFigures) => number | null, k: "a" | "b", of = both) =>
    of.reduce((t, r) => t + (pick(r[k] as AllianceEventFigures) ?? 0), 0);
  const hidden = (k: "a" | "b") => gains !== undefined && !addable(gains[k]);
  const side = (k: "a" | "b") => ({
    power: sum((f) => f.change?.power ?? null, k),
    kills:
      !hidden(k) && (known.length > 0 || both.length === 0)
        ? sum((f) => f.change?.kills ?? null, k, known)
        : null,
    members: sum((f) => f.members.change, k),
    openingPower: sum((f) => f.opening.power, k),
    openingKills: gains ? null : sum((f) => f.opening.kills, k, known),
  });
  const noKills = both.length - known.length;
  const why = [...new Set([...(gains?.a?.why ?? []), ...(gains?.b?.why ?? [])])];
  return {
    counted: both.length,
    of: alliances.length,
    ...(noKills > 0 && { noKills }),
    ...(gains && { why }),
    a: side("a"),
    b: side("b"),
  };
}

async function rostersOf(db: Db, snapshotIds: number[], unionId?: number): Promise<RosterRow[]> {
  if (snapshotIds.length === 0) return [];
  const where = inArray(allianceSnapshots.snapshotId, snapshotIds);
  return db
    .select({
      snapshotId: allianceSnapshots.snapshotId,
      unionId: allianceSnapshots.unionId,
      uid: memberSnapshots.uid,
      name: memberSnapshots.name,
      power: memberSnapshots.power,
      kills: memberSnapshots.kills,
      ...photoColumns,
    })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .where(unionId === undefined ? where : and(where, eq(allianceSnapshots.unionId, unionId)));
}

/** An event as the page shows it: its snapshots without their alliance rows. */
export const eventOf = ({ snapshots, between: _, ...e }: Detail) => ({
  ...e,
  snapshots: snapshots.map(({ alliances: _, ...s }) => s),
});

const rankOrder = (r: AllianceComparison) => r.b?.rank.n ?? r.a?.rank.n ?? Infinity;

/** Two public events compared; `unionId` narrows to one alliance and adds its members. Null: an id is
 * not a public event, or the alliance is in neither. */
export async function compareEvents(
  db: Db,
  aId: number,
  bId: number,
  unionId?: number,
  paused = false,
) {
  const [a, b] = await Promise.all([getEventDetail(db, aId), getEventDetail(db, bId)]);
  if (!a || !b) return null;
  const snapshotIds = [
    ...[...a.snapshots, ...b.snapshots].map((s) => s.id),
    ...[...betweenIdsOf(a), ...betweenIdsOf(b)].filter((id) => id !== null),
  ];
  const [ranksA, ranksB, rosters, gainsA, gainsB] = await Promise.all([
    eventRanks(db, aId),
    eventRanks(db, bId),
    rostersOf(db, snapshotIds, unionId),
    compareGains(db, aId, paused),
    compareGains(db, bId, paused),
  ]);
  const gains: Gains =
    gainsA === undefined || gainsB === undefined ? undefined : { a: gainsA, b: gainsB };
  const onGains = (f: AllianceEventFigures | null, k: "a" | "b", u: number) =>
    gains ? allianceGain(f, gains[k], u) : f;
  const ids = new Set(
    [a, b].flatMap((d) => d.snapshots.flatMap((s) => s.alliances.map((x) => x.unionId))),
  );
  const label = (u: number) =>
    [b, a].flatMap((d) => d.snapshots.flatMap((s) => s.alliances)).find((x) => x.unionId === u);
  const alliances = [...ids]
    .filter((u) => unionId === undefined || u === unionId)
    .map((u): AllianceComparison => {
      const l = label(u);
      return {
        unionId: u,
        tag: l?.tag ?? null,
        name: l?.name ?? null,
        badgeId: l?.badgeId ?? null,
        a: onGains(allianceFigures(a, ranksA, rosters, u), "a", u),
        b: onGains(allianceFigures(b, ranksB, rosters, u), "b", u),
        between: betweenOf(a, b, rosters, u),
      };
    })
    .sort((x, y) => rankOrder(x) - rankOrder(y) || x.unionId - y.unionId);
  if (unionId !== undefined && alliances.length === 0) return null;
  return {
    a: eventOf(a),
    b: eventOf(b),
    alliances,
    totals: compareTotals(alliances, gains),
    members: unionId === undefined ? null : membersOf(a, b, rosters, unionId, gains),
  };
}

export type EventComparison = NonNullable<Awaited<ReturnType<typeof compareEvents>>>;

/** An event a viewer can compare: one with a complete or partial snapshot. */
export const comparable = (e: Pick<EventSummary, "snapshots">) =>
  e.snapshots.some((s) => s.status === "complete" || s.status === "partial");

/** Reads shared between requests: the page passes the public cache (D143), under a key of the resolved event
 * ids, the alliance or player, and D173's pause. By default each reads at once. */
export type CompareShared = <T>(
  key: readonly (number | boolean | null)[],
  load: (db: Db) => Promise<T>,
) => Promise<T>;

/** The events the picker can pick, then A and B: B defaults to the home event, A to the newest event
 * with data before B. Shared by the alliance view and the player view (issue 199). `windowMin` is
 * SNAPSHOT_WINDOW_MIN, for `homeEvent`, which runs per request (it depends on `now`). */
export function comparePicks(
  events: ListedEvent[],
  ids: { a: number | null; b: number | null },
  windowMin: number,
) {
  const homeId = homeEvent(events, new Date(), windowMin)?.id ?? null;
  const b = ids.b ?? homeId;
  const bAt = events.find((e) => e.id === b)?.eventAtUtc;
  const older = events.filter((e) => comparable(e) && bAt !== undefined && e.eventAtUtc < bAt);
  const a = ids.a ?? older[0]?.id ?? null;
  /** The picker's options: every comparable event, plus A and B if they were given without data. */
  const choices = events.filter((e) => comparable(e) || e.id === a || e.id === b);
  return { events, homeId, choices, a, b };
}

/**
 * The compare page's data (D57). `comparison` is null when A and B are the same or there is no A;
 * `found` is false when an id given is not a public event (or the alliance is in neither). `listed`: the
 * event list (the page passes the shared one, D143); `shared`: see CompareShared.
 */
export async function getComparePage(
  db: Db,
  ids: { a: number | null; b: number | null; unionId: number | null },
  windowMin: number,
  paused = false,
  listed: () => Promise<ListedEvent[]> = () => listEventsAt(db, new Date(), windowMin),
  shared: CompareShared = (_key, load) => load(db),
) {
  const base = comparePicks(await listed(), ids, windowMin);
  const { a, b } = base;
  if (a === null || b === null || a === b) return { ...base, found: true, comparison: null };
  const { unionId } = ids;
  const comparison = await shared([a, b, unionId, paused], (own) =>
    compareEvents(own, a, b, unionId ?? undefined, paused),
  );
  return { ...base, found: comparison !== null, comparison };
}
