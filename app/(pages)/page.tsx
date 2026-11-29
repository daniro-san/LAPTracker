// `/`: the home event's comparison (`homeEvent`: the newest event with data, D28; plan Phase 5), the same
// page as `/events/[id]`, its server-wide Kills by time included.
import type { Metadata } from "next";

import { EmptyEvents } from "@/app/_ui/EmptyEvents";
import { eventTitle, loadEventPage } from "@/app/_ui/event-page";
import { EventView } from "@/app/_ui/EventView";
import { killsRangeIn, ServerKillsByTime } from "@/app/_ui/KillsByTime";
import { requestClock, requestCopy } from "@/app/_ui/locale";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  // A chosen Kills by time range, search or page is not indexed, as on the event page.
  const noIndex = killsRangeIn(await searchParams) ? { robots: { index: false } } : {};
  return { ...(await eventTitle(await loadEventPage(null))), ...noIndex };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ events, homeId, page }, search, clock, copy] = await Promise.all([
    loadEventPage(null),
    searchParams,
    requestClock(),
    requestCopy(),
  ]);
  if (!page) return <EmptyEvents />;
  const { interval } = search;
  const drill = { path: "/", interval: typeof interval === "string" ? interval : undefined };
  const kills = (
    <ServerKillsByTime {...{ eventId: page.detail.id, path: "/", search, clock, copy }} />
  );
  return <EventView events={events} homeId={homeId} {...page} drill={drill} belowMovers={kills} />;
}
