// The one read of "Where the week's kills came from" (issue 919) for the public player and alliance pages:
// lib/queries/week-kills.ts through the D143 cache. Undefined, so nothing shows, while `D173_FIGURES_ON` is off or
// the gains are paused (D173 point 8, `killsGainsPaused`).
import { getAppContext } from "@/lib/app-context";
import { killsGainsPaused } from "@/lib/flags";
import { D173_FIGURES_ON } from "@/lib/kills-switch";
import { weekKills, type WeekKills, type WeekOf } from "@/lib/queries/week-kills";

import { sharedRead } from "./public-reads";

export async function loadWeekKills(who: WeekOf): Promise<WeekKills | undefined> {
  if (!D173_FIGURES_ON || (await killsGainsPaused())) return undefined;
  const { env } = getAppContext();
  const key = "uid" in who ? ["player", who.uid] : ["alliance", who.unionId];
  return (await sharedRead("week-kills", key, (db) => weekKills(db, who, env))) ?? undefined;
}
