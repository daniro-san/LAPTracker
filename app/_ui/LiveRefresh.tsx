"use client";

// Refreshes the route once, `at` minus `renderedAt` after it was rendered (the next slot's sample is due
// plus a minute; both times are the server's clock, so a client clock that is ahead or behind does not
// matter), not on a short fixed interval: samples change every 15 minutes (Neon Free). Every render brings
// a new `renderedAt`, which re-arms the timer even when `at` is unchanged (a refresh that came back
// before the sample was there). A hidden tab holds no timer; on return it refreshes once if the wait is
// over. A visible tab also asks once a minute which reading is the newest (`/api/events/[id]/latest`, no
// database read) and refreshes when it is not the one this page was rendered with: a late sample or an End
// run early from /admin shows within about a minute of being stored, whatever the schedule says (issue
// 931). A refresh keeps the page's state and scroll position. The server stops rendering this component when the event is no longer live, which stops it.
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** The shortest wait: a render that is already past `at` retries in a second, not in a tight loop. */
const MIN_WAIT_MS = 1000;
/** How often a visible tab asks for the newest reading. */
const POLL_MS = 60_000;

/** The event's newest reading; null when the answer did not come: the next poll asks again. */
async function newestReading(eventId: number): Promise<string | null> {
  try {
    const res = await fetch(`/api/events/${eventId}/latest`, { cache: "no-store" });
    return res.ok ? ((await res.json()) as { reading: string }).reading : null;
  } catch {
    return null;
  }
}

export function LiveRefresh({
  at,
  renderedAt,
  eventId,
  reading,
}: {
  at: string;
  renderedAt: string;
  eventId: number;
  /** The newest reading when this page was rendered. */
  reading: string | null;
}) {
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      if (document.hidden) return;
      const newest = await newestReading(eventId);
      if (!stopped && newest !== null && newest !== reading) router.refresh();
    };
    const timer = setInterval(() => void poll(), POLL_MS);
    const onVisibility = () => void poll();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [eventId, reading, router]);
  useEffect(() => {
    const deadline = Date.now() + Math.max(MIN_WAIT_MS, Date.parse(at) - Date.parse(renderedAt));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      timer = setTimeout(() => router.refresh(), Math.max(0, deadline - Date.now()));
    };
    const onVisibility = () => {
      if (document.hidden) clearTimeout(timer);
      else arm();
    };
    arm();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [at, renderedAt, router]);
  return null;
}
