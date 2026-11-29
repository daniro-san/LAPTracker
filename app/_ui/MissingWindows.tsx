// An event with several windows that lacks one's Start or End (D160 amendment, 2026-11-28c): every page that
// shows the event says so, so the windows that were read are never taken for the whole event.
import type { Dictionary } from "@/lib/copy";
import type { listEvents } from "@/lib/queries";
import { fill } from "@/lib/words";

import { eventLabel } from "./EventLabel";
import type { Clock } from "./format";

type Listed = Awaited<ReturnType<typeof listEvents>>[number];

/** One line per event in `events` that lacks a window, with its name when `clock` is given (a page that shows
 * several events); nothing when none does. */
export function MissingWindows({
  events,
  clock,
  copy,
}: {
  events: readonly Listed[];
  clock?: Clock;
  copy: Dictionary;
}) {
  return events.map(
    (e) =>
      e.missingWindows && (
        <p key={e.id} className="my-2 text-body-sm font-medium text-seal">
          <span aria-hidden="true">✗ </span>
          {clock && <bdi>{eventLabel(e, clock, copy)}: </bdi>}
          {fill(copy.status.windowsMissing, { n: e.missingWindows.join(", ") })}
        </p>
      ),
  );
}
