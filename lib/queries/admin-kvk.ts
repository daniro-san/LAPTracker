// /admin's KvK opponent card (D152): the next KvK and the KvKs among the 4 scheduled events before it, each with its opponent,
// what the Start and End read of each tag, and its server's ranks board suggestion (D155). The error rows stay here;
// the desk reads past results and the suggestion through lib/private/kvk-opponent.ts (D152, D155 amendments 2026-11-30).
import type { Db } from "../db";
import { foughtEvents } from "../repo/events";
import {
  kvkEventTimes,
  opponentReads,
  opponentsAt,
  SUGGEST_MAX_ATTEMPTS,
  SUGGEST_STALE_AFTER_MS,
  suggestionsAt,
} from "../repo/kvk";
import { isKvkDay, nextKvk, serverDay, serverInstant, type ScheduleConfig } from "../schedule";

/** Whether "Suggest tags" may read the board: no read yet, or a failed (or stale) one with attempts left. */
const canRetry = (
  s: { status: string; attempts: number; claimedAt: Date } | undefined,
  now: Date,
) =>
  !s ||
  (s.attempts < SUGGEST_MAX_ATTEMPTS &&
    (s.status === "failed" ||
      (s.status === "running" && now.getTime() - s.claimedAt.getTime() > SUGGEST_STALE_AFTER_MS)));

/**
 * The KvKs /admin offers an opponent for: `next` (the next KvK, `nextKvk`) and the KvKs among the 4 scheduled
 * events before it. An Origin of the Curse has no opponent (#806).
 */
export const kvkTimes = async (db: Db, next: Date, cfg: Pick<ScheduleConfig, "SERVER_TZ">) =>
  (await kvkEventTimes(db, next)).filter((at) => isKvkDay(serverDay(at, cfg)));

export async function adminKvk(
  db: Db,
  next: Date,
  now: Date,
  cfg: Pick<ScheduleConfig, "SERVER_TZ" | "SNAPSHOT_BEFORE">,
) {
  const times = await kvkTimes(db, next, cfg);
  const [opponents, suggestions] = await Promise.all([
    opponentsAt(db, times),
    suggestionsAt(db, times),
  ]);
  const reads = await opponentReads(
    db,
    opponents.map((o) => o.id),
  );
  return times.map((at) => {
    const opponent = opponents.find((o) => o.eventAt.getTime() === at.getTime()) ?? null;
    const suggestion = suggestions.find(
      (s) => s.eventAt.getTime() === at.getTime() && s.server === opponent?.server,
    );
    const own = reads.filter((r) => r.opponentId === opponent?.id);
    return {
      at,
      // The Start's time on the war's day: the Start reads the saved tags (D152).
      startAt: serverInstant(serverDay(at, cfg), cfg.SNAPSHOT_BEFORE, cfg),
      opponent,
      reads: own,
      suggestion: suggestion ?? null,
      // Before the war only, and nothing once the Start read a tag (D155).
      canSuggest: opponent !== null && now < at && own.length === 0 && canRetry(suggestion, now),
    };
  });
}

export type AdminKvkRead = Awaited<ReturnType<typeof adminKvk>>[number]["reads"][number];

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The next KvK when it is within 24 h and the Start would read no opponent: no opponent saved (`server` null,
 * issue 930), or its server saved with no tags (issue 991). Null with tags saved, or when the war is further
 * off or has begun.
 */
export async function kvkOpponentGap(db: Db, now: Date, cfg: ScheduleConfig) {
  const { eventAtUtc: at } = nextKvk(now, cfg);
  if (now >= at || at.getTime() - now.getTime() > DAY_MS) return null;
  const [o] = await opponentsAt(db, [at]);
  if (!o) return { at, server: null };
  return o.tags.length === 0 ? { at, server: o.server } : null;
}

/**
 * /admin's "Where we fought" card (issue 941, D174): the next scheduled event once its row exists and the 4
 * before it, as the KvK card offers, Origin of the Curse included; `kvk` says whether it may have a side.
 */
export async function adminFought(db: Db, next: Date, cfg: Pick<ScheduleConfig, "SERVER_TZ">) {
  const rows = await foughtEvents(db, next, 5);
  return rows.map((r) => ({ ...r, kvk: isKvkDay(serverDay(r.at, cfg)) }));
}
