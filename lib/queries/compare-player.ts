// Event vs event for one player (issue 199, D57): the player in two public events, each read in the
// alliance that held them then. Member fields served: uid, name, power, kills (§12.1) and whether a
// photo exists (never its URL, D22); raw_json and avatar_url are never selected.
import { and, desc, eq, inArray } from "drizzle-orm";

import { delta, pickRosterRow, windowedStart, type Change, type Measured } from "../compute";
import type { Db } from "../db";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";
import { comparePicks, eventOf, sidesOf, usable, type CompareShared, type Detail } from "./compare";
import { compareGains, personGain, withGain } from "./compare-gains";
import { getEventDetail, listEventsAt, type ListedEvent } from "./events";
import { type Photo, photoColumns } from "./photo";
import { peerRank } from "./players";
import { chainEvent } from "./visibility";

/** The player in one event. */
export interface PlayerEventFigures {
  /** The alliance that holds the player at the reference (after, else before), as the player page has it. */
  unionId: number;
  tag: string | null;
  name: string | null;
  badgeId: number | null;
  /** Rank by might inside that alliance's roster at the reference. */
  rank: number | null;
  /** Might at the reference. */
  power: number | null;
  /** The in-event change (compute.delta); null when a side is missing, stale or failed. */
  change: Change | null;
  /** The before values, for the percent; null without a before row. Kills null on D173's figures. */
  opening: { power: number | null; kills: number | null } | null;
  /** D173 (`D173_FIGURES_ON`): the event's two readings list the player in different alliances. */
  switched?: true;
}

interface PlayerRow extends Photo {
  snapshotId: number;
  unionId: number;
  name: string;
  power: number | null;
  kills: number | null;
  rank: number | null;
}

async function rowsOf(db: Db, uid: number, snapshotIds: number[]): Promise<PlayerRow[]> {
  if (snapshotIds.length === 0) return [];
  return db
    .select({
      snapshotId: allianceSnapshots.snapshotId,
      unionId: allianceSnapshots.unionId,
      name: memberSnapshots.name,
      power: memberSnapshots.power,
      kills: memberSnapshots.kills,
      ...photoColumns,
      rank: peerRank(memberSnapshots.power, "power"),
    })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .where(and(eq(memberSnapshots.uid, uid), inArray(allianceSnapshots.snapshotId, snapshotIds)))
    .orderBy(desc(allianceSnapshots.id));
}

/** Whether /players/[uid] exists: the player is in a chain event's roster (a standalone round has none). */
async function hasPlayerPage(db: Db, uid: number) {
  const [row] = await db
    .select({ uid: memberSnapshots.uid })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(and(eq(memberSnapshots.uid, uid), chainEvent))
    .limit(1);
  return row !== undefined;
}

/** The player's before and after rows in one event, and the reference (after, else before). Two rows
 * in one snapshot: compute.pickRosterRow, as the player page picks (rowsOf's order is newest first). */
function phasesOf(detail: Detail, rows: PlayerRow[]) {
  const { before, after, row } = sidesOf(detail);
  const pick = (s: typeof before) =>
    pickRosterRow(
      rows.filter((r) => r.snapshotId === s?.id),
      (r) => usable(row(s, r.unionId)),
    );
  const [mb, ma] = [pick(before), pick(after)];
  return { before, after, row, mb, ma, ref: ma ?? mb };
}

/** D160: the player's rows between the event's windows, each as fresh as its alliance's row there. */
const playerBetween = (detail: Detail, rows: PlayerRow[]): (Measured | undefined)[] =>
  (detail.between ?? []).map((s) => {
    const m = rows.find((r) => r.snapshotId === s.id);
    if (!m) return undefined;
    const isFresh = usable(s.alliances.find((x) => x.unionId === m.unionId));
    return { isFresh, totalPower: m.power, totalKills: m.kills };
  });

/** The player in one event; null when no roster of that event holds them. A mid-event switch is read
 * across the two alliances, each side's freshness from its own alliance row. */
function playerSide(detail: Detail, rows: PlayerRow[]): PlayerEventFigures | null {
  const { before, after, row, mb, ma, ref } = phasesOf(detail, rows);
  if (!ref) return null;
  const alliance = row(ref === ma ? after : before, ref.unionId);
  const side = (m: PlayerRow, s: typeof before): Measured => ({
    isFresh: usable(row(s, m.unionId)),
    totalPower: m.power,
    totalKills: m.kills,
  });
  // D160: the change is the sum of the windows' changes.
  const between = playerBetween(detail, rows);
  return {
    unionId: ref.unionId,
    tag: alliance?.tag ?? null,
    name: alliance?.name ?? null,
    badgeId: alliance?.badgeId ?? null,
    rank: ref.rank,
    power: ref.power,
    change: mb && ma ? delta(windowedStart(side(mb, before), between), side(ma, after)) : null,
    opening: mb ? { power: mb.power, kills: mb.kills } : null,
  };
}

/** One player in two public events. Null: an id is not a public event, or the uid is in neither. */
export async function comparePlayer(db: Db, aId: number, bId: number, uid: number, paused = false) {
  const [a, b] = await Promise.all([getEventDetail(db, aId), getEventDetail(db, bId)]);
  if (!a || !b) return null;
  const ids = [
    ...[...a.snapshots, ...b.snapshots].map((s) => s.id),
    ...[...(a.between ?? []), ...(b.between ?? [])].flatMap((s) => (s.id === null ? [] : [s.id])),
  ];
  const [rows, hasPage, gainsA, gainsB] = await Promise.all([
    rowsOf(db, uid, ids),
    hasPlayerPage(db, uid),
    compareGains(db, aId, paused),
    compareGains(db, bId, paused),
  ]);
  // D173: the player's own gain in each event, while `D173_FIGURES_ON` is on.
  const onGains = (f: PlayerEventFigures | null, result: typeof gainsA) => {
    if (!f || result === undefined) return f;
    const { gain, switched } = personGain(result, uid);
    return withGain(f, gain, switched);
  };
  // Name and photo as the second event has them, else the first.
  const named = phasesOf(b, rows).ref ?? phasesOf(a, rows).ref;
  if (!named) return null;
  return {
    a: eventOf(a),
    b: eventOf(b),
    player: {
      uid,
      name: named.name,
      hasAvatar: named.hasAvatar,
      frameId: named.frameId,
      hasPage,
      a: onGains(playerSide(a, rows), gainsA),
      b: onGains(playerSide(b, rows), gainsB),
    },
  };
}

export type PlayerComparison = NonNullable<Awaited<ReturnType<typeof comparePlayer>>>;

/** The compare page's player view (issue 199): the same picks as the alliance view, then the player. `listed`
 * and `shared` as getComparePage's. */
export async function getComparePlayerPage(
  db: Db,
  ids: { a: number | null; b: number | null; uid: number },
  windowMin: number,
  paused = false,
  listed: () => Promise<ListedEvent[]> = () => listEventsAt(db, new Date(), windowMin),
  shared: CompareShared = (_key, load) => load(db),
) {
  const base = comparePicks(await listed(), ids, windowMin);
  const { a, b } = base;
  if (a === null || b === null || a === b) return { ...base, found: true, comparison: null };
  const { uid } = ids;
  const comparison = await shared([a, b, uid, paused], (own) =>
    comparePlayer(own, a, b, uid, paused),
  );
  return { ...base, found: comparison !== null, comparison };
}
