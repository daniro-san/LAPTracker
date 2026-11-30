// Each member's presence readings for their usual hours (issue 873, D163): `last_online_at` of the own
// alliance's daily rosters and `last_seen_at` of its own player reads, the last USUAL_DAYS days. Desk only;
// the KvK plan picker and the caravan standby suggestions read them here.
import type { Db } from "../db";
import { lastSeenTimes } from "../repo/player-reads";
import { endOfDayReads } from "../repo/workspace-rosters";
import type { WorkspaceAccess } from "./access";
import { presenceTimes, USUAL_DAYS } from "./usual-hours";

/** Each member's reading times (epoch ms) of the USUAL_DAYS days up to `now`, own alliance only. */
export async function presenceOf(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
): Promise<Map<number, number[]>> {
  const [reads, seen] = await Promise.all([
    endOfDayReads(db, access.unionId, USUAL_DAYS + 1),
    lastSeenTimes(db, access.unionId, new Date(now.getTime() - USUAL_DAYS * 86_400_000)),
  ]);
  return presenceTimes(reads, seen);
}
