// The reads `/kills` and `/player` answer from (issue 922, D169): the public pages' own reads and shared
// cache entries (D143), handed in by the interactions route, so an answer and its page show the same
// figures. Public reads only: nothing of a workspace and no blocked roster key. Kills gained are D173's, through
// the same loaders as Kills by time and "Through the event"; `paused` is the `kills-gained-paused` flag, read for
// each answer through lib/flags.ts (whose short cache the pages share); nothing here keeps it.
import type { PlayerStep } from "../kills";
import type {
  EventSummary,
  KillsRange,
  PlayerEventReading,
  PlayerHistory,
  RangeRead,
} from "../queries";
import type { PlayerNames } from "../queries/player-names";

/** A public event: never a rehearsal or an admin-only round (`publicEvent`). `sampled`: it has 15-minute
 * readings. */
export type LookupEvent = EventSummary & { sampled: boolean };

export interface LookupAlliance {
  id: number;
  tag: string;
  name: string;
}

export interface LookupReads {
  events(): Promise<LookupEvent[]>;
  alliances(eventId: number): Promise<LookupAlliance[]>;
  rangeReads(eventId: number, unionId: number | null): Promise<RangeRead[] | null>;
  killsRange(
    eventId: number,
    from: RangeRead,
    to: RangeRead,
    unionId: number | null,
  ): Promise<KillsRange>;
  /** D173 point 8: every kills gain is paused, so not known. */
  paused(): Promise<boolean>;
  names(): Promise<PlayerNames>;
  player(uid: number): Promise<{ history: PlayerHistory } | null>;
  playerEvent(uid: number, eventId: number): Promise<PlayerEventReading[] | null>;
  /** The player page's D173 kills gains through the event (`loadPlayerSteps`); none while paused. */
  playerSteps(uid: number, eventId: number): Promise<readonly PlayerStep[] | undefined>;
}
