// `/events/[id]/alliances/[unionId][?show=joined|left][&sort=<key>]`: one alliance in one event, then across
// events (plan Phase 5c, 5e). The head (title, results, the totals as one summary band), then Biggest
// changes, the members (same row shape as the main page), one row per event, and last Standing over time
// and Leadership, folded (issue 901). The statement is on the alliance page only. `show` and `sort` start the member list filtered or sorted: the drilldowns
// from the ledger, the split, War turnout and Kill share land here, on `#members`; such a view is not indexed.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ACROSS_ID, AcrossEvents, NameTimeline, TITLE_ID } from "@/app/_ui/AcrossEvents";
import { loadAlliance } from "@/app/_ui/alliance-page";
import { canChange, showsMemberMark, totalsMetrics } from "@/app/_ui/alliance-totals";
import { AllianceLinks } from "@/app/_ui/AllianceLinks";
import { Breadcrumbs } from "@/app/_ui/Breadcrumbs";
import { endOf } from "@/app/_ui/end-time";
import { eventAllianceCard } from "@/app/_ui/event-page";
import { killsOf, withKillsContext } from "@/app/_ui/event-rows";
import { EventMembers } from "@/app/_ui/EventMembers";
import { AllianceResults } from "@/app/_ui/EventResults";
import { ExactToggle } from "@/app/_ui/ExactToggle";
import { allianceLabel, type Clock } from "@/app/_ui/format";
import { JumpLink } from "@/app/_ui/JumpLink";
import { KeepPlace } from "@/app/_ui/KeepPlace";
import {
  killsContextOf,
  lateStartOf,
  loadKvkGains,
  loadLaterStarts,
  type KillsContext,
} from "@/app/_ui/kills-context";
import { kvkLead } from "@/app/_ui/kills-range-choice";
import { killsRangeIn } from "@/app/_ui/KillsByTime";
import { Leadership } from "@/app/_ui/Leadership";
import { cardText } from "@/app/_ui/link-card-facts";
import { LivePage } from "@/app/_ui/LivePage";
import { notFoundTitle, requestClock, requestCopy, requestLocale } from "@/app/_ui/locale";
import { canCompare, leadership, viewsOf } from "@/app/_ui/member-views";
import { MissingWindows } from "@/app/_ui/MissingWindows";
import { ownMemberScope } from "@/app/_ui/mover-lists";
import { Movers } from "@/app/_ui/Movers";
import { MyAllianceToggle } from "@/app/_ui/MyAlliance";
import { pageMain } from "@/app/_ui/page-frame";
import { AllianceBadge } from "@/app/_ui/Pictures";
import { cardPreview } from "@/app/_ui/preview";
import { SiteFooter } from "@/app/_ui/SiteFooter";
import { SiteHeader } from "@/app/_ui/SiteHeader";
import { notInNewest, soFarText } from "@/app/_ui/SoFar";
import { SoFarLine } from "@/app/_ui/SoFarLine";
import { AllianceStanding } from "@/app/_ui/Standing";
import { CaptureWindow, Legend } from "@/app/_ui/Status";
import { MarginNote } from "@/lib/brand/components/layout/MarginNote";
import { Spread } from "@/lib/brand/components/layout/Spread";
import type { Dictionary } from "@/lib/copy";

import { severalOf, Summary } from "./AllianceSummary";

/** The heads of the margin notes (D122 spread, issue 905). */
const STATUS_HEAD = "alliance-status";
const LEGEND_HEAD = "alliance-legend";

type Params = Promise<{ id: string; unionId: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;
type Props = { params: Params; searchParams: Search };

/** A filtered or sorted member list (the drilldowns), or a chosen Kills by time range, is not indexed. */
const noIndex = (sp: Awaited<Search>) =>
  sp.show !== undefined || sp.sort !== undefined || killsRangeIn(sp)
    ? { robots: { index: false } }
    : {};

/** The two ids, or null when either is not a plain number. */
async function idsOf(params: Params) {
  const p = await params;
  if (!/^\d{1,9}$/.test(p.id) || !/^\d{1,15}$/.test(p.unionId)) return null;
  return { eventId: Number(p.id), unionId: Number(p.unionId) };
}

/** `[OGs] OldGrandmas · Sat, Oct 31 · Event Ledger`. A filtered or sorted member list is not indexed. */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [ids, sp] = await Promise.all([idsOf(params), searchParams]);
  const data = ids && (await loadAlliance(ids.eventId, ids.unionId));
  if (!data) return notFoundTitle();
  const [clock, copy, locale] = await Promise.all([requestClock(), requestCopy(), requestLocale()]);
  const now = data.detail.after ?? data.detail.before;
  const event = data.events.find((e) => e.id === ids.eventId);
  const label = allianceLabel(now?.tag ?? String(ids.unionId), now?.name ?? null);
  const title = [label, event && clock.weekday(event.eventAtUtc), copy.site.name]
    .filter(Boolean)
    .join(" · ");
  const url = `/img/card/event/${ids.eventId}/alliance/${ids.unionId}`;
  const facts = (await cardFacts(ids, copy, locale)) ?? label;
  return { title, ...cardPreview(url, title, facts), ...noIndex(sp) };
}

/** The picture's card as one line in the page's language: its summary band's figures and rank (issue 830,
 * #1010); null when the event page's shared read does not list the alliance yet. */
async function cardFacts(
  ids: { eventId: number; unionId: number },
  copy: Dictionary,
  locale: string,
) {
  const read = await eventAllianceCard(ids.eventId, ids.unionId, copy, locale);
  if (!read) return null;
  const text = cardText(read.card);
  return read.several ? `${text} · ${copy.killsRange.windows}` : text;
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadAlliance>>>;

/** `Ledger · Sat, Oct 31 › [TAG] Name`: back to the event (`/` when it is the home event), then this page. */
function crumbsFor(data: Loaded, eventId: number, label: string, clock: Clock, copy: Dictionary) {
  const { events, homeId } = data;
  const event = events.find((e) => e.id === eventId);
  return [
    {
      key: "ledger",
      href: eventId === homeId ? "/" : `/events/${eventId}`,
      label: event ? `${copy.site.home} · ${clock.weekday(event.eventAtUtc)}` : copy.site.home,
    },
    { key: "alliance", label },
  ];
}

/** The figures the page shows: the stored ones, or with no End those so far. `context`: the lines under the
 * kills gain (issue 924), as the ledger row shows them; so far, only its late-Start line (issue 960). */
function shownOf(
  { detail, soFar, change, gains }: Loaded,
  unionId: number,
  context: KillsContext | null,
  copy: Dictionary,
) {
  if (!soFar?.at) {
    const canDelta = canChange(detail);
    const metrics = totalsMetrics(detail, canDelta, change, copy);
    return {
      detail,
      canDelta,
      // D173: the kills change is the gain the event page shows (`loadEventGains`).
      metrics: withKillsContext(killsOf(metrics, copy, gains, unionId), copy.ledger.kills, context),
    };
  }
  const canDelta = soFar.change !== null;
  const metrics = totalsMetrics(soFar.detail, canDelta, undefined, copy, soFar.change);
  const late = context?.late ? { kvk: null, turnout: null, late: context.late } : null;
  return {
    detail: soFar.detail,
    canDelta,
    metrics: withKillsContext(metrics, copy.ledger.kills, late),
  };
}

/** The page's "So far" line while there is no End; null otherwise. */
function soFarLine({ soFar }: Loaded, clock: Clock, copy: Dictionary) {
  if (!soFar) return null;
  const { progress, at } = soFar;
  return (
    <SoFarLine
      text={soFarText(progress, { at }, clock, copy)}
      notes={[notInNewest(progress, at, clock, copy)]}
    />
  );
}

/** The capture window: the End at the time this alliance's figures were read, or its first run's state; and
 * which of its windows, or of the past events listed below, were not read (D160). */
function Window({
  data: { phases, events, detail, soFar, history },
  eventId,
  clock,
  copy,
}: {
  data: Loaded;
  eventId: number;
  clock: Clock;
  copy: Dictionary;
}) {
  const event = events.find((e) => e.id === eventId);
  const end = phases.find((s) => s.phase === "after");
  return (
    <>
      <CaptureWindow
        before={phases.find((s) => s.phase === "before")}
        after={
          end && event
            ? endOf(end, detail.after ? [detail.after] : [], event.afterAt)
            : event?.endRun
        }
        endDue={soFar?.progress.live && event ? event.afterAt : null}
        now={new Date()}
        clock={clock}
        copy={copy}
      />
      <MissingWindows
        events={events.filter((e) => e.id === eventId || history.some((h) => h.eventId === e.id))}
        clock={clock}
        copy={copy}
      />
    </>
  );
}

/** The badge and name, with the page's controls. */
function Title({
  data: { history },
  badgeId,
  label,
  unionId,
  copy,
}: {
  data: Loaded;
  badgeId: number | null | undefined;
  label: string;
  unionId: number;
  copy: Dictionary;
}) {
  return (
    <div
      id={TITLE_ID}
      className="flex scroll-mt-header flex-wrap items-center justify-between gap-x-3 gap-y-2"
    >
      <div className="flex min-w-0 items-center gap-3">
        <AllianceBadge badgeId={badgeId} size="md" />
        <h1 className="min-w-0 break-words font-display text-display-lg leading-tight">{label}</h1>
      </div>
      <div className="flex flex-wrap gap-2">
        <MyAllianceToggle unionId={unionId} />
        <ExactToggle />
        {history.length > 0 && (
          <JumpLink
            id={ACROSS_ID}
            className="text-link inline-flex min-h-11 items-center px-2 text-sm font-medium"
          >
            {copy.ledger.acrossEvents} <span aria-hidden="true">&nbsp;↓</span>
          </JumpLink>
        )}
        <AllianceLinks unionId={unionId} copy={copy} />
      </div>
    </div>
  );
}

/** The spread's margin column (D122, issue 905; beside the members from 1024): the capture window and the so
 * far line, the results' links, the legend, the names, the totals band and Biggest changes. A phone reads it
 * first, in the order the page had before the spread. */
function Margin({
  data,
  ids,
  shown: { detail, canDelta, metrics },
  line,
  lead,
  page,
  clock,
  copy,
}: {
  data: Loaded;
  ids: { eventId: number; unionId: number };
  shown: ReturnType<typeof shownOf>;
  line: ReactNode;
  lead: Awaited<ReturnType<typeof kvkLead>>;
  page: string;
  clock: Clock;
  copy: Dictionary;
}) {
  const { eventId } = ids;
  const { history, names, ledger, movers } = data;
  return (
    <>
      <MarginNote bare id={STATUS_HEAD} title={copy.status.label}>
        <div>
          <Window {...{ data, eventId, clock, copy }} />
          {line}
        </div>
      </MarginNote>
      {data.live && (
        <LivePage
          {...{ eventId, progress: data.live.progress, keys: [data.key] }}
          // The event list, which has no End while `live` is there, and the stored figures.
          ends={[false, data.detail.after !== null]}
        />
      )}
      <AllianceResults
        {...{ ...ids, page, movers, copy }}
        compared={canDelta && canCompare(detail.membersBefore, detail.membersAfter)}
      />
      <MarginNote bare id={LEGEND_HEAD} title={copy.legend.label}>
        <Legend
          memberMark={showsMemberMark(metrics, history)}
          split={metrics.some((m) => m.split)}
          inMargin
          copy={copy}
        />
      </MarginNote>
      <NameTimeline names={names} clock={clock} copy={copy} />
      <Summary {...{ detail, metrics, ledger, canDelta, page, clock, copy }} />
      <Movers
        scopes={[ownMemberScope(movers, data.killsCovers, copy)]}
        several={severalOf(detail)}
        note={line}
        lead={lead}
      />
    </>
  );
}

export default async function AlliancePage({ params, searchParams }: Props) {
  const ids = await idsOf(params);
  if (!ids) notFound();
  const { eventId, unionId } = ids;
  const [data, clock, copy, kvk, later, lead] = await Promise.all([
    loadAlliance(eventId, unionId),
    requestClock(),
    requestCopy(),
    loadKvkGains(eventId),
    loadLaterStarts(eventId),
    kvkLead(eventId),
  ]);
  if (!data) notFound();
  const { events, homeId, history } = data;
  const event = events.find((e) => e.id === eventId);
  const late = lateStartOf(data.detail.before?.sourceUpdatedAt, event, later, unionId, clock, copy);
  const context = killsContextOf(data.gains, kvk, unionId, clock, copy, late);
  const { detail, canDelta, metrics } = shownOf(data, unionId, context, copy);
  const line = soFarLine(data, clock, copy);
  const now = detail.after ?? detail.before;
  const label = allianceLabel(now?.tag ?? String(unionId), now?.name ?? null);
  const page = `/events/${eventId}/alliances/${unionId}`;
  return (
    <>
      <SiteHeader {...{ events, homeId, clock, copy }} currentId={eventId} wide />
      <KeepPlace version={new Date().getTime()} />
      <main id="main" className={pageMain(true)}>
        <Breadcrumbs crumbs={crumbsFor(data, eventId, label, clock, copy)} />
        <Title {...{ data, label, unionId, copy }} badgeId={now?.badgeId} />
        {/* D122's spread (issue 905): from 1024 the members and their history in the main column, the
            alliance's figures and biggest changes beside them; a phone reads the same order as before. */}
        <Spread
          marginFirst
          margin={
            <Margin
              {...{ data, ids, line, lead, page, clock, copy }}
              shown={{ detail, canDelta, metrics }}
            />
          }
          main={
            <>
              <EventMembers
                {...{ detail, canDelta, clock, page, ...ids }}
                search={searchParams}
                soFar={line}
                kills={data.ownKills}
              />
              <AcrossEvents unionId={unionId} history={history} clock={clock} />
              <AllianceStanding unionId={unionId} clock={clock} copy={copy} />
              <Leadership members={leadership(viewsOf(detail))} />
            </>
          }
        />
      </main>
      <SiteFooter copy={copy} wide />
    </>
  );
}
