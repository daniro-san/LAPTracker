// Issue 857, slice 0: a one-off "language probe" (owner, 2026-11-28, 4 upstream calls; D5 amendment of 2026-11-28). On Sun
// 2026-11-29 the owner changes the game language at 15:00 UTC and keeps it until 16:30 UTC; one GET
// /v1/players read of the owner's own player at 14:52 (the baseline), 15:22, 15:52 and 16:22 UTC, each on a
// real tick (tick.yml's :22 and :52) and 30 minutes apart because the tracker's copy can be up to 60 minutes
// old (D117; no `fresh`), shows when `language` changes in the API. Each slot is read once, on the first
// tick at or after it (the tick's `after`, lib/squads-tick.ts), and never after 16:45 UTC. One `language.probe` run-log line per slot: the slot, the read's time, `language`,
// whether the nick differs from the previous probe read (a boolean; the nick itself is never stored, only
// an HMAC of it keyed by CRON_SECRET to compare the next read with), and the body's map and alliance times.
// Never the uid, a name, x/y, online or another private field. Same key and guards as issue 789's probe
// (lib/api-probe.ts): LAP_API_KEY, the squads read's reserve, no call while the day's squads read runs.
// REMOVE: a follow-up PR deletes this file, its test, its call in lib/squads-tick.ts, its gate line in
// lib/tick-gate.ts and PROBE_PLAYER_UID in lib/env.ts and .env.example (issue 857).
import { createHmac } from "node:crypto";

import { and, desc, eq, sql } from "drizzle-orm";

import { OWN_ALLIANCE_ID, TRACKED_COUNT } from "../config/alliances";
import type { Db } from "./db";
import type { Env } from "./env";
import { opponentReserve } from "./kvk-reserve";
import { createRunLogger, type RunLogger } from "./logger";
import { claimAlert } from "./repo/app-errors";
import { getDailyRead } from "./repo/daily-reads";
import { insertRunLog } from "./repo/run-logs";
import { getSquadRead } from "./repo/squads";
import { quotaDayRead } from "./schedule";
import { runLogs, workspaces, workspaceUsers } from "./schema";
import type { PlayerSquadsInput, V1Source } from "./sources/types";
import { squadsReserve } from "./squads";
import type { SquadsDeps } from "./squads-read";

/**
 * The four read times (UTC), in order, each with its claim row in `app_alerts` (1: retired, 2: tick
 * silence, 3 and 4: issue 726's probes, 5: issue 789's probe, 6: the after-reset check). Fresh ids, so no
 * earlier claim refuses them. Removed by the follow-up PR.
 */
export const LANGUAGE_PROBE_SLOTS = [
  { slot: "14:52", alert: 7 },
  { slot: "15:22", alert: 8 },
  { slot: "15:52", alert: 9 },
  { slot: "16:22", alert: 10 },
].map((s) => ({ ...s, at: new Date(`2026-11-29T${s.slot}:00Z`) }));
const FIRST_SLOT = new Date("2026-11-29T14:52:00Z");
/** No read at or after this instant. */
export const LANGUAGE_PROBE_END = new Date("2026-11-29T16:45:00Z");
const CLAIM_GAP_MS = 7 * 86_400_000;

export interface LanguageProbeDeps {
  v1: Pick<V1Source, "fetchPlayer">;
  now: () => Date;
  env: SquadsDeps["env"] & Pick<Env, "CRON_SECRET" | "NOTIFY_ADMIN_MENTION" | "PROBE_PLAYER_UID">;
  secrets?: readonly string[];
}

/** Whether `now` is inside the probe's span: from the first slot until 16:45 UTC that day. */
export const languageProbeDue = (now: Date): boolean =>
  now >= FIRST_SLOT && now < LANGUAGE_PROBE_END;

/**
 * The owner's player: PROBE_PLAYER_UID when set, else the approved D142 player link of the Discord account
 * NOTIFY_ADMIN_MENTION names (a user id, not a role) in the own alliance's workspace. Null when neither.
 */
async function targetUid(deps: LanguageProbeDeps, db: Db): Promise<number | null> {
  if (deps.env.PROBE_PLAYER_UID) return Number(deps.env.PROBE_PLAYER_UID);
  const admin = deps.env.NOTIFY_ADMIN_MENTION;
  if (!admin || admin.startsWith("role:")) return null;
  const [row] = await db
    .select({ uid: workspaceUsers.playerUid })
    .from(workspaceUsers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceUsers.workspaceId))
    .where(
      and(
        eq(workspaces.unionId, OWN_ALLIANCE_ID),
        eq(workspaceUsers.discordUserId, admin),
        eq(workspaceUsers.playerLink, "approved"),
      ),
    )
    .limit(1);
  return row?.uid ?? null;
}

/**
 * Why no read can be made now, or null. The quota as issue 789's probe reads it: what the own alliance's
 * squads read (or the daily read) left, which must keep `calls` above the squads read's reserve.
 */
async function skipReason(deps: LanguageProbeDeps, db: Db, day: string, calls: number) {
  const daily = await getDailyRead(db, day);
  if (!daily) return "no_daily";
  const squads = await getSquadRead(db, day, OWN_ALLIANCE_ID);
  if (squads?.status === "running") return "squads_busy";
  const before = daily.quotaRemainingBefore;
  const remaining = squads?.quotaRemaining ?? (before === null ? null : before - daily.callsUsed);
  if (remaining === null) return "quota_unknown";
  const now = deps.now();
  const reserve = squadsReserve(
    now,
    deps.env,
    TRACKED_COUNT,
    await opponentReserve(db, now, deps.env),
  );
  return remaining - calls < reserve ? "quota_low" : null;
}

/** The body's own nick, else its newest history row's. */
function nickOf(player: PlayerSquadsInput): string | null {
  if (typeof player.raw.nick === "string") return player.raw.nick;
  const newest = player.history.toSorted((a, b) => b.t.getTime() - a.t.getTime())[0];
  return newest?.nick ?? null;
}

/** The previous probe read's nick HMAC, from its run-log line. */
async function previousNickMac(db: Db): Promise<string | null> {
  const [row] = await db
    .select({ mac: sql<string | null>`${runLogs.data}->>'nick_mac'` })
    .from(runLogs)
    .where(and(eq(runLogs.code, "language.probe"), sql`${runLogs.data} ? 'nick_mac'`))
    .orderBy(desc(runLogs.id))
    .limit(1);
  return row?.mac ?? null;
}

/** One read of the target: its log line, or the error's name only when it got no body. */
async function readSlot(
  deps: LanguageProbeDeps,
  db: Db,
  log: RunLogger,
  slot: string,
  uid: number,
  signal: AbortSignal,
) {
  try {
    const player = await deps.v1.fetchPlayer(uid, undefined, signal, { maxRetries: 0 });
    const nick = nickOf(player);
    const mac =
      nick === null ? null : createHmac("sha256", deps.env.CRON_SECRET).update(nick).digest("hex");
    const previous = await previousNickMac(db);
    await log.info("language.probe", {
      slot,
      at: deps.now().toISOString(),
      language: player.facts.language,
      nick_changed: previous === null || mac === null ? null : mac !== previous,
      map_updated_at: player.facts.mapUpdatedAt?.toISOString() ?? null,
      alliance_updated_at: player.roster?.updatedAt.toISOString() ?? null,
      ...(mac !== null && { nick_mac: mac }),
    });
  } catch (e) {
    // The error's name only (V1Error, TimeoutError): its text could carry the path's uid.
    const error = e instanceof Error ? e.name : "Error";
    await log.warn("language.probe", { slot, at: deps.now().toISOString(), error });
  }
}

/** Every due slot not yet claimed is claimed and read once, in order, until `deadline` (epoch ms). */
export async function languageProbe(
  deps: LanguageProbeDeps,
  db: Db,
  deadline: number,
): Promise<void> {
  const now = deps.now();
  if (!languageProbeDue(now)) return;
  const slots: string[] = [];
  for (const { slot, alert, at } of LANGUAGE_PROBE_SLOTS) {
    // One statement per slot, so two overlapping ticks never both read it.
    if (now >= at && (await claimAlert(db, alert, now, CLAIM_GAP_MS))) slots.push(slot);
  }
  if (slots.length === 0) return;
  const day = quotaDayRead(now, deps.env);
  const log = createRunLogger(
    { insertRunLog: (line) => insertRunLog(db, line) },
    { readDay: day, secrets: [...(deps.secrets ?? [])], now: deps.now },
  );
  const signal = AbortSignal.timeout(Math.max(1, deadline - now.getTime()));
  try {
    const uid = await targetUid(deps, db);
    const reason = uid === null ? "no_target" : await skipReason(deps, db, day, slots.length);
    for (const slot of slots) {
      if (reason !== null || uid === null)
        await log.warn("language.probe", { slot, at: deps.now().toISOString(), reason });
      else if (signal.aborted)
        await log.warn("language.probe", {
          slot,
          at: deps.now().toISOString(),
          reason: "deadline",
        });
      else await readSlot(deps, db, log, slot, uid, signal);
    }
    console.info("language.probe", { slots: slots.length, reason });
  } finally {
    await log.shutdown();
  }
}
