// The alliance page's data (`/events/[id]/alliances/[unionId]`), loaded once per request for both the page and
// its <title> (React `cache`).
import { cache } from "react";

import { getAppContext } from "@/lib/app-context";
import type { Db } from "@/lib/db";
import { killsGainsPaused } from "@/lib/flags";
import { ownMembers, type KillsResult, type OwnList } from "@/lib/kills";
import {
  allianceHistory,
  allianceNames,
  allianceStatement,
  eventBetweenIds,
  eventRanks,
  getAllianceDetail,
  homeEvent,
  memberMovers,
  memberMoversSoFar,
  rosterChanges,
  withMemberKills,
} from "@/lib/queries";
import { gapsBefore, latestSamples, withLatest } from "@/lib/queries/so-far";

import { loadEventGains } from "./event-gains";
import { liveOf, newestReading, type Live } from "./event-page";
import { sharedEvents, sharedRead } from "./public-reads";

type Detail = NonNullable<Awaited<ReturnType<typeof getAllianceDetail>>>;

/** The alliance's roster change from Start to End (D69 amendment, 2026-11-21); undefined before the End. */
async function changeOf(
  db: Db,
  { id: eventId, snapshots: phases }: Awaited<ReturnType<typeof sharedEvents>>[number],
  unionId: number,
  between: Awaited<ReturnType<typeof eventBetweenIds>>,
) {
  const [b, a] = (["before", "after"] as const).map((p) => phases.find((s) => s.phase === p));
  if (!b || !a) return undefined;
  const ids = { before: b.id, after: a.id, between };
  return (await rosterChanges(db, eventId, ids, unionId)).get(unionId);
}

/** With no End (issue 931): the event's progress, the alliance's standing so far, and the page's detail with
 * its latest usable reading in the End's place. The same reading as the standing's, so the two agree. Its rows
 * are shared until the next write (D143), under the standing's time. */
async function soFarOfAlliance(
  live: Live | null,
  stored: Detail,
  eventId: number,
  unionId: number,
) {
  if (!live?.soFar || stored.after) return null;
  const standing = live.progress.standings.find((s) => s.unionId === unionId);
  const at = standing?.usable ? standing.at : null;
  const { latest, gaps } = at
    ? await sharedRead("alliance-so-far", [eventId, unionId, at.getTime()], async (db) => {
        const [first = null] = await latestSamples(db, eventId, { unionId, at });
        const before = first && (await gapsBefore(db, eventId, first.window))(first.window);
        return { latest: first, gaps: before ?? [] };
      })
    : { latest: null, gaps: [] };
  if (!latest) return { ...live, at: null, change: null, detail: stored };
  return {
    ...live,
    at,
    change: standing?.change ?? null,
    detail: withLatest(stored, latest, gaps),
  };
}

/** The alliance's own list of D173's kills gained; with no result, nobody is compared. */
const ownList = (gains: KillsResult | null, unionId: number): OwnList =>
  gains ? ownMembers(gains, unionId) : { covers: null, members: [] };

/** The detail as the shared cache keeps it: its Maps go as their entries (JSON). */
const stored = ({ rolesBefore, rolesAfter, gaps, ...rest }: Detail) => ({
  ...rest,
  rolesBefore: [...rolesBefore],
  rolesAfter: [...rolesAfter],
  ...(gaps && { gaps: [...gaps] }),
});

const restored = ({
  rolesBefore,
  rolesAfter,
  gaps,
  ...rest
}: ReturnType<typeof stored>): Detail => ({
  ...rest,
  rolesBefore: new Map(rolesBefore),
  rolesAfter: new Map(rolesAfter),
  ...(gaps && { gaps: new Map(gaps) }),
});

/**
 * The alliance's rows in one event, shared until the next write (D143). `soFar`: the page shows the figures so
 * far (no End), so its members move from the Start to their latest samples. Null (never kept): the alliance has
 * no row in the event.
 */
async function allianceReads(
  db: Db,
  event: Awaited<ReturnType<typeof sharedEvents>>[number],
  unionId: number,
  paused: boolean,
  soFar: boolean,
) {
  const eventId = event.id;
  const detail = await getAllianceDetail(db, eventId, unionId);
  if (!detail) return null;
  const between = await eventBetweenIds(db, eventId);
  const [history, names, ranks, statement, change] = await Promise.all([
    allianceHistory(db, unionId, paused),
    allianceNames(db, [unionId]),
    eventRanks(db, eventId),
    allianceStatement(db, unionId),
    changeOf(db, event, unionId, between),
  ]);
  const start = event.snapshots.find((s) => s.phase === "before");
  const movers =
    soFar && !detail.after && start
      ? await memberMoversSoFar(db, eventId, start.id, unionId)
      : await memberMovers(db, event.snapshots, between, unionId);
  return {
    detail: stored(detail),
    history,
    names: names.get(unionId) ?? [],
    ledger: ranks.get(unionId),
    statement,
    change,
    movers,
  };
}

/** Shared by the page and its <title> within one request. */
export const loadAlliance = cache(async (eventId: number, unionId: number) => {
  // The list, then the key, before any figure: what is stored while the figures are read is then newer than
  // both, and the page's poll shows it (LivePage). The list holds every public event.
  const events = await sharedEvents();
  const event = events.find((e) => e.id === eventId);
  if (!event) return null;
  const key = await newestReading(eventId);
  const [live, paused] = await Promise.all([liveOf(event), killsGainsPaused()]);
  const soFarView = live?.soFar === true;
  const read = await sharedRead("event-alliance", [eventId, unionId, paused, soFarView], (db) =>
    allianceReads(db, event, unionId, paused, soFarView),
  );
  if (!read) return null;
  const { detail: kept, movers, ...rest } = read;
  const detail = restored(kept);
  const soFar = await soFarOfAlliance(live, detail, eventId, unionId);
  const gains = await loadEventGains(eventId);
  const ownKills = gains === undefined ? undefined : ownList(gains, unionId);
  return {
    ...rest,
    // D173's kills gained, the event page's own (`loadEventGains`); undefined while it is off.
    gains,
    key,
    live,
    // What is stored; `soFar.detail` is what the page shows while there is no End. The link preview has no
    // room for "So far", so it keeps the stored figures.
    detail,
    soFar,
    events,
    homeId: homeEvent(events, new Date(), getAppContext().env.SNAPSHOT_WINDOW_MIN)?.id ?? null,
    phases: event.snapshots,
    // D173: its own members' Kills list from the same gains; `covers` says who its places are among.
    movers: withMemberKills(movers, gains, unionId),
    killsCovers: ownKills?.covers,
    // D173: the Members list's ± Kills and its order, from the same gains.
    ownKills,
  };
});
