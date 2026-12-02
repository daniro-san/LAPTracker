// `/alliances[?page=n]`: every alliance on the server's ranks board (D133, issue 459). The day's tracked set
// first (read every day: members, history, events), then the rest of the board by might, MORE_PER_PAGE a page.
// The board's numbers only: might and kills as the game's board shows them, and each alliance's place.
import type { Metadata } from "next";

import { allianceHref, AllianceRows } from "@/app/_ui/AllianceRows";
import { AlliancesRecruiting } from "@/app/_ui/AlliancesRecruiting";
import { Breadcrumbs } from "@/app/_ui/Breadcrumbs";
import { EmptyState } from "@/app/_ui/EmptyState";
import { ExactToggle } from "@/app/_ui/ExactToggle";
import { dayDate } from "@/app/_ui/format";
import { requestClock, requestCopy, requestLocale } from "@/app/_ui/locale";
import { pageMain } from "@/app/_ui/page-frame";
import { Pager } from "@/app/_ui/Pager";
import { sharedAllianceList, sharedEvents } from "@/app/_ui/public-reads";
import { RacePace } from "@/app/_ui/RacePace";
import { SiteFooter } from "@/app/_ui/SiteFooter";
import { SiteHeader } from "@/app/_ui/SiteHeader";
import { TRACKED_COUNT } from "@/config/alliances";
import { getEnv } from "@/lib/env";
import { homeEvent } from "@/lib/queries";
import { serverDay } from "@/lib/schedule";
import { fill } from "@/lib/words";

type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  const copy = await requestCopy();
  return {
    title: `${copy.alliances.title} · ${copy.site.name}`,
    description: copy.alliances.description,
  };
}

const to = (n: number) => (n === 1 ? "/alliances#more" : `/alliances?page=${n}#more`);

export default async function AlliancesPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const asked = typeof sp.page === "string" && /^\d{1,4}$/.test(sp.page) ? Number(sp.page) : 1;
  const [clock, copy, locale] = await Promise.all([requestClock(), requestCopy(), requestLocale()]);
  const [events, list] = await Promise.all([sharedEvents(), sharedAllianceList(asked)]);
  const homeId = homeEvent(events, new Date(), getEnv().SNAPSHOT_WINDOW_MIN)?.id ?? null;
  const a = copy.alliances;
  return (
    <>
      <SiteHeader {...{ events, homeId, clock, copy }} currentId={null} section="alliances" />
      <main id="main" className={pageMain()}>
        <Breadcrumbs
          crumbs={[
            { key: "ledger", href: "/", label: copy.site.home },
            { key: "alliances", label: a.title },
          ]}
        />
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <h1 className="min-w-0 break-words font-display text-display-lg leading-tight">
            {a.title}
          </h1>
          <ExactToggle />
        </div>
        {!list.day ? (
          <EmptyState>{a.none}</EmptyState>
        ) : (
          <>
            <p className="mt-1 max-w-[65ch]">{fill(a.lead, { n: TRACKED_COUNT })}</p>
            <p className="text-body-sm text-ink/70">
              {fill(a.asOf, { date: clock.day(dayDate(list.day)) })}
            </p>
            {list.page === 1 && (
              <AlliancesRecruiting
                today={serverDay(new Date(), getEnv())}
                href={allianceHref}
                clock={clock}
                locale={locale}
                copy={copy}
              />
            )}
            {list.page === 1 && <RacePace clock={clock} locale={locale} copy={copy} />}
            {list.page === 1 && (
              <section aria-labelledby="tracked-h" className="mt-6">
                <h2 id="tracked-h" className="mb-2 font-subhead text-display-md">
                  {a.tracked}{" "}
                  <span className="text-ink/70 tabular-nums">({list.tracked.length})</span>
                </h2>
                <AllianceRows rows={list.tracked} href={allianceHref} copy={copy} />
              </section>
            )}
            {list.more.length > 0 && (
              <section aria-labelledby="more-h" id="more" className="mt-8 scroll-mt-header">
                <h2 id="more-h" className="font-subhead text-display-md">
                  {a.more}{" "}
                  <span className="text-ink/70 tabular-nums">
                    ({list.total - list.tracked.length})
                  </span>
                </h2>
                <p className="mb-2 text-body-sm text-ink/70">{a.moreNote}</p>
                <AllianceRows rows={list.more} href={allianceHref} copy={copy} />
                <Pager {...{ page: list.page, pages: list.pages, to, copy }} label={a.more} />
              </section>
            )}
          </>
        )}
      </main>
      <SiteFooter copy={copy} />
    </>
  );
}
