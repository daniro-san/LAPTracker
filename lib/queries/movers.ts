// An event's movers (#70): the biggest gains and losses in might and kills, for alliances and for
// members, ranked by compute.topMovers. Member fields served: uid, name, power, kills and the alliance
// they are in (§12.1); raw_json and avatar_url are never selected.
import { and, eq, inArray, isNull } from "drizzle-orm";

import {
  topMovers,
  topRankMovers,
  type Measured,
  type Mover,
  type MoverInput,
  type RankMoverInput,
} from "../compute";
import type { Db } from "../db";
import { ownMembers, topOf, type KillsResult, type OwnList, type Place } from "../kills";
import { topAllianceGains } from "../kills-shown";
import type { Standing } from "../live";
import { allianceSnapshots, memberSnapshots } from "../schema";
import type { Ranks } from "./ranks";
import { gapsBefore, latestSamples } from "./so-far";
import { betweenMembers, memberStart } from "./windows";

/** Alliances per list, as in the Discord message; members per list (owner, 2026-11-05). */
export const ALLIANCE_MOVERS = 3;
export const MEMBER_MOVERS = 5;

export interface MoverLists<R> {
  mightGains: Mover<R>[];
  mightLosses: Mover<R>[];
  killsGains: Mover<R>[];
  /** D173's member Kills list only: why it is empty (`memberKills`). */
  killsWhy?: KillsEmptyWhy;
}

/** Why D173's member Kills list is empty (issue 1161): no member's gain is known with a place, nobody gained
 * any, or too many tie for the top places (`topOf`). */
export type KillsEmptyWhy = "unknown" | "none" | "tied";

export function moverLists<R extends MoverInput>(rows: readonly R[], n: number): MoverLists<R> {
  return {
    mightGains: topMovers(rows, "power", n, "gain"),
    mightLosses: topMovers(rows, "power", n, "loss"),
    killsGains: topMovers(rows, "kills", n, "gain"),
  };
}

interface AllianceSide {
  unionId: number;
  tag: string | null;
  name: string | null;
  badgeId: number | null;
  totalPower: number | null;
  totalKills: number | null;
  isFresh: boolean;
  failed: boolean;
  unshifted?: Measured["unshifted"];
  windowKills?: Measured["windowKills"];
}

export interface AllianceMover extends RankMoverInput {
  unionId: number;
  tag: string | null;
  name: string | null;
  badgeId: number | null;
  /** So far only: the reading the change runs to. */
  at?: Date | null;
}

/** A stale or failed side counts as unusable, as in the Discord movers. */
const measured = (a: AllianceSide): Measured => ({
  isFresh: a.isFresh && !a.failed,
  totalPower: a.totalPower,
  totalKills: a.totalKills,
  ...(a.unshifted && { unshifted: a.unshifted }),
  ...(a.windowKills && { windowKills: a.windowKills }),
});

/** The ledger rank by might on each side; null where the snapshot did not rank the alliance. */
const ledgerOf = (r: Partial<Record<"before" | "after", Ranks>> | undefined) => ({
  before: r?.before?.might ?? null,
  after: r?.after?.might ?? null,
});

export interface AllianceMoverLists extends MoverLists<AllianceMover> {
  /** The biggest climbs and falls by ledger rank by might (D23), top 3 each. */
  rankUp: { row: AllianceMover; move: number }[];
  rankDown: { row: AllianceMover; move: number }[];
}

/** D173 (`D173_FIGURES_ON`): the Kills list is the alliances' known kills gained, by place; `gains` undefined
 * keeps today's. An alliance with a place but no row of its own takes the result's label. */
const killsListOf = (rows: readonly AllianceMover[], gains: KillsResult | null | undefined) =>
  gains === undefined
    ? {}
    : {
        killsGains: topAllianceGains(
          gains,
          ALLIANCE_MOVERS,
          ({ unionId, tag, name }): AllianceMover =>
            rows.find((r) => r.unionId === unionId) ?? {
              unionId,
              tag,
              name,
              badgeId: null,
              before: null,
              after: null,
              ledger: { before: null, after: null },
            },
        ),
      };

/**
 * Alliance movers from the event detail's two snapshot rows and the event's ledger ranks
 * (`eventRanks`); an alliance seen on one side only is out. `gains`: `killsListOf`.
 */
export function allianceMovers(
  before: readonly AllianceSide[],
  after: readonly AllianceSide[],
  ranks: Map<number, Partial<Record<"before" | "after", Ranks>>>,
  gains?: KillsResult | null,
): AllianceMoverLists {
  const was = new Map(before.map((a) => [a.unionId, a]));
  const rows = after.map((a) => {
    const b = was.get(a.unionId);
    return {
      unionId: a.unionId,
      tag: a.tag ?? b?.tag ?? null,
      name: a.name ?? b?.name ?? null,
      badgeId: a.badgeId ?? b?.badgeId ?? null,
      before: b ? measured(b) : null,
      after: measured(a),
      ledger: ledgerOf(ranks.get(a.unionId)),
    };
  });
  return {
    ...moverLists(rows, ALLIANCE_MOVERS),
    ...killsListOf(rows, gains),
    rankUp: topRankMovers(rows, ALLIANCE_MOVERS, "gain"),
    rankDown: topRankMovers(rows, ALLIANCE_MOVERS, "loss"),
  };
}

/**
 * Alliance movers while there is no End, from the standings so far: each alliance's change since Start at its
 * own latest usable reading, the figures the standings show. No rank lists: the End ranks the alliances.
 * `gains`: `killsListOf`.
 */
export function allianceMoversSoFar(
  standings: readonly Standing[],
  labels: ReadonlyMap<
    number,
    Pick<AllianceMover, "tag" | "name" | "badgeId"> & { rank: number | null }
  >,
  gains?: KillsResult | null,
): MoverLists<AllianceMover> {
  const rows = standings.map(({ unionId, at, start, change }): AllianceMover => {
    const { rank = null, ...label } = labels.get(unionId) ?? {
      tag: null,
      name: null,
      badgeId: null,
    };
    return {
      unionId,
      ...label,
      at,
      before: start,
      after: change && {
        isFresh: true,
        totalPower: (start.totalPower ?? 0) + change.power,
        totalKills: change.kills === null ? null : (start.totalKills ?? 0) + change.kills,
      },
      ledger: { before: rank, after: null },
    };
  });
  return { ...moverLists(rows, ALLIANCE_MOVERS), ...killsListOf(rows, gains) };
}

export interface MemberMover extends MoverInput {
  uid: number;
  name: string;
  /** The alliance the member is in after the event: a switcher counts there (owner, 2026-11-05). */
  unionId: number;
  tag: string | null;
  /** So far only: the reading the change runs to, the alliance's latest usable one. */
  at?: Date;
}

/**
 * Member movers between an event's two snapshots, keyed by uid across every tracked alliance; null
 * until both have run. A member read on one side only is not ranked. `unionId` narrows the lists to
 * one alliance's after roster. `between`: the event's rows between windows (D160; the event detail's
 * `between`, or `eventBetweenIds`), required so no caller forgets it; a member's change is then the sum of
 * its windows' changes, and a member missing from one of them is not ranked.
 */
export async function memberMovers(
  db: Db,
  snapshots: readonly { id: number; phase: "before" | "after" }[],
  between: readonly { id: number | null }[] | undefined,
  unionId?: number,
): Promise<MoverLists<MemberMover> | null> {
  const [b, a] = (["before", "after"] as const).map((ph) => snapshots.find((s) => s.phase === ph));
  if (!b || !a) return null;
  const slots = await betweenMembers(
    db,
    (between ?? []).map((s) => s.id),
  );
  const snapshotIds = { before: b.id, after: a.id };
  const rows = await db
    .select({
      snapshotId: allianceSnapshots.snapshotId,
      unionId: allianceSnapshots.unionId,
      tag: allianceSnapshots.tag,
      isFresh: allianceSnapshots.isFresh,
      error: allianceSnapshots.error,
      uid: memberSnapshots.uid,
      name: memberSnapshots.name,
      power: memberSnapshots.power,
      kills: memberSnapshots.kills,
    })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .where(inArray(allianceSnapshots.snapshotId, [snapshotIds.before, snapshotIds.after]));
  const side = (r: (typeof rows)[number]): Measured => ({
    isFresh: r.isFresh && r.error === null,
    totalPower: r.power,
    totalKills: r.kills,
  });
  const before = new Map(
    rows.filter((r) => r.snapshotId === snapshotIds.before).map((r) => [r.uid, r]),
  );
  const members = rows
    .filter((r) => r.snapshotId === snapshotIds.after)
    .filter((r) => unionId === undefined || r.unionId === unionId)
    .sort((x, y) => x.uid - y.uid)
    .map((a) => {
      const b = before.get(a.uid);
      return {
        uid: a.uid,
        name: a.name,
        unionId: a.unionId,
        tag: a.tag,
        before: b ? memberStart(side(b), a.uid, slots) : null,
        after: side(a),
      };
    });
  return moverLists(members, MEMBER_MOVERS);
}

/**
 * Member movers while there is no End (issue 931): the Start against each alliance's newest usable sample,
 * on `memberMovers`' basis. A member two alliances list counts at the newer reading. Each row has its
 * reading's time, because the readings can differ. Null before the first usable sample.
 */
export async function memberMoversSoFar(
  db: Db,
  eventId: number,
  startId: number,
  unionId?: number,
): Promise<MoverLists<MemberMover> | null> {
  const newest = await latestSamples(db, eventId);
  if (newest.length === 0) return null;
  const [gaps, rows] = await Promise.all([
    gapsBefore(db, eventId, Math.max(...newest.map((s) => s.window))),
    db
      .select({
        isFresh: allianceSnapshots.isFresh,
        uid: memberSnapshots.uid,
        power: memberSnapshots.power,
        kills: memberSnapshots.kills,
      })
      .from(memberSnapshots)
      .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
      .where(and(eq(allianceSnapshots.snapshotId, startId), isNull(allianceSnapshots.error))),
  ]);
  const start = new Map(
    rows.map((r) => [
      r.uid,
      { isFresh: r.isFresh, totalPower: r.power, totalKills: r.kills } satisfies Measured,
    ]),
  );
  const members = new Map<number, MemberMover>();
  for (const s of [...newest].sort((x, y) => x.at.getTime() - y.at.getTime()))
    for (const m of s.members) {
      const b = start.get(m.uid);
      members.set(m.uid, {
        uid: m.uid,
        name: m.name,
        unionId: s.unionId,
        tag: s.tag,
        at: s.at,
        before: b ? memberStart(b, m.uid, gaps(s.window)) : null,
        after: { isFresh: true, totalPower: m.power, totalKills: m.kills },
      });
    }
  const listed = [...members.values()]
    .filter((m) => unionId === undefined || m.unionId === unionId)
    .sort((x, y) => x.uid - y.uid);
  return moverLists(listed, MEMBER_MOVERS);
}

/** One member of D173's Kills list: their known gain and place, and whether they changed alliance between the
 * two readings (a personal gain that no alliance total counts). */
export interface MemberKills {
  row: MemberMover;
  place: Place;
  rank: number;
  delta: number;
  base: null;
  switched: boolean;
  /** Issue 920: their might change over the same two readings; null when unknown. */
  might: number | null;
}

/**
 * D173 (`D173_FIGURES_ON`): Biggest changes' member Kills list from one result, by place (`topOf`): across the
 * server, or `unionId`'s own list (`ownMembers`), whose places are among the people `covers` names. No places,
 * so no list, when the readings can't be compared. Each row's alliance is the one listing them at the later
 * reading.
 */
export function memberKills(
  result: KillsResult | null,
  unionId?: number,
): { killsGains: MemberKills[]; covers: OwnList["covers"]; why?: KillsEmptyWhy } {
  const own = result && unionId !== undefined ? ownMembers(result, unionId) : null;
  const tags = new Map(result?.alliances.map((a) => [a.unionId, a.tag]));
  const rows = own?.members ?? result?.members ?? [];
  const killsGains = topOf(rows, MEMBER_MOVERS).flatMap((m) => {
    const home = unionId ?? m.to[0] ?? m.from[0];
    if (!m.place || m.gain === null || home === undefined) return [];
    return [
      {
        row: {
          uid: m.uid,
          name: m.name,
          unionId: home,
          tag: tags.get(home) ?? null,
          before: null,
          after: null,
        },
        place: m.place,
        rank: m.place[0],
        delta: m.gain,
        base: null,
        switched: m.status === "switched",
        might: m.might ?? null,
      },
    ];
  });
  const covers = own ? own.covers : result?.comparable ? "to_list" : null;
  return { killsGains, covers, ...(killsGains.length === 0 && { why: emptyWhy(rows) }) };
}

/** Why no member made the Kills list (`KillsEmptyWhy`). */
function emptyWhy(rows: readonly { gain: number | null; place: Place | null }[]): KillsEmptyWhy {
  const placed = rows.filter((m) => m.place !== null && m.gain !== null);
  if (placed.length === 0) return "unknown";
  return placed.some((m) => (m.gain ?? 0) > 0) ? "tied" : "none";
}

/** The member lists with D173's Kills list (`memberKills`) and, when it is empty, why; undefined `gains` keeps
 * them as they are. */
export function withMemberKills(
  lists: MoverLists<MemberMover> | null,
  gains: KillsResult | null | undefined,
  unionId?: number,
): MoverLists<MemberMover> | null {
  if (gains === undefined) return lists;
  const { killsGains, why } = memberKills(gains, unionId);
  return {
    mightGains: lists?.mightGains ?? [],
    mightLosses: lists?.mightLosses ?? [],
    killsGains,
    ...(why && { killsWhy: why }),
  };
}
