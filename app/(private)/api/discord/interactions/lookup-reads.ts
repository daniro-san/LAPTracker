// What `/kills` and `/player` read (issue 922, D169): the public pages' shared reads (D143), and every
// player's newest name for the completion, kept the same way. Any write that changes a page's figures
// invalidates these too.
import {
  sharedEventAllianceLabels,
  sharedEvents,
  sharedKillsRange,
  sharedPlayer,
  sharedPlayerEvent,
  sharedRangeReads,
  sharedRead,
} from "@/app/_ui/public-reads";
import type { LookupReads } from "@/lib/private/lookup-reads";
import { playerNames } from "@/lib/queries/player-names";

export const lookupReads: LookupReads = {
  events: sharedEvents,
  alliances: sharedEventAllianceLabels,
  rangeReads: sharedRangeReads,
  killsRange: sharedKillsRange,
  names: () => sharedRead("player-names", [], playerNames),
  player: sharedPlayer,
  playerEvent: sharedPlayerEvent,
};
