// The public pages' reads that every viewer shares until the next write (D143): each goes through
// AppContext.publicCache under the `reads` tag. Each load opens its own connection (withOwnDb), never the
// request's: Next re-reads an expired entry in the background, after the request's Pool is closed. Only
// rows go in; what depends on `now` (the home event, the banner's "down") is computed per request.
import { getAppContext } from "@/lib/app-context";
import type { Db } from "@/lib/db";
import { killsGainsPaused } from "@/lib/flags";
import { withOwnDb } from "@/lib/page";
import {
  allianceStanding,
  alliancePage,
  killsRange,
  listEvents,
  playerHistory,
  playerEventReadings,
  playerInAlliance,
  playerProgress,
  racePace,
  rangeReads,
  type RangeRead,
  recruitingAlliances,
  upstreamRows,
} from "@/lib/queries";
import { allianceList, allianceOnBoard, eventAllianceIds } from "@/lib/queries/alliance-list";
import { sampledEventIds } from "@/lib/queries/fight-clock";
import { rangeFromGains } from "@/lib/queries/kills-range-gains";
import { allianceNames } from "@/lib/queries/names";
import { lastChange, needsFreshRead, readWindows, withGaps } from "@/lib/queries/window-gaps";

import { loadRangeGains } from "./event-gains";

/** `load`'s value under `name` and `key`, shared by every viewer until the next write. A key holds
 * ids, days and fixed names only (D143). */
export const sharedRead = <T>(
  name: string,
  key: readonly (string | number | boolean | null)[],
  load: (db: Db) => Promise<T>,
) => getAppContext().publicCache.read(name, key, () => withOwnDb(load));

/** The public events with their phase rows: every page's header and the home event's input. `sampled`: the
 * event has a 15-minute reading, so the header lists the fight clock (issue 473). A sample's run
 * invalidates `reads` (lib/run.ts), so the first sample shows on the next view. The windows' gaps (D160) are
 * worked out per request, from a `now` taken before its reads. Only a run that ends clears the cache, so:
 * - A list read before the last moment when time alone changes the answer (`lastChange`) may be from before a
 *   killed run. The windows then come from their own shared read, whose key is that moment.
 * - For 150 s after a reading closes, even that read may be out of date (`needsFreshRead`). The view then reads
 *   the windows again, without keeping them; views at the same time share the read. Its key is that moment
 *   too, so no view joins a read that began before the last reading closed. */
export async function sharedEvents() {
  const { env, now: clock, publicCache } = getAppContext();
  const now = clock();
  const windowMin = env.SNAPSHOT_WINDOW_MIN;
  const { at, list } = await sharedRead("events", [], async (db) => {
    const readAt = clock();
    const [events, sampled] = await Promise.all([listEvents(db), sampledEventIds(db)]);
    return { at: readAt, list: events.map((e) => ({ ...e, sampled: sampled.has(e.id) })) };
  });
  const changed = Math.max(
    0,
    ...list.map(({ windowReads: w }) => (w ? lastChange(w, now, windowMin) : 0)),
  );
  // Its entries, not the Map: the cache keeps JSON.
  const load = async () => withOwnDb(async (db) => [...(await readWindows(db))]);
  const withReads = (reads: Awaited<ReturnType<typeof load>>) => {
    const byId = new Map(reads);
    return list.map((e) => ({ ...e, windowReads: byId.get(e.id) }));
  };
  const events =
    changed > at.getTime()
      ? withReads(await publicCache.read("window-reads", [changed], load))
      : list;
  const unsure = events.some(({ windowReads: w }) => w && needsFreshRead(w, now, windowMin));
  const sure = unsure ? withReads(await publicCache.join("window-reads", [changed], load)) : events;
  return sure.map((e) => withGaps(e, now, windowMin));
}

/** /alliances: the newest board, one page of it. Kept under the page it shows (`asked` clamped to the pages
 * there are, from page 1's entry), so a made-up `?page=` adds no entry. */
export async function sharedAllianceList(asked: number) {
  const first = await sharedRead("alliance-list", [1], (db) => allianceList(db, 1));
  const page = Math.min(Math.max(1, asked), first.pages);
  return page === 1 ? first : sharedRead("alliance-list", [page], (db) => allianceList(db, page));
}

/** /alliances' "Alliances recruiting" (issue 792), keyed by the server day: a new day drops the reads that
 * went stale. The daily read and the details lookup write `daily_rosters` and invalidate `reads`. */
export const sharedRecruiting = (today: string) =>
  sharedRead("recruiting", [today], (db) => recruitingAlliances(db, today));

/** /alliances' "Race to #1" (issue 285). The daily read and the details lookup write `daily_rosters` and
 * invalidate `reads`; the tracked set is written by the same tick. */
export const sharedRace = () => sharedRead("race", [], racePace);

/** The event's alliance page's "Standing over time" (D90): the same for every alliance. Keyed by the UTC day,
 * which sets its 90 days (`dailyAlliances`); "no standing" is kept too. The daily read writes `daily_rosters`
 * and invalidates `reads`. */
export const sharedStanding = async (now: Date) =>
  (
    await sharedRead("standing", [now.toISOString().slice(0, 10)], async (db) => ({
      standing: await allianceStanding(db, now),
    }))
  ).standing;

/** The alliances an event read: which list rows link into it. */
export const sharedEventAllianceIds = (eventId: number) =>
  sharedRead("event-alliances", [eventId], (db) => eventAllianceIds(db, eventId));

/** Each alliance an event read with its newest tag and name: a fight-clock slot's split names them. */
export const sharedEventAllianceLabels = (eventId: number) =>
  sharedRead("event-alliance-labels", [eventId], async (db) => {
    const names = await allianceNames(db, await eventAllianceIds(db, eventId));
    return [...names].flatMap(([id, list]) => {
      const last = list.at(-1);
      return last ? [{ id, tag: last.tag, name: last.name }] : [];
    });
  });

/** A player page's reads: the history, the progress and the newest daily read's alliance, rank and quest
 * points (issue 824); null (never kept) for an unknown uid. Its link preview card reads the same entry (issue
 * 830). */
export const sharedPlayer = async (uid: number) => {
  const paused = await killsGainsPaused();
  return sharedRead("player", [uid, paused], async (db) => {
    const history = await playerHistory(db, uid, paused);
    if (!history) return null;
    const [progress, read] = await Promise.all([
      playerProgress(db, uid),
      playerInAlliance(db, uid),
    ]);
    return { history, progress, read };
  });
};

/** A player's readings through one event ("Through the event"): only that player's might and kills; null
 * when the player was not read in it. Asked only for a known player and a listed event, so the null is kept
 * too: a player who is not in the running event costs one read, not one per view. */
export const sharedPlayerEvent = async (uid: number, eventId: number) =>
  (
    await sharedRead("player-event", [uid, eventId], async (db) => ({
      readings: await playerEventReadings(db, eventId, uid),
    }))
  ).readings;

/** The alliance page's rows and its ranks board line, for the page and its link preview (#1010); null (never
 * kept) for an alliance with neither. `lookup`: the time of today's lookup, so its answer shows at once. */
export const sharedAlliancePage = (unionId: number, lookup: number | null) =>
  sharedRead("alliance-page", [unionId, lookup], async (db) => {
    const [page, board] = await Promise.all([
      alliancePage(db, unionId),
      allianceOnBoard(db, unionId),
    ]);
    return page || board ? { page, board } : null;
  });

/** The alliance history page's link preview card (issue 830): its newest tag and name and its ranks board
 * row; null (never kept) for an alliance with neither. */
export const sharedAllianceCard = (unionId: number) =>
  sharedRead("alliance-card", [unionId], async (db) => {
    const [board, names] = await Promise.all([
      allianceOnBoard(db, unionId),
      allianceNames(db, [unionId]),
    ]);
    const last = names.get(unionId)?.at(-1);
    if (!board && !last) return null;
    return { board, tag: board?.tag ?? last?.tag ?? null, name: board?.name ?? last?.name ?? null };
  });

/** Kills by time: the event's readings, with whether `unionId` (null: any alliance) was read at each. A
 * sample's run invalidates `reads`, so a new slot shows on the next view. */
export const sharedRangeReads = (eventId: number, unionId: number | null) =>
  sharedRead("range-reads", [eventId, unionId], (db) =>
    rangeReads(db, eventId, unionId ?? undefined),
  );

const todayRange = (eventId: number, from: RangeRead, to: RangeRead, unionId: number | null) =>
  sharedRead("kills-range", [eventId, from.key, to.key, unionId], (db) =>
    killsRange(db, eventId, from, to, unionId ?? undefined),
  );

/** Kills by time between two of those readings, for one alliance or the server (null). Only readings from
 * `sharedRangeReads` reach it, so a made-up URL adds no entry. While `D173_FIGURES_ON` is on, its gains are
 * D173's for the same readings (`rangeFromGains`). */
export async function sharedKillsRange(
  eventId: number,
  from: RangeRead,
  to: RangeRead,
  unionId: number | null,
) {
  const gains = await loadRangeGains(eventId, from.key, to.key);
  if (gains === undefined) return todayRange(eventId, from, to, unionId);
  return rangeFromGains(gains, await todayRange(eventId, from, to, null), unionId);
}

/** The upstream banner's rows; "down" is computed from them per request (upstreamStatusOf). */
export const sharedUpstreamRows = () => sharedRead("upstream", [], upstreamRows);
