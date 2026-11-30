// Daily progress of one player (issue 270): every usable roster that holds the player, from the daily
// reads (D60) and from public events' Start and End, oldest first, with the player's rank by might inside
// that roster; and, for each growth range, the might change over the chart's daily reads next to the
// alliance's median member (issue 969). Served fields:
// the alliance's union id and tag, the player's name, might, kills and rank (§12.1); raw_json is never read.
// `progressSteps` turns the readings into the player's day by day (issue 773).
import { and, arrayContains, desc, eq, sql } from "drizzle-orm";

import { pickRosterRows } from "../compute";
import type { Db } from "../db";
import { GROWTH_RANGES, inRange, type GrowthRange } from "../growth-range";
import { allianceSnapshots, dailyRosters, events, memberSnapshots, snapshots } from "../schema";
import { dailyFit, dailyReadings, eventFit, eventHead } from "./history-readings";
import type { HistoryEvent, HistoryMember } from "./member-history";
import { peerRank } from "./players";

export interface ProgressReading {
  /** When the game's data was read. */
  at: Date;
  /** The daily read's server day (YYYY-MM-DD); null for an event's reading. */
  day: string | null;
  /** The event and its Start (`before`) or End (`after`); null for a daily read. */
  event: HistoryEvent | null;
  unionId: number;
  tag: string | null;
  /** The player's name in that roster. */
  name: string;
  power: number | null;
  kills: number | null;
  /** 1 + the roster-mates with more might; null without a might. */
  rank: number | null;
}

/** A daily read's reading: its server day is known. */
export type ProgressDay = ProgressReading & { day: string };

export interface ProgressSummary {
  /** The might chart's first and last daily reads in the range: the change line's readings. */
  from: ProgressDay;
  to: ProgressDay;
  /** to.power − from.power. */
  power: number;
  /** The median member's might change in percent, over members in both rosters; null when the two
   * readings are of different alliances. */
  alliance: { unionId: number; tag: string | null; medianPercent: number } | null;
}

export interface PlayerProgress {
  /** Oldest first. */
  readings: ProgressReading[];
  /** Per growth range; null with fewer than two daily reads with a might in it. */
  summary: Record<GrowthRange, ProgressSummary | null>;
}

const num = (v: string | null) => (v === null ? null : Number(v));

async function dailyOf(db: Db, uid: number): Promise<ProgressReading[]> {
  const i = sql`array_position(${dailyRosters.memberUids}, ${uid}::bigint)`;
  const own = sql`(${dailyRosters.memberPower})[${i}]`;
  const rows = await db
    .select({
      at: dailyRosters.sourceUpdatedAt,
      day: dailyRosters.readDay,
      unionId: dailyRosters.unionId,
      tag: dailyRosters.tag,
      name: sql<string | null>`(${dailyRosters.memberNames})[${i}]`,
      // As text: Drizzle reads a null bigint element as 0, and a null stays null (D15).
      power: sql<string | null>`${own}::text`,
      kills: sql<string | null>`((${dailyRosters.memberKills})[${i}])::text`,
      rank: sql<
        number | null
      >`case when ${own} is null then null else (select count(*)::int + 1 from unnest(${dailyRosters.memberPower}) p where p > ${own}) end`,
    })
    .from(dailyRosters)
    .where(and(dailyFit, arrayContains(dailyRosters.memberUids, [uid])));
  return rows.map((r) => ({
    ...r,
    at: r.at as Date,
    name: r.name ?? "",
    event: null,
    power: num(r.power),
    kills: num(r.kills),
  }));
}

async function eventsOf(db: Db, uid: number): Promise<ProgressReading[]> {
  const rows = await db
    .select({
      uid: memberSnapshots.uid,
      eventId: events.id,
      phase: snapshots.phase,
      at: allianceSnapshots.sourceUpdatedAt,
      unionId: allianceSnapshots.unionId,
      tag: allianceSnapshots.tag,
      event: eventHead.event,
      name: memberSnapshots.name,
      power: memberSnapshots.power,
      kills: memberSnapshots.kills,
      rank: peerRank(memberSnapshots.power, "power"),
    })
    .from(memberSnapshots)
    .innerJoin(allianceSnapshots, eq(allianceSnapshots.id, memberSnapshots.allianceSnapshotId))
    .innerJoin(snapshots, eq(snapshots.id, allianceSnapshots.snapshotId))
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(and(eq(memberSnapshots.uid, uid), eventFit))
    .orderBy(desc(allianceSnapshots.id));
  // Two rows of one snapshot (the player moved between two alliances' reads): one, as the player page.
  return pickRosterRows(rows, () => true).map(({ uid: _, eventId: __, phase: ___, ...r }) => ({
    ...r,
    at: r.at as Date,
    day: null,
  }));
}

/** The members of the daily roster `r` was read from. */
async function rosterOf(db: Db, r: ProgressDay): Promise<HistoryMember[]> {
  const [roster] = await dailyReadings(db, r.unionId, new Date(r.at.getTime() + 1), 1);
  return roster?.members ?? [];
}

/** The median of each member's might change in percent, over members with a might in both rosters. */
function medianPercent(from: HistoryMember[], to: HistoryMember[]): number | null {
  const was = new Map(from.map((m) => [m.uid, m.power]));
  const changes = to
    .flatMap((m) => {
      const p = was.get(m.uid);
      return p && m.power !== null ? [((m.power - p) / p) * 100] : [];
    })
    .sort((a, b) => a - b);
  const mid = changes.length >> 1;
  if (changes.length === 0) return null;
  return changes.length % 2 === 1
    ? (changes[mid] as number)
    : ((changes[mid - 1] as number) + (changes[mid] as number)) / 2;
}

/** One reading per daily read's server day (the newest data of that day, when the player was in two rosters that
 * day), oldest data first (`source_updated_at`, as the head and Day by day order them): the growth chart's
 * points and its summary's readings. */
export function progressDays(readings: ProgressReading[]): ProgressDay[] {
  const byDay = new Map<string, ProgressDay>();
  for (const r of readings) if (r.day !== null) byDay.set(r.day, { ...r, day: r.day });
  return [...byDay.values()].sort(
    (x, y) => x.at.getTime() - y.at.getTime() || x.day.localeCompare(y.day),
  );
}

/** Each range's summary: the might chart's first and last daily reads in it (`inRange`, as the chart), next to
 * the alliance's median member over the same two rosters. */
async function summaryOf(
  db: Db,
  readings: ProgressReading[],
): Promise<Record<GrowthRange, ProgressSummary | null>> {
  const days = progressDays(readings).filter((r) => r.power !== null);
  const to = days.at(-1);
  // One roster read per reading, though several ranges can start from the same one.
  const rosters = new Map<ProgressDay, Promise<HistoryMember[]>>();
  const roster = (r: ProgressDay) => {
    const read = rosters.get(r) ?? rosterOf(db, r);
    rosters.set(r, read);
    return read;
  };
  const one = async (range: GrowthRange): Promise<ProgressSummary | null> => {
    const from = inRange(days, range)[0];
    if (!to || !from || from === to) return null;
    const median =
      from.unionId === to.unionId ? medianPercent(await roster(from), await roster(to)) : null;
    return {
      from,
      to,
      power: (to.power as number) - (from.power as number),
      alliance:
        median === null ? null : { unionId: to.unionId, tag: to.tag, medianPercent: median },
    };
  };
  const all = await Promise.all(GROWTH_RANGES.map(async (r) => [r, await one(r)] as const));
  return Object.fromEntries(all) as Record<GrowthRange, ProgressSummary | null>;
}

/** Every usable reading of one player, oldest first, and each growth range's summary. */
export async function playerProgress(db: Db, uid: number): Promise<PlayerProgress> {
  const [daily, fromEvents] = await Promise.all([dailyOf(db, uid), eventsOf(db, uid)]);
  const readings = [...daily, ...fromEvents].sort((a, b) => a.at.getTime() - b.at.getTime());
  return { readings, summary: await summaryOf(db, readings) };
}

/** More than this between two readings: no usable roster held the player in between (issue 773). A daily
 * read's time moves by a few hours from day to day (D72), so one missed day is more than 24 h. */
const GAP_MS = 36 * 3_600_000;

export interface ProgressStep {
  reading: ProgressReading;
  /** The reading before it; null for the first reading. */
  previous: ProgressReading | null;
  /** Might and kills against the previous reading; null for the first or without a value on either side. */
  power: number | null;
  kills: number | null;
  /** The previous name, when the player changed name since the previous reading. */
  renamedFrom: string | null;
  /** The previous alliance, when the player is in another alliance than at the previous reading. */
  movedFrom: { unionId: number; tag: string | null } | null;
  /** More than 36 h since the previous reading: the change spans days with no reading. */
  gap: boolean;
}

const diffOf = (a: number | null, b: number | null) => (a === null || b === null ? null : b - a);

/** Each reading against the one before it, newest first: the player's day by day (issue 773). */
export function progressSteps(readings: ProgressReading[]): ProgressStep[] {
  return readings
    .map((r, i): ProgressStep => {
      const p = readings[i - 1] ?? null;
      return {
        reading: r,
        previous: p,
        power: p && diffOf(p.power, r.power),
        kills: p && diffOf(p.kills, r.kills),
        renamedFrom: p && p.name !== "" && r.name !== "" && p.name !== r.name ? p.name : null,
        movedFrom: p && p.unionId !== r.unionId ? { unionId: p.unionId, tag: p.tag } : null,
        gap: p !== null && r.at.getTime() - p.at.getTime() > GAP_MS,
      };
    })
    .reverse();
}
