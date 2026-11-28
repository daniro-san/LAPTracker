// The link pair between an alliance's own page and its page for an event (issue 898): "In <event> →" in the
// alliance page's head, "Alliance page →" in the event's alliance page head. Small, 44 px to touch.
import { TextLink } from "@/lib/brand/components/TextLink";
import type { Dictionary } from "@/lib/copy";
import { fill } from "@/lib/words";

import { eventLabel, type LabeledEvent } from "./EventLabel";
import type { Clock } from "./format";

const LINK = "inline-flex min-h-11 items-center px-2 text-sm font-medium";

/** On the alliance page: this alliance's page for the newest event that read it. */
export function InEventLink({
  event,
  unionId,
  clock,
  copy,
}: {
  /** Undefined: no event read this alliance, so no link. */
  event: (LabeledEvent & { id: number }) | undefined;
  unionId: number;
  clock: Clock;
  copy: Dictionary;
}) {
  if (!event) return null;
  return (
    <TextLink href={`/events/${event.id}/alliances/${unionId}`} className={LINK}>
      {fill(copy.alliancePage.inEvent, { event: eventLabel(event, clock, copy) })}{" "}
      <span aria-hidden="true">&nbsp;→</span>
    </TextLink>
  );
}

/** On the event's alliance page: the alliance's own page. */
export function AlliancePageLink({ unionId, copy }: { unionId: number; copy: Dictionary }) {
  return (
    <TextLink href={`/alliances/${unionId}`} className={LINK}>
      {copy.alliancePage.alliancePage} <span aria-hidden="true">&nbsp;→</span>
    </TextLink>
  );
}
