// One alliance's reading for the tests that use no database: on time, with the tracker's own time as its
// slot's unless given; `members` null is a reading with no usable row.
import type { EventReading } from "../repo/event-readings";

export function readingOf(
  kind: EventReading["kind"],
  at: Date,
  members: EventReading["members"],
  o: Partial<EventReading> = {},
): EventReading {
  const usable = members !== null;
  const times = { dueAt: at, readAt: usable ? at : null, runEndedAt: at };
  return { kind, ...times, usable, version: usable ? 1 : null, members, ...o };
}
