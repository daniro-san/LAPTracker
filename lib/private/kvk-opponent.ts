// The desk's Opponent line (issue 1030) on a KvK plan and on Home from the day before a KvK until its End
// (issue 1186): the opponent's server saved on
// /admin (D152), its top alliances' might from the ranks-board read made when it was saved (D155), our own
// alliance's might from its newest board or daily read, with the daily read's tracker time, and the owner's past
// battle results against that server (D152, shown on the desk, D174). Stored rows only: no upstream call.
// Alliance-level figures only; ours is the workspace's own alliance (D71).
import type { Db } from "../db";
import { newestMight } from "../repo/alliances";
import { opponentBetween, suggestionsAt } from "../repo/kvk";
import type { WorkspaceAccess } from "./access";
import { addDays, zonedInstant } from "./calendar-time";

/** How many of the board's alliances the line names. */
export const OPPONENT_TOP = 3;

export interface OpponentView {
  server: number;
  /** The board read's strongest alliances; null when no read of that server succeeded. The board states no
   * time of its own, so none is shown (issue 1034). */
  board: { top: { tag: string; power: number }[] } | null;
  /** The own alliance's might and its tracker time (null from a board row); null with no read. */
  ours: { power: number; at: Date | null } | null;
  /** Battle results against this server in earlier KvKs, newest first. */
  results: { eventAt: Date; result: "won" | "lost" }[];
}

/** The opponent of the KvK on server day `day`, or null when none is saved for it. */
export async function kvkOpponent(
  db: Db,
  access: WorkspaceAccess,
  day: string,
  zone: string,
): Promise<OpponentView | null> {
  const from = new Date(zonedInstant(day, 0, zone));
  const to = new Date(zonedInstant(addDays(day, 1), 0, zone));
  const opponent = await opponentBetween(db, from, to);
  if (!opponent) return null;
  const [suggestions, ours] = await Promise.all([
    suggestionsAt(db, [opponent.eventAt]),
    newestMight(db, access.unionId),
  ]);
  // Only a finished read of the server saved now: a read of a server the owner changed away from is not theirs.
  const read = suggestions.find((s) => s.server === opponent.server && s.status === "read");
  return {
    server: opponent.server,
    board:
      read?.readAt && read.alliances
        ? {
            top: [...read.alliances]
              .sort((a, b) => b.power - a.power)
              .slice(0, OPPONENT_TOP)
              .map((a) => ({ tag: a.tag, power: a.power })),
          }
        : null,
    ours,
    results: opponent.results,
  };
}
