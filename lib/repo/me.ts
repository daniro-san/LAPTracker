// A member's own page (issue 487, D142): reads of one player of one alliance or workspace. lib/private passes
// the MeAccess's union id, workspace id and uid (the approved link's), never a request's. raw_json is read
// only for that one member and only for the three daily fields (D127; owner, 2026-11-21, D142), on the last
// two game weeks' rows; no other member's values and no blocked field (x, y, online, last_online_at,
// joined_at, avatar_url) is read.
import { and, desc, eq, gte, isNull, lte, ne, or, sql } from "drizzle-orm";

import type { Db } from "../db";
import {
  allianceSnapshots,
  calendarEntries,
  calendarOccurrences,
  dailyRosters,
  events,
  memberSnapshots,
  rollCallMarks,
  rollCalls,
  rollCallTeam,
  snapshots,
} from "../schema";
import { live } from "./trash";
import { usable } from "./workspace-rosters";

/** How many of the alliance's newest usable rosters are read: the 90-day chart (issue 914) with room for
 * missed days. */
export const OWN_ROWS = 100;

/** One usable roster of the alliance, as it concerns one member. */
export interface OwnDay {
  day: string;
  /** The roster lists the member. */
  listed: boolean;
  /** The member's name in that roster; null when it does not list them. */
  name: string | null;
  power: number | null;
  kills: number | null;
  /** The tracker's time of the roster's data (`source_updated_at`), for the page's "as of" line (issue 914). */
  at: Date | null;
  /** The member's daily fields as sent (D127), on rows from `dailyFrom` that kept raw_json; else null. */
  daily: { active: unknown; daily_honor: unknown; daily_tech: unknown } | null;
}

const num = (v: string | null) => (v === null ? null : Number(v));

/** The alliance's newest OWN_ROWS usable rosters, the oldest first, as they concern `uid`. */
export async function ownDays(
  db: Db,
  unionId: number,
  uid: number,
  dailyFrom: string,
): Promise<OwnDay[]> {
  const i = sql`array_position(${dailyRosters.memberUids}, ${uid}::bigint)`;
  const rows = await db
    .select({
      day: dailyRosters.readDay,
      listed: sql<boolean>`${i} is not null`,
      name: sql<string | null>`(${dailyRosters.memberNames})[${i}]`,
      // As text: Drizzle reads a null bigint element as 0, and a null stays null (D15).
      power: sql<string | null>`((${dailyRosters.memberPower})[${i}])::text`,
      kills: sql<string | null>`((${dailyRosters.memberKills})[${i}])::text`,
      at: dailyRosters.sourceUpdatedAt,
      daily: sql<
        OwnDay["daily"]
      >`case when ${i} is not null and ${dailyRosters.readDay} >= ${dailyFrom} then (select jsonb_build_object('active', m->'active', 'daily_honor', m->'daily_honor', 'daily_tech', m->'daily_tech') from jsonb_array_elements(${dailyRosters.rawJson}->'members') with ordinality e(m, n) where m->>'uid' = ${String(uid)} order by n limit 1) end`,
    })
    .from(dailyRosters)
    .where(usable(unionId))
    .orderBy(desc(dailyRosters.readDay))
    .limit(OWN_ROWS);
  return rows
    .reverse()
    .map((r) => ({ ...r, power: num(r.power), kills: num(r.kills), daily: r.daily ?? null }));
}

/**
 * The member's name in the alliance's newest usable roster, for the board's "you're in this thank-you"
 * (issue 772); null when it does not list them. Only the public name array, no raw_json.
 */
export async function ownName(db: Db, unionId: number, uid: number): Promise<string | null> {
  const [row] = await db
    .select({
      name: sql<
        string | null
      >`(${dailyRosters.memberNames})[array_position(${dailyRosters.memberUids}, ${uid}::bigint)]`,
    })
    .from(dailyRosters)
    .where(usable(unionId))
    .orderBy(desc(dailyRosters.readDay))
    .limit(1);
  return row?.name ?? null;
}

/**
 * The member's might at the Start of each of the alliance's public scheduled events between `since` and
 * `now` that read them, the newest first (about one a week: the caller picks the KvK, #806).
 */
export async function mightBeforeEvents(
  db: Db,
  unionId: number,
  uid: number,
  since: Date,
  now: Date,
): Promise<{ at: Date; power: number }[]> {
  const rows = await db
    .select({ at: events.eventAtUtc, power: memberSnapshots.power })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(
      and(
        eq(memberSnapshots.uid, uid),
        eq(allianceSnapshots.unionId, unionId),
        eq(allianceSnapshots.isFresh, true),
        isNull(allianceSnapshots.error),
        eq(snapshots.phase, "before"),
        // The event's Start, not a later window's Before (D160).
        eq(snapshots.betweenWindows, false),
        eq(events.manual, false),
        eq(events.isTest, false),
        ne(events.visibility, "admin"),
        gte(events.eventAtUtc, since),
        lte(events.eventAtUtc, now),
        sql`${memberSnapshots.power} is not null`,
      ),
    )
    .orderBy(desc(events.eventAtUtc));
  return rows.flatMap((r) => (r.power === null ? [] : [{ at: r.at, power: r.power }]));
}

/** The member's figures in one Before or After of an event (D160: `window` from 1). */
export interface OwnEventRead {
  window: number;
  phase: "before" | "after";
  /** A Before or After between the event's windows, read only to sum the windows' changes. */
  between: boolean;
  /** The alliance's row is fresh and not failed, and lists the member. */
  isFresh: boolean;
  totalPower: number | null;
  /** The alliance row's tracker time (`source_updated_at`), epoch ms; null when the tracker gave none. */
  trackerAt: number | null;
}

/**
 * The member's reads in the alliance's newest public scheduled event between `since` and `now` that `keep`
 * accepts (the caller's KvK test, #806) and whose Start and End rows of the alliance are both fresh and not
 * failed (D159's rule), with the reads between its windows (D160); null when there is none. Only the
 * member's own uid and power, and the alliance row's tracker time; the event's id for D173's kills gained.
 */
export async function ownEventReads(
  db: Db,
  unionId: number,
  uid: number,
  since: Date,
  now: Date,
  keep: (at: Date) => boolean,
): Promise<{ eventId: number; at: Date; reads: OwnEventRead[] } | null> {
  const rows = await db
    .select({
      eventId: events.id,
      at: events.eventAtUtc,
      phase: snapshots.phase,
      window: snapshots.windowN,
      between: snapshots.betweenWindows,
      usable: sql<boolean>`${allianceSnapshots.isFresh} and ${allianceSnapshots.error} is null`,
      listed: sql<boolean>`${memberSnapshots.uid} is not null`,
      power: memberSnapshots.power,
      trackerAt: allianceSnapshots.sourceUpdatedAt,
    })
    .from(allianceSnapshots)
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .leftJoin(
      memberSnapshots,
      and(
        eq(memberSnapshots.allianceSnapshotId, allianceSnapshots.id),
        eq(memberSnapshots.uid, uid),
      ),
    )
    .where(
      and(
        eq(allianceSnapshots.unionId, unionId),
        ne(snapshots.phase, "sample"),
        eq(events.manual, false),
        eq(events.isTest, false),
        ne(events.visibility, "admin"),
        gte(events.eventAtUtc, since),
        lte(events.eventAtUtc, now),
      ),
    )
    .orderBy(desc(events.eventAtUtc));
  const ids = [...new Set(rows.map((r) => r.eventId))];
  for (const id of ids) {
    const own = rows.filter((r) => r.eventId === id);
    const edge = (phase: string) => own.find((r) => r.phase === phase && !r.between);
    if (!own[0] || !keep(own[0].at) || !edge("before")?.usable || !edge("after")?.usable) continue;
    return {
      eventId: id,
      at: own[0]?.at ?? now,
      reads: own.map((r) => ({
        window: r.window,
        phase: r.phase === "after" ? "after" : "before",
        between: r.between,
        isFresh: r.usable && r.listed,
        totalPower: r.power,
        trackerAt: r.trackerAt?.getTime() ?? null,
      })),
    };
  }
  return null;
}

/** The member's Elixir Scramble team (A or B) in the week starting `week`, or null. */
export async function ownTeam(
  db: Db,
  workspaceId: number,
  uid: number,
  week: string,
): Promise<string | null> {
  const [row] = await db
    .select({ variant: rollCalls.variant })
    .from(rollCallTeam)
    .innerJoin(rollCalls, eq(rollCalls.id, rollCallTeam.rollCallId))
    .where(
      and(
        eq(rollCalls.workspaceId, workspaceId),
        eq(rollCalls.kind, "elixir"),
        eq(rollCalls.week, week),
        isNull(rollCalls.deletedAt),
        eq(rollCallTeam.uid, uid),
      ),
    )
    .limit(1);
  return row?.variant ?? null;
}

/** The member's Alliance Caravan seats and standby (issue 1059) in the week starting `week`: the day, its time
 * and the seat. A moved occurrence has its own day and time; otherwise the planned entry's. */
/** A standby list (jsonb) that holds `uid`. */
const onStandby = (standby: typeof calendarOccurrences.standby, uid: number) =>
  sql<boolean>`${standby} @> ${JSON.stringify([{ uid }])}::jsonb`;

export async function ownSeats(db: Db, workspaceId: number, uid: number, week: string) {
  const o = calendarOccurrences;
  return db
    .select({
      movedTo: o.day,
      planned: calendarEntries.day,
      minute: sql<number | null>`coalesce(${o.minute}, ${calendarEntries.minute})`,
      coach: sql<boolean>`${o.coachUid} = ${uid}`,
      second: sql<string | null>`case when ${o.secondUid} = ${uid} then ${o.secondKind} end`,
    })
    .from(o)
    .innerJoin(calendarEntries, eq(calendarEntries.id, o.entryId))
    .where(
      and(
        eq(o.workspaceId, workspaceId),
        eq(o.week, week),
        eq(calendarEntries.kind, "caravan"),
        live(calendarEntries),
        eq(o.cancelled, false),
        or(eq(o.coachUid, uid), eq(o.secondUid, uid), onStandby(o.standby, uid)),
      ),
    );
}

/**
 * The newest mark of each part for the member, on the workspace's live roll calls from `days.from` on (to
 * `days.to` when given), with the time of the calendar entry the roll call is for: its occurrence's when that
 * week was moved, else the entry's (null when it has none). Archived roll calls are left out unless
 * `days.archived`: the member card's History keeps them (D120: their marks still count).
 */
export async function ownMarks(
  db: Db,
  workspaceId: number,
  uid: number,
  days: { from: string; to?: string; archived?: boolean },
) {
  const rows = await db
    .selectDistinctOn([rollCallMarks.rollCallId, rollCallMarks.part], {
      kind: rollCalls.kind,
      variant: rollCalls.variant,
      day: rollCalls.day,
      minute: sql<
        number | null
      >`coalesce(${calendarOccurrences.minute}, ${calendarEntries.minute})`,
      part: rollCallMarks.part,
      mark: rollCallMarks.mark,
    })
    .from(rollCallMarks)
    .innerJoin(rollCalls, eq(rollCalls.id, rollCallMarks.rollCallId))
    .leftJoin(calendarEntries, eq(calendarEntries.id, rollCalls.entryId))
    .leftJoin(
      calendarOccurrences,
      and(
        eq(calendarOccurrences.entryId, rollCalls.entryId),
        eq(calendarOccurrences.week, rollCalls.week),
      ),
    )
    .where(
      and(
        eq(rollCalls.workspaceId, workspaceId),
        isNull(rollCalls.deletedAt),
        days.archived ? undefined : isNull(rollCalls.archivedAt),
        gte(rollCalls.day, days.from),
        days.to ? lte(rollCalls.day, days.to) : undefined,
        eq(rollCallMarks.uid, uid),
      ),
    )
    .orderBy(rollCallMarks.rollCallId, rollCallMarks.part, desc(rollCallMarks.version));
  return rows.filter((r) => r.mark !== null);
}
