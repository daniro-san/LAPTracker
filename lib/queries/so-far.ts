// What the pages read while an event has no End (issue 931): each alliance's latest usable sample with its
// members. Member fields: uid, name, power and kills only; raw_json, avatar_url and a sample's map-place
// arrays are never selected.
import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import type { Db } from "../db";
import { allianceSnapshots, snapshots } from "../schema";
import type { getAllianceDetail, MemberRow } from "./alliances";
import { betweenPairs } from "./events";
import { numbers } from "./history-readings";
import { betweenMembers, memberGap, type BetweenMembers } from "./windows";

export interface LatestSample {
  id: number;
  unionId: number;
  tag: string | null;
  name: string | null;
  badgeId: number | null;
  memberCount: number | null;
  capacity: number | null;
  totalPower: number | null;
  totalKills: number | null;
  /** The sample's slot and the event window it is in (D160). */
  at: Date;
  window: number;
  members: { uid: number; name: string; power: number | null; kills: number | null }[];
}

/** One sample row per alliance (fresh, read, from a finished sample): its newest, or with `only` that
 * alliance's at `only.at`. Only the rows returned have their member arrays read. */
export async function latestSamples(
  db: Db,
  eventId: number,
  only?: { unionId: number; at: Date },
): Promise<LatestSample[]> {
  const newest = await db
    .selectDistinctOn([allianceSnapshots.unionId], {
      id: allianceSnapshots.id,
      unionId: allianceSnapshots.unionId,
      tag: allianceSnapshots.tag,
      name: allianceSnapshots.name,
      badgeId: allianceSnapshots.badgeId,
      memberCount: allianceSnapshots.memberCount,
      capacity: allianceSnapshots.capacity,
      totalPower: allianceSnapshots.totalPower,
      totalKills: allianceSnapshots.totalKills,
      at: snapshots.slotAt,
      window: snapshots.windowN,
    })
    .from(allianceSnapshots)
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .where(
      and(
        eq(snapshots.eventId, eventId),
        eq(snapshots.phase, "sample"),
        ne(snapshots.status, "running"),
        eq(allianceSnapshots.isFresh, true),
        isNull(allianceSnapshots.error),
        only && and(eq(allianceSnapshots.unionId, only.unionId), eq(snapshots.slotAt, only.at)),
      ),
    )
    .orderBy(allianceSnapshots.unionId, desc(snapshots.slotAt));
  if (newest.length === 0) return [];
  const arrays = await db
    .select({
      id: allianceSnapshots.id,
      uids: allianceSnapshots.memberUids,
      names: allianceSnapshots.memberNames,
      // As text: Drizzle reads a null bigint element as 0, and a null stays null (D15).
      power: sql<(string | null)[] | null>`${allianceSnapshots.memberPower}::text[]`,
      kills: sql<(string | null)[] | null>`${allianceSnapshots.memberKills}::text[]`,
    })
    .from(allianceSnapshots)
    .where(
      inArray(
        allianceSnapshots.id,
        newest.map((r) => r.id),
      ),
    );
  const byId = new Map(arrays.map((a) => [a.id, a]));
  return newest.map((r) => {
    const row = byId.get(r.id);
    const [power, kills] = [numbers(row?.power ?? null), numbers(row?.kills ?? null)];
    const members = (row?.uids ?? []).map((uid, i) => ({
      uid,
      name: row?.names?.[i] || String(uid),
      power: power[i] ?? null,
      kills: kills[i] ?? null,
    }));
    return { ...r, at: r.at as Date, members };
  });
}

/** The members of the event's Befores and Afters between its windows (D160), for a reading in a window up
 * to `last`: call it with the reading's own window. */
export async function gapsBefore(
  db: Db,
  eventId: number,
  last: number,
): Promise<(window: number) => BetweenMembers[]> {
  if (last <= 1) return () => [];
  const rows = await db
    .select({
      id: snapshots.id,
      phase: snapshots.phase,
      window: snapshots.windowN,
      between: snapshots.betweenWindows,
    })
    .from(snapshots)
    .where(and(eq(snapshots.eventId, eventId), eq(snapshots.betweenWindows, true)));
  const slots = await betweenMembers(db, betweenPairs(rows, 1, last).flat());
  return (window) => slots.slice(0, 2 * (window - 1));
}

type AllianceDetail = NonNullable<Awaited<ReturnType<typeof getAllianceDetail>>>;

/** An alliance's event page with no End: its latest usable sample stands in for the End. A sample has no
 * level, photo or role, so a member keeps the Start's; one who joined since has none. */
export function withLatest(
  detail: AllianceDetail,
  latest: LatestSample,
  between: readonly BetweenMembers[],
): AllianceDetail {
  const { id, tag, name, memberCount, totalPower, totalKills } = latest;
  const start = new Map(detail.membersBefore.map((m) => [m.uid, m]));
  const membersAfter = latest.members.map((m): MemberRow => {
    const was = start.get(m.uid);
    const photo = { hasAvatar: was?.hasAvatar ?? false, frameId: was?.frameId ?? null };
    return { ...m, lv: was?.lv ?? null, ...photo };
  });
  return {
    ...detail,
    after: {
      ...{ id, tag, name, memberCount, totalPower, totalKills },
      badgeId: latest.badgeId ?? detail.before?.badgeId ?? null,
      capacity: latest.capacity ?? detail.before?.capacity ?? null,
      phase: "after",
      serverRank: null,
      isFresh: true,
      sourceUpdatedAt: latest.at,
      failed: false,
    },
    membersAfter,
    rolesAfter: detail.rolesBefore,
    ...(between.length > 0 && {
      windows: latest.window,
      gaps: new Map(membersAfter.map((m) => [m.uid, memberGap(m.uid, between)])),
    }),
  };
}
