// Who gained kills in an event (#271): per alliance, the members in both its Start and End roster, how
// many of them gained kills and how much of the alliance's kills gained the top 5 made. While the event
// runs (#307) the End is the alliance's latest usable reading. Fields read: the alliance's tag, name and
// badge, and each member's uid and kills; nothing per member is returned.
import { and, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";

import { killsTurnout, knownKills, TURNOUT_MIN_GAINERS, type KillsTurnout } from "../compute";
import type { Db } from "../db";
import { listEventWindows } from "../repo/events";
import { allianceSnapshots, memberSnapshots, snapshots } from "../schema";
import { numbers } from "./history-readings";
import { betweenIds } from "./kills-range";
import { betweenWindows } from "./visibility";
import { betweenMembers, memberGap, type BetweenMembers } from "./windows";

type Kills = { uid: number; kills: number | null };

/**
 * An alliance's figures from its Start roster to a later one. With several event windows (`several`, from the
 * event's configured windows), `between` holds the rows between the windows before that roster. Each
 * member's gain is then `knownKills`. A member with none, or not read fresh in every row between, is not
 * counted (D160; D15, amendment of 2026-11-28). With one window a null counts as 0 (D15).
 */
function turnoutOf(
  start: readonly Kills[],
  end: readonly Kills[],
  between: readonly BetweenMembers[],
  several: boolean,
): KillsTurnout {
  if (!several) return killsTurnout(start, end);
  const was = new Map(start.map((m) => [m.uid, m.kills]));
  const known = end.flatMap(({ uid, kills }) => {
    const from = was.get(uid);
    const gap = memberGap(uid, between);
    const gain = from === undefined || !gap ? null : knownKills([from, ...gap.kills, kills]);
    return gain === null ? [] : [{ uid, kills: gain }];
  });
  return killsTurnout(
    known.map(({ uid }) => ({ uid, kills: 0 })),
    known,
  );
}

/** The counts only: the gainers' uids stay here, out of the shared entry and the page (D143). */
export interface AllianceTurnout extends Omit<KillsTurnout, "gainerUids"> {
  unionId: number;
  tag: string | null;
  name: string | null;
  badgeId: number | null;
  /** So far only: the reading the figures are from, the alliance's latest usable one. */
  at?: Date;
}

export interface TurnoutLists {
  /** The figures are as of each alliance's latest reading: the event has no End yet (#307). */
  soFar?: boolean;
  /** The event has several windows (D160); absent with one. */
  several?: true;
  /** Alliances by the share of their members who gained kills. */
  withKills: AllianceTurnout[];
  /**
   * Alliances that gained kills, by the top 5's share of those kills: first those with at least
   * `TURNOUT_MIN_GAINERS` gainers, then the rest, each part in that order.
   */
  topShare: AllianceTurnout[];
}

/** The counts only: the uids stay here (`AllianceTurnout`). */
const countsOf = ({ gainerUids: _, ...counts }: KillsTurnout) => counts;

/** Biggest figure first; the larger alliance, then the lower id, when two are equal. */
const byFigure =
  (figure: (a: AllianceTurnout) => number) => (p: AllianceTurnout, q: AllianceTurnout) =>
    figure(q) - figure(p) || q.n - p.n || p.unionId - q.unionId;

/** The two lists from the alliances' figures; null when none gained kills. */
function turnoutLists(
  all: AllianceTurnout[],
  soFar: boolean,
  several: boolean,
): TurnoutLists | null {
  if (!all.some((t) => t.gainers > 0)) return null;
  const share = all.filter((t) => t.gained > 0).sort(byFigure((t) => t.top / t.gained));
  const ranked = (t: AllianceTurnout) => t.gainers >= TURNOUT_MIN_GAINERS;
  return {
    soFar,
    ...(several && { several: true }),
    withKills: [...all].sort(byFigure((t) => t.gainers / t.n)),
    topShare: [...share.filter(ranked), ...share.filter((t) => !ranked(t))],
  };
}

/**
 * The two lists for an event's Start and End snapshots; null until both have run, and when no alliance
 * gained kills. An alliance whose Start or End row is stale or failed has no figure (INVARIANT
 * freshness.no-stale-delta), nor has one with no member in both rosters. `between`: the event detail's rows
 * between windows (D160); the kills gained are then the sum of the windows' gains.
 */
export async function memberTurnout(
  db: Db,
  snapshots: readonly { id: number; phase: "before" | "after" }[],
  between: readonly { id: number | null }[] | undefined,
): Promise<TurnoutLists | null> {
  const [b, a] = (["before", "after"] as const).map((ph) => snapshots.find((s) => s.phase === ph));
  if (!b || !a) return null;
  const slots = await betweenMembers(
    db,
    (between ?? []).map((s) => s.id),
  );
  const rows = await db
    .select({
      snapshotId: allianceSnapshots.snapshotId,
      unionId: allianceSnapshots.unionId,
      tag: allianceSnapshots.tag,
      name: allianceSnapshots.name,
      badgeId: allianceSnapshots.badgeId,
      isFresh: allianceSnapshots.isFresh,
      error: allianceSnapshots.error,
      uid: memberSnapshots.uid,
      kills: memberSnapshots.kills,
    })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .where(inArray(allianceSnapshots.snapshotId, [b.id, a.id]));
  const usable = rows.filter((r) => r.isFresh && r.error === null);
  const side = (snapshotId: number, unionId: number) =>
    usable.filter((r) => r.snapshotId === snapshotId && r.unionId === unionId);
  const ends = usable.filter((r) => r.snapshotId === a.id);
  const alliances = [...new Map(ends.map((r) => [r.unionId, r])).values()];
  const all = alliances.flatMap((end) => {
    const [start, now] = [side(b.id, end.unionId), side(a.id, end.unionId)];
    const figures = countsOf(turnoutOf(start, now, slots, slots.length > 0));
    const { unionId, tag, name, badgeId } = end;
    return figures.n === 0 ? [] : [{ ...figures, unionId, tag, name, badgeId }];
  });
  return turnoutLists(all, false, slots.length > 0);
}

/** One row per alliance, in SQL: its newest usable sample or After between windows (D160); a window's After
 * comes after its samples. */
const newestReadings = (db: Db, eventId: number) =>
  db
    .selectDistinctOn([allianceSnapshots.unionId], {
      id: allianceSnapshots.id,
      unionId: allianceSnapshots.unionId,
      tag: allianceSnapshots.tag,
      name: allianceSnapshots.name,
      badgeId: allianceSnapshots.badgeId,
      phase: snapshots.phase,
      window: snapshots.windowN,
      at: snapshots.slotAt,
    })
    .from(allianceSnapshots)
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .where(
      and(
        eq(snapshots.eventId, eventId),
        or(eq(snapshots.phase, "sample"), and(betweenWindows, eq(snapshots.phase, "after"))),
        ne(snapshots.status, "running"),
        eq(allianceSnapshots.isFresh, true),
        isNull(allianceSnapshots.error),
      ),
    )
    .orderBy(
      allianceSnapshots.unionId,
      desc(snapshots.windowN),
      desc(eq(snapshots.phase, "after")),
      desc(snapshots.slotAt),
    );

/**
 * The same lists while the event has no End (#307): each alliance's Start roster against the members of its
 * newest usable (fresh, read) sample or After between windows, less what changed between the windows before
 * it, as `memberTurnout` (D160). Only that one reading's members are read per alliance, never every
 * sample's. Null when no alliance gained kills yet.
 */
export async function memberTurnoutSoFar(
  db: Db,
  eventId: number,
  startId: number,
): Promise<TurnoutLists | null> {
  const newest = await newestReadings(db, eventId);
  if (newest.length === 0) return null;
  const pairs = await betweenIds(db, eventId, 1, Math.max(...newest.map((n) => n.window)));
  const endRows = newest.filter((n) => n.phase === "after").map((n) => n.id);
  const start = and(
    eq(allianceSnapshots.snapshotId, startId),
    eq(allianceSnapshots.isFresh, true),
    isNull(allianceSnapshots.error),
  );
  const [windows, slots, arrays, rosters] = await Promise.all([
    listEventWindows(db, eventId),
    betweenMembers(db, pairs.flat()),
    db
      .select({
        id: allianceSnapshots.id,
        uids: allianceSnapshots.memberUids,
        // As text: Drizzle reads a null bigint element as 0, and a null stays null (D15).
        kills: sql<(string | null)[] | null>`${allianceSnapshots.memberKills}::text[]`,
      })
      .from(allianceSnapshots)
      .where(
        inArray(
          allianceSnapshots.id,
          newest.map((c) => c.id),
        ),
      ),
    db
      .select({
        id: allianceSnapshots.id,
        unionId: allianceSnapshots.unionId,
        uid: memberSnapshots.uid,
        kills: memberSnapshots.kills,
      })
      .from(memberSnapshots)
      .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
      .where(endRows.length > 0 ? or(start, inArray(allianceSnapshots.id, endRows)) : start),
  ]);
  const ends = new Set(endRows);
  const all = newest.flatMap(({ id, unionId, tag, name, badgeId, window, at }) => {
    const row = arrays.find((a) => a.id === id);
    const kills = numbers(row?.kills ?? null);
    const now = ends.has(id)
      ? rosters.filter((r) => r.id === id)
      : (row?.uids ?? []).map((uid, i) => ({ uid, kills: kills[i] ?? null }));
    const was = rosters.filter((r) => r.unionId === unionId && !ends.has(r.id));
    const before = slots.slice(0, 2 * (window - 1));
    const figures = countsOf(turnoutOf(was, now, before, windows.length > 1));
    return figures.n === 0 ? [] : [{ ...figures, unionId, tag, name, badgeId, ...(at && { at }) }];
  });
  return turnoutLists(all, true, windows.length > 1);
}
