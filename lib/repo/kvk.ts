// The KvK opponent's tables (D152): the collector's view (which opponent a run reads, its rows so far, a row's
// insert) and /admin's (save the server and tags, the result, the card's list).
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, lt, sql } from "drizzle-orm";

import { RUN_STALE_AFTER_MS } from "../compute";
import type { Db } from "../db";
import { opponentCallsDue } from "../kvk";
import { events, snapshots } from "../schema";
import { kvkOpponents, kvkReads, kvkSuggestions, type SuggestedAlliance } from "../schema-kvk";
import { claimedWrite, type RunClaim } from "./claim";
import type { Phase } from "./index";
import { codeOnly } from "./write-failed";

/** A scheduled event's opponent as a run reads it. */
export interface OpponentInfo {
  id: number;
  server: number;
  tags: string[];
  /** The war time: no Start call at or after it (INVARIANT kvk.start-before-war). */
  eventAtUtc: Date;
}

/** One kvk_reads row. Data fields are null on an error row. */
export interface OpponentRead {
  opponentId: number;
  snapshotId: number;
  phase: Phase;
  tag: string;
  unionId: number | null;
  sid: number | null;
  name: string | null;
  memberCount: number | null;
  totalPower: number | null;
  totalKills: number | null;
  memberUids: number[] | null;
  memberPower: (number | null)[] | null;
  memberKills: (number | null)[] | null;
  sourceUpdatedAt: Date | null;
  cached: boolean | null;
  isFresh: boolean;
  error: string | null;
  readAt: Date;
}

/** A row as written: with the full answer (D170), which no read selects. */
export type OpponentWrite = OpponentRead & { rawJson?: unknown };

/**
 * The opponent of the run's event: only a scheduled event (not a rehearsal, not a manual round) whose war time
 * is the opponent's `event_at` (D152).
 */
export async function opponentFor(db: Db, eventId: number): Promise<OpponentInfo | null> {
  const [row] = await db
    .select({
      id: kvkOpponents.id,
      server: kvkOpponents.server,
      tags: kvkOpponents.tags,
      eventAtUtc: events.eventAtUtc,
    })
    .from(events)
    .innerJoin(kvkOpponents, eq(kvkOpponents.eventAt, events.eventAtUtc))
    .where(and(eq(events.id, eventId), eq(events.isTest, false), eq(events.manual, false)));
  return row ?? null;
}

const readColumns = {
  opponentId: kvkReads.opponentId,
  snapshotId: kvkReads.snapshotId,
  phase: kvkReads.phase,
  tag: kvkReads.tag,
  unionId: kvkReads.unionId,
  sid: kvkReads.sid,
  name: kvkReads.name,
  memberCount: kvkReads.memberCount,
  totalPower: kvkReads.totalPower,
  totalKills: kvkReads.totalKills,
  memberUids: kvkReads.memberUids,
  // As text: Drizzle reads a null bigint element as 0, and a null stays null (D15), as lib/queries/samples.ts.
  memberPower: sql<(string | null)[] | null>`${kvkReads.memberPower}::text[]`,
  memberKills: sql<(string | null)[] | null>`${kvkReads.memberKills}::text[]`,
  sourceUpdatedAt: kvkReads.sourceUpdatedAt,
  cached: kvkReads.cached,
  isFresh: kvkReads.isFresh,
  error: kvkReads.error,
  readAt: kvkReads.readAt,
};

/** A text array element as a number, a null kept null (D15). */
const numbers = (xs: (string | null)[] | null) =>
  xs && xs.map((x) => (x === null ? null : Number(x)));

/** Every row of the opponents, in insert order. */
export async function opponentReads(db: Db, opponentIds: number[]): Promise<OpponentRead[]> {
  if (opponentIds.length === 0) return [];
  const rows = await db
    .select(readColumns)
    .from(kvkReads)
    .where(inArray(kvkReads.opponentId, opponentIds))
    .orderBy(asc(kvkReads.id));
  return rows.map((r) => ({
    ...r,
    memberPower: numbers(r.memberPower),
    memberKills: numbers(r.memberKills),
  }));
}

/** Drizzle types the elements as numbers; a null stays null in the array (D15). */
const arraysOf = (row: OpponentRead) => ({
  memberPower: row.memberPower as number[] | null,
  memberKills: row.memberKills as number[] | null,
});

/** Claims (opponent, phase, tag) before its call (INVARIANT kvk.one-call-per-row): false when a row exists.
 * A run that lost its snapshot claims none, so it makes no call. */
export async function insertOpponentRead(
  db: Db,
  row: OpponentRead,
  claim: RunClaim,
): Promise<boolean> {
  const inserted = await claimedWrite(db, claim, (tx) =>
    tx
      .insert(kvkReads)
      .values({ ...row, ...arraysOf(row) })
      .onConflictDoNothing()
      .returning({ id: kvkReads.id }),
  );
  return inserted.length > 0;
}

/** The call's answer over its claim. Not tied to the run's snapshot claim (issue 951): no other run can hold
 * this row or make its call again, so an answer refused here would be lost. */
export async function updateOpponentRead(db: Db, row: OpponentWrite): Promise<void> {
  const { opponentId, phase, tag, ...rest } = row;
  await codeOnly("kvk_reads", async () => {
    await db
      .update(kvkReads)
      .set({ ...rest, ...arraysOf(row) })
      .where(
        and(eq(kvkReads.opponentId, opponentId), eq(kvkReads.phase, phase), eq(kvkReads.tag, tag)),
      );
  });
}

/** The opponent's calls still due for the war at `eventAt` (D152): 0 with no opponent saved. */
export async function opponentCallsDueAt(db: Db, eventAt: Date, now: Date): Promise<number> {
  const [o] = await opponentsAt(db, [eventAt]);
  if (!o) return 0;
  const reads = await opponentReads(db, [o.id]);
  return opponentCallsDue({ ...o, eventAtUtc: o.eventAt }, reads, now);
}

export type SaveRefusal = "war_started" | "opponent_read" | "snapshot_running";

/**
 * The owner's server and tags for the event at `eventAt`. Refused at or after the war time, while the event's
 * Before or After runs, and for a new server once its Start read any tag; the last is one conditional
 * statement, so a Start that writes its first row in between cannot be missed.
 */
export async function saveOpponent(
  db: Db,
  input: { eventAt: Date; server: number; tags: string[] },
  now: Date,
): Promise<SaveRefusal | null> {
  if (now >= input.eventAt) return "war_started";
  const running = await db
    .select({ id: snapshots.id })
    .from(snapshots)
    .innerJoin(events, eq(events.id, snapshots.eventId))
    .where(
      and(
        eq(events.eventAtUtc, input.eventAt),
        eq(snapshots.status, "running"),
        // A run left running past this is not running any more (D43).
        gt(snapshots.startedAt, new Date(now.getTime() - RUN_STALE_AFTER_MS)),
      ),
    );
  if (running.length > 0) return "snapshot_running";
  const saved = await db
    .insert(kvkOpponents)
    .values({ ...input, updatedAt: now })
    .onConflictDoUpdate({
      target: kvkOpponents.eventAt,
      set: { server: input.server, tags: input.tags, updatedAt: now },
      setWhere: sql`${kvkOpponents.server} = ${input.server} or not exists (select 1 from ${kvkReads} where ${kvkReads.opponentId} = ${kvkOpponents.id})`,
    })
    .returning({ id: kvkOpponents.id });
  return saved.length > 0 ? null : "opponent_read";
}

/** The owner's result for the event at `eventAt`; false when that event has no opponent saved. */
export async function setOpponentResult(
  db: Db,
  eventAt: Date,
  result: "won" | "lost" | null,
  now: Date,
): Promise<boolean> {
  const rows = await db
    .update(kvkOpponents)
    .set({ result, updatedAt: now })
    .where(eq(kvkOpponents.eventAt, eventAt))
    .returning({ id: kvkOpponents.id });
  return rows.length > 0;
}

/** The opponents of these war times, for /admin's card. */
export async function opponentsAt(db: Db, eventAts: Date[]) {
  if (eventAts.length === 0) return [];
  return db
    .select({
      id: kvkOpponents.id,
      eventAt: kvkOpponents.eventAt,
      server: kvkOpponents.server,
      tags: kvkOpponents.tags,
      result: kvkOpponents.result,
    })
    .from(kvkOpponents)
    .where(inArray(kvkOpponents.eventAt, eventAts));
}

/**
 * The opponent whose war time falls in [from, to), with its past battle results against the same server
 * (owner's result, D152), newest first: the desk's Opponent line (issue 1030). Null with none saved.
 */
export async function opponentBetween(db: Db, from: Date, to: Date) {
  const [row] = await db
    .select({ eventAt: kvkOpponents.eventAt, server: kvkOpponents.server })
    .from(kvkOpponents)
    .where(and(gte(kvkOpponents.eventAt, from), lt(kvkOpponents.eventAt, to)))
    .orderBy(asc(kvkOpponents.eventAt))
    .limit(1);
  if (!row) return null;
  const results = await db
    .select({ eventAt: kvkOpponents.eventAt, result: kvkOpponents.result })
    .from(kvkOpponents)
    .where(
      and(
        eq(kvkOpponents.server, row.server),
        lt(kvkOpponents.eventAt, row.eventAt),
        isNotNull(kvkOpponents.result),
      ),
    )
    .orderBy(desc(kvkOpponents.eventAt));
  return {
    ...row,
    results: results.flatMap((r) => (r.result ? [{ eventAt: r.eventAt, result: r.result }] : [])),
  };
}

/** The scheduled events /admin offers an opponent for: the next one (its row may not exist yet) and the
 * `before` scheduled events before it, newest first. */
export async function kvkEventTimes(db: Db, next: Date, before = 4): Promise<Date[]> {
  const past = await db
    .select({ at: events.eventAtUtc })
    .from(events)
    .where(and(eq(events.manual, false), eq(events.isTest, false), lt(events.eventAtUtc, next)))
    .orderBy(desc(events.eventAtUtc))
    .limit(before);
  return [next, ...past.map((p) => p.at)];
}

/** A `running` claim older than this belongs to a killed request (the board's call times out at 30 s). */
export const SUGGEST_STALE_AFTER_MS = 2 * 60_000;
/** Board reads per (KvK, server), the first included (INVARIANT suggest.attempt-cap). */
export const SUGGEST_MAX_ATTEMPTS = 3;

/**
 * Claims the (KvK, server) board read before its call (D155): a new row, or with `retry` a failed row (or a
 * stale `running` claim) with attempts left. False when the claim is refused: a `read` row is never claimed
 * again (INVARIANT suggest.one-read-per-event-server). One statement, so two saves at once make one call.
 */
export async function claimSuggestion(
  db: Db,
  key: { eventAt: Date; server: number },
  now: Date,
  retry: boolean,
): Promise<boolean> {
  const insert = db
    .insert(kvkSuggestions)
    .values({ ...key, status: "running", attempts: 1, claimedAt: now });
  const stale = new Date(now.getTime() - SUGGEST_STALE_AFTER_MS);
  const claimed = await (
    retry
      ? insert.onConflictDoUpdate({
          target: [kvkSuggestions.eventAt, kvkSuggestions.server],
          set: { status: "running", attempts: sql`${kvkSuggestions.attempts} + 1`, claimedAt: now },
          setWhere: sql`${kvkSuggestions.attempts} < ${SUGGEST_MAX_ATTEMPTS} and (${kvkSuggestions.status} = 'failed' or (${kvkSuggestions.status} = 'running' and ${kvkSuggestions.claimedAt} < ${stale.toISOString()}))`,
        })
      : insert.onConflictDoNothing()
  ).returning({ id: kvkSuggestions.id });
  return claimed.length > 0;
}

/** The board's answer over its claim: the suggested alliances, or `failed` (null). */
export async function finishSuggestion(
  db: Db,
  key: { eventAt: Date; server: number },
  read: { alliances: SuggestedAlliance[]; pulledAt: Date; rawJson: unknown } | null,
  now: Date,
): Promise<void> {
  await codeOnly("kvk_suggestions", async () => {
    await db
      .update(kvkSuggestions)
      .set(read ? { status: "read", ...read, readAt: now } : { status: "failed" })
      .where(and(eq(kvkSuggestions.eventAt, key.eventAt), eq(kvkSuggestions.server, key.server)));
  });
}

/** The board reads of these war times, for /admin's card (D155). */
export async function suggestionsAt(db: Db, eventAts: Date[]) {
  if (eventAts.length === 0) return [];
  return db
    .select({
      eventAt: kvkSuggestions.eventAt,
      server: kvkSuggestions.server,
      status: kvkSuggestions.status,
      attempts: kvkSuggestions.attempts,
      alliances: kvkSuggestions.alliances,
      claimedAt: kvkSuggestions.claimedAt,
      readAt: kvkSuggestions.readAt,
    })
    .from(kvkSuggestions)
    .where(inArray(kvkSuggestions.eventAt, eventAts));
}

/** True once the Start (or End) stored a row for this opponent: its tags were read (D152). */
export async function opponentWasRead(db: Db, opponentId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: kvkReads.id })
    .from(kvkReads)
    .where(eq(kvkReads.opponentId, opponentId))
    .limit(1);
  return row !== undefined;
}
