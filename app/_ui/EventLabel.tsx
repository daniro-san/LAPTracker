// How an event is named (D49): by its title, i.e. a manual round's name (D28) or the name the owner gave
// a scheduled event (D39), and by its weekday while a scheduled event keeps its generated name, which is
// English and says no more than the date. A manual round also carries the ✎ mark.
import type { Dictionary } from "@/lib/copy";
import { isGeneratedName } from "@/lib/schedule";
import { fill } from "@/lib/words";

import type { Crumb } from "./Breadcrumbs";
import type { Clock } from "./format";

export interface LabeledEvent {
  name: string;
  manual: boolean;
  eventAtUtc: Date;
}

/** The event's title, or null while it keeps its generated name. */
export const eventTitle = (e: { name: string; manual: boolean }) =>
  e.manual || !isGeneratedName(e.name) ? e.name : null;

/** An event that keeps its generated name, by its date: "Event · Sat, Nov 21". */
export const unnamedEvent = (at: Date, clock: Clock, copy: Dictionary) =>
  fill(copy.site.unnamedEvent, { day: clock.weekday(at) });

/** The one text for an event's label, wherever it is named in one line: its title, else its date. */
export const eventLabel = (e: LabeledEvent, clock: Clock, copy: Dictionary) =>
  eventTitle(e) ?? unnamedEvent(e.eventAtUtc, clock, copy);

/** `/events/[id]`'s breadcrumb (issue 1065): "Events › {event}", the way back to the list; `/` has none. */
export const eventCrumbs = (e: LabeledEvent, clock: Clock, copy: Dictionary): Crumb[] => [
  { key: "events", href: "/events", label: copy.site.events },
  { key: "event", label: eventLabel(e, clock, copy) },
];

/** The manual round's mark: a pen to the eye, the words to a screen reader. */
export function ManualMark({ copy }: { copy: Dictionary }) {
  return (
    <>
      <span aria-hidden="true">✎</span>
      <span className="sr-only">{copy.site.manualRound}: </span>
    </>
  );
}

export function EventLabel({
  event,
  clock,
  copy,
}: {
  event: LabeledEvent;
  clock: Clock;
  copy: Dictionary;
}) {
  return <>{eventLabel(event, clock, copy)}</>;
}
