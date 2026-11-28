"use client";

// Keeps an open page of a running event up to date (issue 931): the timing is `live-poll.ts`. A visible tab
// asks which reading is the newest (`/api/events/[id]/latest`, the shared cache) and refreshes when it is not
// the one its figures are from: a late sample or an End run early from /admin shows within about a minute of
// being stored, whatever the schedule says. It also refreshes when its words change though nothing is
// stored ("next reading" becomes "reading due"). Times are the server's, sent as waits, so a client clock
// that is ahead or behind does not matter. While no answer comes, a notice says that the page may be out of
// date; it is fixed, so it moves nothing. A refresh keeps the page's state and scroll position. The
// server stops rendering this component when nothing more can be stored, which stops it.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { startLivePoll } from "./live-poll";
import { useCopy } from "./LocaleProvider";

/** The event's newest reading; null when no answer came. Never throws: the next poll asks again. */
async function newestReading(eventId: number): Promise<string | null> {
  try {
    const res = await fetch(`/api/events/${eventId}/latest`, { cache: "no-store" });
    return res.ok ? ((await res.json()) as { reading: string }).reading : null;
  } catch {
    return null;
  }
}

export interface LiveRefreshProps {
  eventId: number;
  /** The newest reading of this page's figures; null when they came from different ones. */
  reading: string | null;
  renderedAt: string;
  /** When the page's words change though nothing is stored; null: they do not. */
  refreshAt: string | null;
  /** When to start to ask; null: now. */
  pollFrom: string | null;
  /** How often to ask; null: the usual. */
  everyMs: number | null;
  /** When to stop; null: never. */
  stopAt: string | null;
}

export function LiveRefresh({
  eventId,
  reading,
  renderedAt,
  refreshAt,
  pollFrom,
  everyMs,
  stopAt,
}: LiveRefreshProps) {
  const router = useRouter();
  const copy = useCopy();
  const [stale, setStale] = useState(false);
  useEffect(() => {
    const until = (at: string) => Math.max(0, Date.parse(at) - Date.parse(renderedAt));
    const poll = startLivePoll({
      reading,
      refreshInMs: refreshAt === null ? null : Math.max(1000, until(refreshAt)),
      pollInMs: pollFrom === null ? 0 : until(pollFrom),
      ...(everyMs !== null && { everyMs }),
      stopInMs: stopAt === null ? null : until(stopAt),
      newest: () => newestReading(eventId),
      refresh: () => router.refresh(),
      hidden: () => document.hidden,
      stale: setStale,
    });
    document.addEventListener("visibilitychange", poll.shown);
    window.addEventListener("online", poll.online);
    return () => {
      poll.stop();
      document.removeEventListener("visibilitychange", poll.shown);
      window.removeEventListener("online", poll.online);
    };
  }, [eventId, reading, renderedAt, refreshAt, pollFrom, everyMs, stopAt, router]);
  // Always there, so a screen reader hears the words when they come.
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-20">
      {stale && (
        <p className="border-t border-seal bg-paper px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] text-center text-sm font-medium text-ink">
          {copy.ledger.liveStale}
        </p>
      )}
    </div>
  );
}
