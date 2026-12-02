// Sticky compact header (DESIGN.md `header`): plum field with the mark and wordmark, player search (the
// magnifier and the word), the event selector (events only, issue 899) and the settings gear (theme, times, dates), and the lace
// border hanging below; on public pages the fixed navigation (`PublicNav`, issue 899) follows it.
// The selector is a <details> list of links, so it works without JavaScript and every target is ≥ 44 px;
// with it, Escape and a tap outside close it. Closed, it shows the event's date only, so it stays one
// line in any language (D49); its list and the page show the title. Below 640 px the wordmark is the
// short name (one word, 18 px below 420 px, display-sm above) and the full name is screen-reader only.
// Below 420 px the word next to the magnifier is screen-reader only too: in the longest languages
// (ja, pt-BR, fr) the word and the selector need up to 262 px. At 360 px the seal, the wordmark and the
// three controls fit in every language (the tightest is pt-BR, 3 px between the word and the search box).
import Link from "next/link";

import { LaceBorder } from "@/lib/brand/components/LaceBorder";
import { WaxedMark } from "@/lib/brand/components/Logo";
import type { Dictionary } from "@/lib/copy";

import { Disclosure } from "./Disclosure";
import { EventLabel, eventTitle, ManualMark, type LabeledEvent } from "./EventLabel";
import type { Clock } from "./format";
import { frameWidth } from "./page-frame";
import { FIGHT_CLOCK_PATH } from "./PulseStrip";
import { ViewerSettings } from "./ViewerSettings";

export interface SelectorEvent extends LabeledEvent {
  id: number;
  /** The event has a 15-minute reading (fight-clock's `sampledEventIds`): the fight clock has something to show. */
  sampled?: boolean;
}

/** Plum-header controls: in the soft drawn frame (paper ink), a paper tint on hover, deeper while
 * pressed or open, so they feel tappable. */
const CONTROL = "tint-button rounded-xs";

export type Section = "ledger" | "events" | "alliances" | "players" | "fightClock";

/** The public pages' fixed navigation (issue 899), under the sticky bar so the bar keeps its height: the
 * ledger, the events, the alliances, the players and, once any event has 15-minute readings (issue 473), the
 * fight clock. Plain links in one row that wraps, each ≥ 44 px; the page's section is marked. */
function PublicNav({
  section,
  fightClock,
  wide,
  copy,
}: {
  section: Section | undefined;
  fightClock: boolean;
  wide: boolean;
  copy: Dictionary;
}) {
  const items: [Section, string, string][] = [
    ["ledger", "/", copy.site.home],
    ["events", "/events", copy.site.events],
    ["alliances", "/alliances", copy.ledger.alliances],
    ["players", "/players", copy.site.players],
    ...(fightClock
      ? [["fightClock", FIGHT_CLOCK_PATH, copy.site.fightClock] as [Section, string, string]]
      : []),
  ];
  return (
    <nav aria-label={copy.site.nav} className="border-b border-rule bg-paper">
      <ul className={`mx-auto flex ${frameWidth(wide)} flex-wrap gap-x-1 px-2 sm:px-4`}>
        {items.map(([key, href, label]) => (
          <li key={key}>
            <Link
              href={href}
              aria-current={section === key ? "page" : undefined}
              className="tint-button flex min-h-11 items-center border-b-2 border-transparent px-2 text-sm font-medium whitespace-nowrap aria-[current=page]:border-plum aria-[current=page]:font-semibold"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function EventSelector({
  events,
  currentId,
  homeId,
  clock,
  copy,
}: {
  events: SelectorEvent[];
  currentId: number | null;
  homeId: number | null;
  clock: Clock;
  copy: Dictionary;
}) {
  const current = events.find((e) => e.id === currentId);
  const title = current && eventTitle(current);
  return (
    <Disclosure label={copy.site.events} className="group relative">
      <summary
        className={`flex min-h-11 items-center gap-1 whitespace-nowrap px-2 text-sm drawn-frame-soft sm:px-3 font-medium group-open:bg-wax-paper/20 [&::-webkit-details-marker]:hidden ${CONTROL}`}
      >
        {current ? (
          <>
            {current.manual && <ManualMark copy={copy} />}
            <span aria-hidden="true" className="hidden min-[360px]:inline">
              {clock.weekday(current.eventAtUtc)}
            </span>
            <span aria-hidden="true" className="min-[360px]:hidden">
              {clock.day(current.eventAtUtc)}
            </span>
            <span className="sr-only">
              {title ? `${title}, ` : ""}
              {clock.weekday(current.eventAtUtc)}
            </span>
          </>
        ) : (
          copy.site.allEvents
        )}{" "}
        <span
          aria-hidden="true"
          className="transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
        >
          ▾
        </span>
      </summary>
      <ul className="absolute right-0 z-40 mt-1 max-h-[70vh] w-[min(18rem,calc(100vw-2rem))] overflow-y-auto bg-paper p-1 text-ink drawn-frame before:inset-0">
        {events.map((e) => {
          const named = eventTitle(e);
          const home = e.id === homeId;
          return (
            <li key={e.id}>
              <Link
                href={home ? "/" : `/events/${e.id}`}
                aria-current={e.id === currentId ? "page" : undefined}
                className="tint-button flex min-h-11 flex-col justify-center px-3 py-1 text-sm aria-[current=page]:bg-plum/10 aria-[current=page]:font-semibold"
              >
                <span className="break-words">
                  <EventLabel event={e} clock={clock} copy={copy} />
                </span>
                {(named || home) && (
                  <span className="flex gap-1.5 text-xs font-normal text-ink/70">
                    {e.manual && <ManualMark copy={copy} />}
                    {named && clock.weekday(e.eventAtUtc)}
                    {named && home && <span aria-hidden="true">·</span>}
                    {home && copy.site.latest}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </Disclosure>
  );
}

/** The universal search symbol (DESIGN.md), drawn in the header's ink. */
function Magnifier() {
  return (
    <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true" fill="none">
      <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" strokeWidth="2" />
      <path d="M12.6 12.6 17 17" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

interface HeaderProps {
  events: SelectorEvent[];
  currentId: number | null;
  /** The event `/` shows (`homeEvent`, chosen on the server): marked latest and linked to `/`. */
  homeId: number | null;
  /** Marks the navigation's link of the section the page belongs to; an event page (`currentId`) defaults
   * to the events (issue 1065): only `/` passes "ledger", whichever event it shows. */
  section?: Section;
  /** The request's clock (app/_ui/locale.ts) for the selector's dates; error pages have no events. */
  clock?: Clock;
  /** The request's words (requestCopy); /admin passes the English `copy`. */
  copy: Dictionary;
  /** The gear offers language, times and dates; /admin, English and in server time, the theme only. */
  publicPage?: boolean;
  /** False on /admin (issue 521): each run watch refresh would prefetch `/` and `/players` again. */
  prefetch?: boolean;
  /** The page is laid out at 1200 px (`page-frame.ts`, issue 905): the bar and the navigation line up with it. */
  wide?: boolean;
}

/** The sticky bar: the skip link, the plum row and the lace. */
function HeaderBar({
  events,
  currentId,
  homeId,
  marked,
  clock,
  copy,
  publicPage,
  prefetch,
  wide,
}: Omit<HeaderProps, "section" | "publicPage" | "prefetch" | "wide"> & {
  marked: Section | undefined;
  publicPage: boolean;
  prefetch: boolean;
  wide: boolean;
}) {
  return (
    <header className="sticky top-0 z-30 text-masthead">
      {publicPage && (
        <a
          href="#main"
          className="drawn-frame-soft tint-button sr-only items-center bg-paper px-3 font-medium text-ink focus:not-sr-only focus:absolute focus:top-2 focus:left-3 focus:z-50 focus:flex focus:min-h-11 focus:px-4 sm:focus:left-6"
        >
          {copy.site.skip}
        </a>
      )}
      <div className="bg-masthead pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-wax-paper">
        <div
          className={`mx-auto flex ${frameWidth(wide)} items-center justify-between gap-1 px-3 py-1 sm:gap-2 sm:px-6`}
        >
          <Link
            href="/"
            prefetch={prefetch ? null : false}
            className="tint-button flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xs min-[420px]:gap-1.5"
          >
            <WaxedMark size={40} solid />
            <span className="font-display text-lg font-semibold tracking-tight min-[420px]:text-display-sm min-[420px]:tracking-normal">
              <span aria-hidden="true" className="sm:hidden">
                {copy.site.shortName}
              </span>
              <span className="sr-only sm:not-sr-only">{copy.site.name}</span>
            </span>
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/players"
              prefetch={prefetch ? null : false}
              className={`drawn-frame-soft flex min-h-11 min-w-11 items-center justify-center gap-1.5 whitespace-nowrap px-3 text-sm font-medium ${marked === "players" ? "bg-wax-paper/20" : ""} ${CONTROL}`}
            >
              <Magnifier />
              <span className="sr-only min-[420px]:not-sr-only">{copy.site.players}</span>
            </Link>
            {clock && events.length > 0 && (
              <EventSelector
                events={events}
                currentId={currentId}
                homeId={homeId}
                clock={clock}
                copy={copy}
              />
            )}
            {/* D131: a quiet way in for alliance officers and members, from 640 px (below it, in the gear). */}
            {publicPage && (
              <a
                href="/w"
                className="hidden min-h-11 items-center px-2 text-sm font-medium whitespace-nowrap underline underline-offset-4 sm:flex"
              >
                {copy.site.signIn}
              </a>
            )}
            <ViewerSettings publicPage={publicPage} />
          </div>
        </div>
      </div>
      <LaceBorder className="block" />
    </header>
  );
}

export function SiteHeader({
  section,
  publicPage = true,
  prefetch = true,
  wide = false,
  ...bar
}: HeaderProps) {
  const { events, currentId, copy } = bar;
  const marked = section ?? (currentId === null ? undefined : "events");
  return (
    <>
      <HeaderBar {...bar} marked={marked} publicPage={publicPage} prefetch={prefetch} wide={wide} />
      {publicPage && (
        <PublicNav
          section={marked}
          fightClock={events.some((e) => e.sampled)}
          wide={wide}
          copy={copy}
        />
      )}
    </>
  );
}
