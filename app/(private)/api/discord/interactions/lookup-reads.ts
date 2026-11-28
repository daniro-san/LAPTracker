// What `/kills` and `/player` read (issue 922, D169): the public pages' shared reads (D143), and two reads of
// their own, kept the same way. The list of players' names is kept under a key that changes with the Starts,
// the Ends and the events shown, so a sample's invalidation costs one small read, not the list again.
import {
  sharedEventAllianceLabels,
  sharedEvents,
  sharedKillsRange,
  sharedPlayer,
  sharedPlayerEvent,
  sharedRangeReads,
  sharedRead,
} from "@/app/_ui/public-reads";
import { getAppContext } from "@/lib/app-context";
import { withOwnDb } from "@/lib/page";
import type { LookupReads } from "@/lib/private/lookup-reads";
import { playerNames, playerNamesKey } from "@/lib/queries/player-names";
import { staleReadings } from "@/lib/queries/stale-readings";

async function sharedNames() {
  const key = await sharedRead("player-names-key", [], playerNamesKey);
  const load = () => withOwnDb((db) => playerNames(db));
  return getAppContext().publicCache.read("player-names", [key], load, true);
}

export const lookupReads: LookupReads = {
  events: sharedEvents,
  alliances: sharedEventAllianceLabels,
  rangeReads: sharedRangeReads,
  killsRange: sharedKillsRange,
  staleReadings: (eventId, unionId) =>
    sharedRead("stale-readings", [eventId, unionId], (db) =>
      staleReadings(db, eventId, unionId ?? undefined),
    ),
  names: sharedNames,
  player: sharedPlayer,
  playerEvent: sharedPlayerEvent,
};
