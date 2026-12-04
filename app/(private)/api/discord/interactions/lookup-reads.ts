// What `/kills` and `/player` read (issue 922, D169): the public pages' shared reads (D143) and loaders, kills
// gains included (D173, app/_ui/event-gains.ts), and one read of their own, kept the same way. The list of
// players' names is kept under a key that changes with the Starts, the Ends and the events shown, so a sample's
// invalidation costs one small read, not the list again.
import { loadPlayerSteps } from "@/app/_ui/event-gains";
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
import { killsGainsPaused } from "@/lib/flags";
import { withOwnDb } from "@/lib/page";
import type { LookupReads } from "@/lib/private/lookup-reads";
import { playerNames, playerNamesKey } from "@/lib/queries/player-names";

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
  paused: killsGainsPaused,
  names: sharedNames,
  player: sharedPlayer,
  playerEvent: sharedPlayerEvent,
  playerSteps: loadPlayerSteps,
};
