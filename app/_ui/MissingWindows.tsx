// An event with several windows whose readings fall short (D160 amendment, 2026-11-28c): every page that shows
// the event says which window is missing, so the windows that were read are never taken for the whole event,
// and which lacks an alliance, so its blank changes have a reason.
import type { Dictionary } from "@/lib/copy";
import type { listEvents } from "@/lib/queries";
import { fill } from "@/lib/words";

import { eventLabel } from "./EventLabel";
import type { Clock } from "./format";

type Listed = Awaited<ReturnType<typeof listEvents>>[number];

/** A line per kind of gap of each event in `events`, with the event's name when `clock` is given (a page that
 * shows several events); nothing when none has one. */
export function MissingWindows({
  events,
  clock,
  copy,
}: {
  events: readonly Listed[];
  clock?: Clock;
  copy: Dictionary;
}) {
  return events.flatMap((e) =>
    (
      [
        ["✗", e.missingWindows, copy.status.windowsMissing],
        ["○", e.partialWindows, copy.status.windowsPartial],
      ] as const
    ).map(
      ([mark, windows, text]) =>
        windows && (
          <p key={`${e.id}${mark}`} className="my-2 text-body-sm font-medium text-seal">
            <span aria-hidden="true">{mark} </span>
            {clock && <bdi>{eventLabel(e, clock, copy)}: </bdi>}
            {fill(text, { n: windows.join(", ") })}
          </p>
        ),
    ),
  );
}
