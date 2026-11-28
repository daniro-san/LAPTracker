// The reads `/kills` and `/player` answer from (issue 922, D169): the public pages' own reads and shared
// cache entries (D143), handed in by the interactions route, so an answer and its page show the same
// figures. Public reads only: nothing of a workspace and no blocked roster key.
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
  /** The readings that got data too old to use (lib/queries/stale-readings.ts), by snapshot id. */
  staleReadings(eventId: number, unionId: number | null): Promise<number[]>;
  names(): Promise<PlayerNames>;
  player(uid: number): Promise<{ history: PlayerHistory } | null>;
  playerEvent(uid: number, eventId: number): Promise<PlayerEventReading[] | null>;
}
