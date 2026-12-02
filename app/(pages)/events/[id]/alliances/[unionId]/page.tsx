// `/events/[id]/alliances/[unionId][?show=joined|left][&sort=<key>]`: one alliance in one event, then across
// events (plan Phase 5c, 5e). The totals as one summary band, then the members (same row shape as the main
// page), then one row per event. `show` and `sort` start the member list filtered or sorted: the drilldowns
// from the ledger, the split, War turnout and Kill share land here, on `#members`; such a view is not indexed.
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ACROSS_ID, AcrossEvents, NameTimeline, TITLE_ID } from "@/app/_ui/AcrossEvents";
import { loadAlliance } from "@/app/_ui/alliance-page";
import { canChange, showsMemberMark, totalsMetrics } from "@/app/_ui/alliance-totals";
import { AllianceLinks } from "@/app/_ui/AllianceLinks";
import { AllianceStatementCard } from "@/app/_ui/AllianceStatement";
import { Breadcrumbs } from "@/app/_ui/Breadcrumbs";
import { DetailTable, figureRows, type RankPair } from "@/app/_ui/DetailLines";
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
import { KillsContextLines } from "@/app/_ui/KillsContext";
import { Leadership } from "@/app/_ui/Leadership";
import { cardText } from "@/app/_ui/link-card-facts";
import { LivePage } from "@/app/_ui/LivePage";
import { notFoundTitle, requestClock, requestCopy, requestLocale } from "@/app/_ui/locale";
import { canCompare, leadership, viewsOf } from "@/app/_ui/member-views";
import { MissingWindows } from "@/app/_ui/MissingWindows";
import { ownMemberScope } from "@/app/_ui/mover-lists";
import { Movers } from "@/app/_ui/Movers";
import { MyAllianceToggle } from "@/app/_ui/MyAlliance";
import { Delta, Num, Rank } from "@/app/_ui/Num";
import { AllianceBadge } from "@/app/_ui/Pictures";
import { cardPreview } from "@/app/_ui/preview";
import { SiteFooter } from "@/app/_ui/SiteFooter";
import { SiteHeader } from "@/app/_ui/SiteHeader";
import { notInNewest, soFarText } from "@/app/_ui/SoFar";
import { SoFarLine } from "@/app/_ui/SoFarLine";
import { SplitMark } from "@/app/_ui/SplitMark";
import { AllianceStanding } from "@/app/_ui/Standing";
import { LABEL, type StatMetric } from "@/app/_ui/StatTable";
import { CaptureWindow, FreshDots, Legend, SideHead, type FreshState } from "@/app/_ui/Status";
import { WindowsNote } from "@/app/_ui/WindowsNote";
import { rankDelta } from "@/lib/compute";
import type { Dictionary } from "@/lib/copy";
import type { AllianceRow, getAllianceDetail, Ranks } from "@/lib/queries";

const fresh = (a: AllianceRow | null): FreshState | null =>
  a ? { isFresh: a.isFresh, updatedAt: a.sourceUpdatedAt, failed: a.failed } : null;

type Detail = NonNullable<Awaited<ReturnType<typeof getAllianceDetail>>>;
type Ledger = Partial<Record<"before" | "after", Ranks>> | undefined;

function rankPairs(detail: Detail, ledger: Ledger, canMove: boolean) {
  const pair = (before: number | null | undefined, after: number | null | undefined): RankPair => ({
    before: before ?? null,
    after: after ?? null,
    move: canMove ? rankDelta(before, after) : null,
  });
  return {
    might: pair(ledger?.before?.might, ledger?.after?.might),
    kills: pair(ledger?.before?.kills, ledger?.after?.kills),
    server: pair(detail.before?.serverRank, detail.after?.serverRank),
  };
}

const severalOf = (detail: Detail) => (detail.windows ?? 1) > 1;

/** The lines under the kills gain (issue 924), across the band: a third of a phone is too narrow for them. */
function KillsLines({ metrics, copy }: { metrics: StatMetric[]; copy: Dictionary }) {
  const m = metrics.find((x) => x.context);
  if (!m?.context) return null;
  return (
    <p className="border-t border-rule px-2 py-2 sm:px-4">
      <span className={LABEL}>{m.label}</span>
      <KillsContextLines context={m.context} copy={copy} className="sm:hidden" />
      <KillsContextLines
        context={m.context}
        copy={copy}
        inline
        className="hidden sm:ml-2 sm:inline"
      />
    </p>
  );
}

/** The alliance's totals as one band (no second title): three figures, then rank, marks and Details. */
function Summary({
  detail,
  metrics,
  ledger,
  canDelta,
  page,
  clock,
  copy,
}: {
  detail: Detail;
  metrics: StatMetric[];
  ledger: Ledger;
  canDelta: boolean;
  /** This page's path: the split's joiners and leavers open its member list. */
  page: string;
  clock: Clock;
  copy: Dictionary;
}) {
  const { before, after } = detail;
  const ranks = rankPairs(detail, ledger, canDelta);
  return (
    <section aria-label={copy.ledger.alliance} className="drawn-card">
      <dl className="grid grid-cols-3 divide-x divide-rule">
        {metrics.map((m) => (
          <div key={m.label} className="min-w-0 px-2 py-2 sm:px-4">
            <dt className={LABEL}>{m.label}</dt>
            <dd className="text-xl font-medium tabular-nums">
              <Num n={m.value} />
            </dd>
            <dd className="text-sm tabular-nums">
              <Delta
                delta={m.delta}
                base={m.base ?? null}
                stack
                memberMark={m.memberMark === true}
              />
              {m.split && m.delta !== null && (
                <SplitMark total={m.delta} split={m.split} name={m.label} page={page} />
              )}
            </dd>
          </div>
        ))}
      </dl>
      <KillsLines metrics={metrics} copy={copy} />
      <WindowsNote
        several={severalOf(detail)}
        copy={copy}
        className="border-t border-rule px-2 py-2 sm:px-4"
      />
      <details className="group/more border-t border-rule px-2 sm:px-4">
        <summary className="details-bar flex min-h-11 items-center gap-3 text-sm [&::-webkit-details-marker]:hidden">
          <span className="inline-flex items-baseline gap-2 text-base">
            <span className={LABEL}>{copy.ledger.rank}</span>
            <Rank n={ranks.might.after ?? ranks.might.before} move={ranks.might.move} />
          </span>
          <FreshDots before={fresh(before)} after={fresh(after)} copy={copy} />
          <span className="drawn-frame-soft tint-button ml-auto inline-flex min-h-11 items-center gap-1 px-3 font-medium text-plum group-open/more:bg-plum/10">
            {copy.ledger.details}
            <span
              aria-hidden="true"
              className="transition-transform duration-150 group-open/more:rotate-180 motion-reduce:transition-none"
            >
              ▾
            </span>
          </span>
        </summary>
        <div className="border-t border-rule pb-2 pt-2 text-sm">
          <DetailTable
            corner={clock.zone}
            from={<SideHead s={fresh(before)} clock={clock} copy={copy} />}
            to={after && <SideHead s={fresh(after)} clock={clock} copy={copy} />}
            rows={figureRows(metrics, ranks, copy.ledger.ranking)}
          />
        </div>
      </details>
    </section>
  );
}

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

export default async function AlliancePage({ params, searchParams }: Props) {
  const ids = await idsOf(params);
  if (!ids) notFound();
  const { eventId, unionId } = ids;
  const [data, clock, copy, locale, kvk, later, lead] = await Promise.all([
    loadAlliance(eventId, unionId),
    requestClock(),
    requestCopy(),
    requestLocale(),
    loadKvkGains(eventId),
    loadLaterStarts(eventId),
    kvkLead(eventId),
  ]);
  if (!data) notFound();
  const { events, homeId, history, names, ledger, statement, movers } = data;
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
      <SiteHeader events={events} currentId={eventId} homeId={homeId} clock={clock} copy={copy} />
      <KeepPlace version={new Date().getTime()} />
      <main id="main" className="scroll-mt-header mx-auto max-w-[960px] px-4 py-4 sm:px-6">
        <Breadcrumbs crumbs={crumbsFor(data, eventId, label, clock, copy)} />
        <Title {...{ data, label, unionId, copy }} badgeId={now?.badgeId} />
        <Window {...{ data, eventId, clock, copy }} />
        {line}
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
        <Legend
          memberMark={showsMemberMark(metrics, history)}
          split={metrics.some((m) => m.split)}
          copy={copy}
        />
        <NameTimeline names={names} clock={clock} copy={copy} />
        <Summary
          detail={detail}
          metrics={metrics}
          ledger={ledger}
          canDelta={canDelta}
          page={page}
          clock={clock}
          copy={copy}
        />
        <AllianceStatementCard statement={statement} clock={clock} locale={locale} copy={copy} />
        <Leadership members={leadership(viewsOf(detail))} />
        <Movers
          scopes={[ownMemberScope(movers, data.killsCovers, copy)]}
          several={severalOf(detail)}
          note={line}
          lead={lead}
        />
        <EventMembers
          {...{ detail, canDelta, clock, page, ...ids }}
          search={searchParams}
          soFar={line}
          kills={data.ownKills}
        />
        <AllianceStanding unionId={unionId} clock={clock} copy={copy} />
        <AcrossEvents unionId={unionId} history={history} clock={clock} />
      </main>
      <SiteFooter copy={copy} />
    </>
  );
}
