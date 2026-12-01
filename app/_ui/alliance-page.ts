// The alliance page's data (`/events/[id]/alliances/[unionId]`), loaded once per request for both the page and
// its <title> (React `cache`).
import { cache } from "react";

import { getAppContext } from "@/lib/app-context";
import { killsGainsPaused } from "@/lib/flags";
import { ownMembers, type KillsResult, type OwnList } from "@/lib/kills";
import { withPageDb } from "@/lib/page";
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
import { readingKey } from "@/lib/queries/live";
import { gapsBefore, latestSamples, withLatest } from "@/lib/queries/so-far";

import { loadEventGains } from "./event-gains";
import { liveOf, type Live } from "./event-page";
import { sharedEvents } from "./public-reads";

type Detail = NonNullable<Awaited<ReturnType<typeof getAllianceDetail>>>;

/** The alliance's roster change from Start to End (D69 amendment, 2026-11-21); undefined before the End. */
async function changeOf(
  db: Parameters<typeof rosterChanges>[0],
  events: Awaited<ReturnType<typeof sharedEvents>>,
  eventId: number,
  unionId: number,
  between: Awaited<ReturnType<typeof eventBetweenIds>>,
) {
  const phases = events.find((e) => e.id === eventId)?.snapshots ?? [];
  const [b, a] = (["before", "after"] as const).map((p) => phases.find((s) => s.phase === p));
  if (!b || !a) return undefined;
  const ids = { before: b.id, after: a.id, between };
  return (await rosterChanges(db, eventId, ids, unionId)).get(unionId);
}

/** With no End (issue 931): the event's progress, the alliance's standing so far, and the page's detail with
 * its latest usable reading in the End's place. The same reading as the standing's, so the two agree. */
async function soFarOfAlliance(
  db: Parameters<typeof rosterChanges>[0],
  live: Live | null,
  stored: Detail,
  eventId: number,
  unionId: number,
) {
  if (!live?.soFar || stored.after) return null;
  const standing = live.progress.standings.find((s) => s.unionId === unionId);
  const at = standing?.usable ? standing.at : null;
  const [latest] = at ? await latestSamples(db, eventId, { unionId, at }) : [];
  if (!latest) return { ...live, at: null, change: null, detail: stored };
  const gaps = await gapsBefore(db, eventId, latest.window);
  return {
    ...live,
    at,
    change: standing?.change ?? null,
    detail: withLatest(stored, latest, gaps(latest.window)),
  };
}

/** The alliance's own list of D173's kills gained; with no result, nobody is compared. */
const ownList = (gains: KillsResult | null, unionId: number): OwnList =>
  gains ? ownMembers(gains, unionId) : { covers: null, members: [] };

/** Shared by the page and its <title> within one request. */
export const loadAlliance = cache((eventId: number, unionId: number) =>
  withPageDb(async (db) => {
    // The list, then the key, before any figure: what is stored while the figures are read is then newer than
    // both, and the page's poll shows it (LivePage). The list holds every public event.
    const events = await sharedEvents();
    const event = events.find((e) => e.id === eventId);
    if (!event) return null;
    const key = await readingKey(db, eventId);
    const detail = await getAllianceDetail(db, eventId, unionId);
    if (!detail) return null;
    const live = await liveOf(event);
    const between = await eventBetweenIds(db, eventId);
    const [history, names, ranks, statement, change] = await Promise.all([
      allianceHistory(db, unionId, await killsGainsPaused()),
      allianceNames(db, [unionId]),
      eventRanks(db, eventId),
      allianceStatement(db, unionId),
      changeOf(db, events, eventId, unionId, between),
    ]);
    const phases = event.snapshots;
    const start = phases.find((s) => s.phase === "before");
    const soFar = await soFarOfAlliance(db, live, detail, eventId, unionId);
    const gains = await loadEventGains(eventId);
    const ownKills = gains === undefined ? undefined : ownList(gains, unionId);
    return {
      // D173's kills gained, the event page's own (`loadEventGains`); undefined while it is off.
      gains,
      key,
      live,
      change,
      // What is stored; `soFar.detail` is what the page shows while there is no End. The link preview has no
      // room for "So far", so it keeps the stored figures.
      detail,
      soFar,
      events,
      homeId: homeEvent(events, new Date(), getAppContext().env.SNAPSHOT_WINDOW_MIN)?.id ?? null,
      history,
      names: names.get(unionId) ?? [],
      ledger: ranks.get(unionId),
      statement,
      phases,
      // D173: its own members' Kills list from the same gains; `covers` says who its places are among.
      movers: withMemberKills(
        soFar && start
          ? await memberMoversSoFar(db, eventId, start.id, unionId)
          : await memberMovers(db, phases, between, unionId),
        gains,
        unionId,
      ),
      killsCovers: ownKills?.covers,
      // D173: the Members list's ± Kills and its order, from the same gains.
      ownKills,
    };
  }),
);
