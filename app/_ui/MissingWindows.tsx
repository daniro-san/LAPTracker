// An event with several windows whose readings fall short (D160 amendment, 2026-11-28c): every page that shows
// the event says which window is missing, so the windows that were read are never taken for the whole event,
// and which lacks an alliance, so its blank changes have a reason. A page left open refreshes itself when time
// alone can change that.
import { getAppContext } from "@/lib/app-context";
import type { Dictionary } from "@/lib/copy";
import type { ListedEvent } from "@/lib/queries";
import { fill } from "@/lib/words";

import { eventLabel } from "./EventLabel";
import type { Clock } from "./format";
import { LiveRefresh } from "./LiveRefresh";

/** Each event's line for its missing windows, and one for each of its incomplete or interrupted ones, with the event's name when `clock` is given (a page that
 * shows several events); nothing when none has one. */
export function MissingWindows({
  events,
  clock,
  copy,
}: {
  events: readonly ListedEvent[];
  clock?: Clock;
  copy: Dictionary;
}) {
  const changes = events.flatMap((e) => e.gapsChangeAt ?? []).sort((a, b) => +a - +b);
  const notes = events.flatMap((e) =>
    (
      [
        ["✗", e.missingWindows ? [e.missingWindows.join(", ")] : [], copy.status.windowsMissing],
        ["○", e.partialWindows ?? [], copy.status.windowsPartial],
      ] as const
    ).flatMap(([mark, windows, text]) =>
      windows.map((n) => (
        <p key={`${e.id}${mark}${n}`} className="my-2 text-body-sm font-medium text-seal">
          <span aria-hidden="true">{mark} </span>
          {clock && <bdi>{eventLabel(e, clock, copy)}: </bdi>}
          {fill(text, { n })}
        </p>
      )),
    ),
  );
  return (
    <>
      {notes}
      {changes[0] && (
        <LiveRefresh
          at={changes[0].toISOString()}
          renderedAt={getAppContext().now().toISOString()}
        />
      )}
    </>
  );
}
