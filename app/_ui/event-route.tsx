// The event page both routes serve: `/` (`id` null, the home event: the newest with data, D28) and
// `/events/[id]`. Each route file only says which event it loads and its own path, so the two cannot drift
// apart: blocks, title, link preview and noindex all come from here.
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EmptyEvents } from "@/app/_ui/EmptyEvents";
import { loadEventGains } from "@/app/_ui/event-gains";
import { eventTitle, loadEventPage } from "@/app/_ui/event-page";
import { comparisonRows } from "@/app/_ui/event-rows";
import { EventView } from "@/app/_ui/EventView";
import { killsRangeIn, ServerKillsByTime } from "@/app/_ui/KillsByTime";
import { cardText, eventCard } from "@/app/_ui/link-card-facts";
import { notFoundTitle, requestClock, requestCopy, requestLocale } from "@/app/_ui/locale";
import { cardPreview } from "@/app/_ui/preview";

type Search = Record<string, string | string[] | undefined>;

export async function eventRouteMetadata(
  id: number | null,
  searchParams: Promise<Search>,
): Promise<Metadata> {
  // A chosen Kills by time range, search or page is not indexed, as on the alliance page.
  const noIndex = killsRangeIn(await searchParams) ? { robots: { index: false } } : {};
  const loaded = await loadEventPage(id);
  if (!loaded.page) return id === null ? {} : notFoundTitle();
  const { detail, changes, names, ranks } = loaded.page;
  const [meta, copy, locale, gains] = await Promise.all([
    eventTitle(loaded),
    requestCopy(),
    requestLocale(),
    loadEventGains(detail.id),
  ]);
  // The ledger's first rows, as the page orders them, with its kills gained (D173 point 7), are the link
  // preview's facts (issue 830).
  const rows = comparisonRows(detail.snapshots, changes, names, ranks, copy, detail.between, gains);
  const title = String(meta.title);
  const facts = cardText(eventCard(title, null, rows, locale));
  return { ...meta, ...cardPreview(`/img/card/event/${detail.id}`, title, facts), ...noIndex };
}

/** `path` is the page's own address, without the query. No event: the empty page at home, a 404 otherwise. */
export async function EventRoute({
  id,
  path,
  searchParams,
}: {
  id: number | null;
  path: string;
  searchParams: Promise<Search>;
}) {
  const [{ events, homeId, page }, search, clock, copy] = await Promise.all([
    loadEventPage(id),
    searchParams,
    requestClock(),
    requestCopy(),
  ]);
  if (!page) return id === null ? <EmptyEvents /> : notFound();
  const { interval } = search;
  const drill = { path, interval: typeof interval === "string" ? interval : undefined };
  // The server-wide Kills by time (2026-11-28): every tracked alliance's members in one ranked list.
  const kills = <ServerKillsByTime {...{ eventId: page.detail.id, path, search, clock, copy }} />;
  // EventView reads the live section: which cache entry it uses depends on the page's End (issue 327).
  return <EventView events={events} homeId={homeId} {...page} drill={drill} belowMovers={kills} />;
}
