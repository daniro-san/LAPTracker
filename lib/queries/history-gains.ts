// The alliance and player histories on D173's kills gained (issue 929, while `D173_FIGURES_ON` is on): each
// event's kills change inside the event is lib/kills.ts's gain from its Start to its End itself (never a sample
// in its place: `end` names a sample only while the End is running or has no usable row, and the histories
// then have no change inside the event), the alliance's through `killsTotals` and the player's own through
// `playerEventKills`. An event with several windows has no such range, so its kills are unknown (D173 point 6).
// Undefined while it is off. `paused` (D173 point 8): every gain is unknown, and nothing is read.
import type { Db } from "../db";
import { D173_FIGURES_ON } from "../kills-switch";
import { killsTotals, playerEventKills, type PlayerKills } from "./kills";

const WHOLE = { from: "start", to: "end" } as const;

/** The alliance's known gain in each event, by event id. Three selects per event. */
export async function allianceEventGains(
  db: Db,
  eventIds: readonly number[],
  unionId: number,
  paused = false,
) {
  if (!D173_FIGURES_ON) return undefined;
  const gains = new Map<number, number | null>();
  for (const id of eventIds) {
    const [range] = (!paused && (await killsTotals(db, id, [WHOLE]))) || [];
    const own = range?.alliances.find((a) => a.unionId === unionId);
    gains.set(id, own?.gain ?? null);
  }
  return gains;
}

/** The player's `playerEventKills` from each event's Start to `end`, by event id; null where there is no such
 * range (several windows, not public) and for every event while paused, when nothing is read. At most four
 * selects per event. The player history and the desk's recruit check (issue 974) read it. */
export async function playerEventReads(
  db: Db,
  eventIds: readonly number[],
  uid: number,
  paused = false,
): Promise<Map<number, PlayerKills | null>> {
  const reads = new Map<number, PlayerKills | null>();
  for (const id of eventIds) {
    const read = paused ? null : await playerEventKills(db, id, uid, WHOLE);
    reads.set(id, read);
  }
  return reads;
}

/** The player's own known gain in each event, by event id, and whether its two readings list them in
 * different alliances. At most four selects per event. */
export async function playerEventGains(
  db: Db,
  eventIds: readonly number[],
  uid: number,
  paused = false,
) {
  if (!D173_FIGURES_ON) return undefined;
  const reads = await playerEventReads(db, eventIds, uid, paused);
  return new Map(
    [...reads].map(([id, read]) => {
      const m = read?.member;
      const gain = m?.gain ?? null;
      return [id, { gain, switched: m?.status === "switched" && gain !== null }] as const;
    }),
  );
}
