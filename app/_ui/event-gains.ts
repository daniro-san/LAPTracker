// The one read of D173's kills gained for the event pages (issue 929): Start to `end`, the End once it has
// finished or else the newest sample (lib/queries/kills.ts), through the D143 cache. The ledger and its link
// cards, the live strip and standings, and the alliance page all take it from here (`lib/kills-shown.ts`).
// Undefined while `D173_FIGURES_ON` is off: the pages keep today's figures.
import { cache } from "react";

import { getAppContext } from "@/lib/app-context";
import { D173_FIGURES_ON } from "@/lib/kills-switch";
import { withOwnDb } from "@/lib/page";
import { cachedEventKills } from "@/lib/queries/kills";

/** Null: no comparable range (no reading after the Start yet, several windows, or an End being read again,
 * which is temporary: the next view reads it again). */
export const loadEventGains = cache(async (eventId: number) =>
  D173_FIGURES_ON
    ? cachedEventKills(getAppContext().publicCache, withOwnDb, eventId, "start", "end")
    : undefined,
);
