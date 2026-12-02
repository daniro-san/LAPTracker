// `/events[?page=n]` (issue 899): every public event, newest first, EVENTS_PER_PAGE a page. A row is the
// event's title (or its date while it keeps its generated name, D49), its type (a KvK with where it was
// fought, D174) and date, and the home event's "latest" or an upcoming event's "upcoming"; the whole row
// links to the event's page.
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyEvents } from "@/app/_ui/EmptyEvents";
import { eventIndexPage, kvkFought } from "@/app/_ui/event-index";
import { eventTitle, ManualMark } from "@/app/_ui/EventLabel";
import { requestClock, requestCopy } from "@/app/_ui/locale";
import { pageMain } from "@/app/_ui/page-frame";
import { Pager } from "@/app/_ui/Pager";
import { sharedEvents } from "@/app/_ui/public-reads";
import { SiteFooter } from "@/app/_ui/SiteFooter";
import { SiteHeader } from "@/app/_ui/SiteHeader";
import { getEnv } from "@/lib/env";
import { homeEvent } from "@/lib/queries";

type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  const copy = await requestCopy();
  return { title: `${copy.site.events} · ${copy.site.name}`, description: copy.eventIndex.lead };
}

export default async function EventsPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const asked = typeof sp.page === "string" && /^\d{1,4}$/.test(sp.page) ? Number(sp.page) : 1;
  const [events, clock, copy] = await Promise.all([sharedEvents(), requestClock(), requestCopy()]);
  if (events.length === 0) return <EmptyEvents />;
  const env = getEnv();
  const homeId = homeEvent(events, new Date(), env.SNAPSHOT_WINDOW_MIN)?.id ?? null;
  const { rows, page, pages } = eventIndexPage(events, asked, env, new Date());
  const kinds = {
    manual: copy.site.manualRound,
    kvk: copy.eventIndex.kvk,
    originOfChaos: copy.eventIndex.originOfChaos,
  };
  return (
    <>
      <SiteHeader
        events={events}
        currentId={null}
        homeId={homeId}
        section="events"
        clock={clock}
        copy={copy}
      />
      <main id="main" className={pageMain()}>
        <h1 className="font-display text-display-lg leading-tight">{copy.site.events}</h1>
        <p className="mt-1 max-w-[65ch] text-body-sm text-ink/70">{copy.eventIndex.lead}</p>
        <ul className="mt-3 border-t border-rule">
          {rows.map((e) => {
            const title = eventTitle(e);
            return (
              <li key={e.id} className="border-b border-rule">
                <Link
                  href={`/events/${e.id}`}
                  className="tint-button flex min-h-14 flex-col justify-center px-2 py-2"
                >
                  <span className="break-words font-subhead text-display-sm leading-tight">
                    {e.manual && <ManualMark copy={copy} />}
                    {title ?? clock.long(e.eventAtUtc)}
                  </span>
                  <span className="mt-0.5 flex flex-wrap gap-x-1.5 text-sm text-ink/70">
                    <span>{kvkFought(e, env, copy) ?? kinds[e.kind]}</span>
                    {title && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{clock.weekday(e.eventAtUtc)}</span>
                      </>
                    )}
                    {e.upcoming && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-ink">{copy.eventIndex.upcoming}</span>
                      </>
                    )}
                    {e.id === homeId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-ink">{copy.site.latest}</span>
                      </>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <Pager
          page={page}
          pages={pages}
          to={(n) => (n === 1 ? "/events" : `/events?page=${n}`)}
          label={copy.site.events}
          copy={copy}
        />
      </main>
      <SiteFooter copy={copy} />
    </>
  );
}
