// The refresh of a page that shows a running event (issue 931), from the event's progress. It is there while a
// new reading can come, and while the page's reads disagree: figures of two readings, or reads of which only
// some have the End. The next poll then refreshes the page.
import type { EventProgress } from "@/lib/queries";

import { LiveRefresh } from "./LiveRefresh";

const iso = (at: Date | undefined) => at?.toISOString() ?? null;

/** The poll plan as props; null: ask now, as often as usual. */
const timesOf = (poll: EventProgress["poll"]) => ({
  refreshAt: iso(poll?.refreshAt),
  pollFrom: iso(poll?.pollFrom),
  everyMs: poll?.everyMs ?? null,
  stopAt: iso(poll?.stopAt),
});

export function LivePage({
  eventId,
  progress,
  keys = [],
  ends,
}: {
  eventId: number;
  progress: EventProgress | null;
  /** The newest reading (`readingKey`) read before the page's other figures. */
  keys?: (string | null)[];
  /** Whether each of the page's other reads has the End: the event list, the stored figures. */
  ends: boolean[];
}) {
  if (!progress) return null;
  const { poll, key } = progress;
  const agree = ends.every((end) => end === progress.ended);
  if (!poll && agree) return null;
  return (
    <LiveRefresh
      eventId={eventId}
      reading={agree && keys.every((k) => k === key) ? key : null}
      renderedAt={progress.asOf.toISOString()}
      {...timesOf(agree ? poll : null)}
    />
  );
}
