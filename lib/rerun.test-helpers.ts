// Test-only: re-runs of a manual round's Start and End on PGlite (issue 951): the real collector and repo, a
// scripted upstream, and what is stored and what the real readers show. Invented values.
import { and, asc, eq, sql } from "drizzle-orm";

import { testContext } from "./app-context.test-helpers";
import type { Deps } from "./collector";
import { ago, fakeInternal, fakeV1, minutes, roster, silentLogger } from "./collector.test-helpers";
import type { Db } from "./db";
import { eventSamples, getEventDetail } from "./queries";
import { rangeReads } from "./queries/kills-range";
import { createRepo, type AllianceRow, type Phase } from "./repo";
import { createManualEvent } from "./repo/events";
import { allianceSnapshots, events, snapshots } from "./schema";
import { trackedSets } from "./schema-alliances";
import { type AllianceSnapshotInput, NotLiveError } from "./sources/types";

export const ORIGIN = "https://laptracker.test";
/** Saturday 2026-11-07, 14:00 server time: when the first run reads. */
export const START = new Date("2026-11-07T16:00:00Z");
export const later = (min: number) => new Date(START.getTime() + minutes(min));
/** The round's alliances. */
export const ROUND_IDS = [67_120_001, 67_120_002, 67_120_003, 67_120_004];

/** A read of `id` made at `now`: each of its 3 members has `kills`, which also marks the full answer. */
export function read(id: number, now: Date, kills: number, ageMin = 1): AllianceSnapshotInput {
  const members = [1, 2, 3].map((i) => ({
    uid: id * 10 + i,
    name: `m${i}`,
    power: 1_000_000,
    kills,
    lv: 30,
  }));
  return roster(id, ago(now, minutes(ageMin)), {
    members,
    totalKills: 3 * kills,
    raw: { union_id: id, marker: kills, members },
  });
}

export const rowOf = (unionId: number, kills: number): AllianceRow => ({
  ...read(unionId, START, kills),
  powerBoard: null,
  killsBoard: null,
  source: "v1",
  isFresh: true,
  error: null,
  raw: { marker: kills },
});

export type Answer = (id: number, now: Date) => AllianceSnapshotInput | Error;

export const setTracked = (db: Db, day: string, allianceIds: number[]) =>
  db.insert(trackedSets).values({ day, allianceIds, source: "board", createdAt: START });

/** A public round with the tracked set `ids`, the clock at START. A test sets what the upstream answers. */
export async function newRound(db: Db, ids: number[] = ROUND_IDS) {
  await setTracked(db, "2026-11-06", ids);
  const t = testContext(db);
  t.clock.now = START;
  const event = await createManualEvent(db, "Round", START, { postPublic: true });
  const script = {
    v1: ((id, now) => read(id, now, 100)) as Answer,
    internal: (() => new NotLiveError("stub")) as Answer,
  };
  const v1 = fakeV1((id) => script.v1(id, t.clock.now));
  t.ctx.v1 = v1;
  t.ctx.internal = fakeInternal((id) => script.internal(id, t.clock.now));
  return { ...t, v1, event, script };
}

export type Round = Awaited<ReturnType<typeof newRound>>;

/** The collector's deps over the real repo, with the repo methods a test replaces. */
export const depsOf = (db: Db, r: Round, over: Partial<Deps["repo"]> = {}): Deps => ({
  v1: r.ctx.v1,
  internal: r.ctx.internal,
  repo: { ...createRepo(db), ...over },
  logger: silentLogger,
  now: () => r.clock.now,
  keepBoard: () => {},
  lateAfterMs: minutes(45),
});

export async function listOf(db: Db, eventId: number): Promise<number[]> {
  const [e] = await db
    .select({ ids: events.allianceIds })
    .from(events)
    .where(eq(events.id, eventId));
  return e?.ids ?? [];
}

/** A phase's stored outcome and rows: each alliance's figures, its full answer's mark and its members. */
export async function stored(db: Db, eventId: number, phase: Phase) {
  const [s] = await db
    .select({
      id: snapshots.id,
      status: snapshots.status,
      startedAt: snapshots.startedAt,
      finishedAt: snapshots.finishedAt,
      error: snapshots.error,
      boardPulledAt: snapshots.boardPulledAt,
    })
    .from(snapshots)
    .where(
      and(eq(snapshots.eventId, eventId), eq(snapshots.phase, phase), eq(snapshots.windowN, 1)),
    );
  if (!s) return null;
  const rows = await db
    .select({
      unionId: allianceSnapshots.unionId,
      kills: allianceSnapshots.totalKills,
      isFresh: allianceSnapshots.isFresh,
      source: allianceSnapshots.source,
      error: allianceSnapshots.error,
      at: allianceSnapshots.sourceUpdatedAt,
      powerBoard: allianceSnapshots.powerBoard,
      marker: sql<string | null>`alliance_snapshots.raw_json->>'marker'`,
      members: sql<
        string | null
      >`(select string_agg(m.kills::text, ',') from member_snapshots m where m.alliance_snapshot_id = alliance_snapshots.id)`,
    })
    .from(allianceSnapshots)
    .where(eq(allianceSnapshots.snapshotId, s.id))
    .orderBy(asc(allianceSnapshots.unionId));
  return { ...s, rows };
}

/** What the real readers show: the event page and API's detail, the chart readings, the kills range. The
 * run's accounting (calls, quota) is left out: a re-run that changes nothing still spends calls. */
export async function shown(db: Db, eventId: number) {
  const detail = await getEventDetail(db, eventId);
  return {
    detail: detail?.snapshots
      .map(({ callsUsed: _, quotaRemainingAfter: __, ...s }) => s)
      .toSorted((a, b) => a.id - b.id),
    samples: await eventSamples(db, eventId),
    range: await rangeReads(db, eventId),
  };
}
