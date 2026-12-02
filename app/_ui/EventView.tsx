// The comparison page for one event: `/` and `/events/[id]` render this (plan Phase 5, 5f). Top to
// bottom: ledger title and byline, the event's date, the status strip and legend, then every alliance by
// rank. Quota, run errors and the run buttons live on /admin. The game's own board feeds no number on this
// page (owner, 2026-11-05): here it is only a cross-check. D133 shows its numbers on /alliances and each
// alliance's own page, labelled "Ranks board", and this page links there.
import type { ReactNode } from "react";

import { TextLink } from "@/lib/brand/components/TextLink";
import { type Dictionary } from "@/lib/copy";
import { getEnv } from "@/lib/env";
import { isOn } from "@/lib/flags";
import { soFarOf } from "@/lib/live";
import {
  allianceMoversSoFar,
  type EventProgress,
  type getEventDetail,
  type ListedEvent,
  type RosterChange,
} from "@/lib/queries";
import type { getEventPage } from "@/lib/queries/event-page";
import { nextEvent } from "@/lib/schedule";
import { fill } from "@/lib/words";

import { Breadcrumbs } from "./Breadcrumbs";
import { BalanceLink, CompareLink } from "./ComparePicker";
import { endShown } from "./end-time";
import { loadEventGains } from "./event-gains";
import { isUpcoming, kvkFought } from "./event-index";
import { loadProgress } from "./event-page";
import {
  comparisonRows,
  emptyLine,
  nextUpdateAt,
  nextUpdateFrom,
  withKillsContext,
  withSoFar,
  type ComparisonRow,
} from "./event-rows";
import { eventCrumbs, eventTitle, ManualMark } from "./EventLabel";
import { EventResults } from "./EventResults";
import { ExactToggle } from "./ExactToggle";
import { type Clock } from "./format";
import { KeepPlace, LivePlaces } from "./KeepPlace";
import {
  killsContextOf,
  lateStartOf,
  loadKvkGains,
  loadLaterStarts,
  withPerMember,
} from "./kills-context";
import { kvkLead } from "./kills-range-choice";
import { KvkMud } from "./KvkMud";
import { fresh, sinceLast, toStatRow } from "./LedgerRow";
import { LivePage } from "./LivePage";
import { LiveSections, LiveStrip } from "./LiveProgress";
import type { PulseDrill } from "./LivePulse";
import { requestClock, requestCopy, requestLocale } from "./locale";
import { Matchup } from "./Matchup";
import { MissingWindows } from "./MissingWindows";
import { allianceScope, memberScope } from "./mover-lists";
import { Movers } from "./Movers";
import { MyAllianceJump } from "./MyAlliance";
import { sharedAllianceList } from "./public-reads";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { Basis, nextAhead } from "./SoFar";
import { StatTable } from "./StatTable";
import { Legend, NextUpdate, worstOf } from "./Status";
import { TopStatus } from "./TopStatus";
import { WarSections } from "./WarSections";
import { WindowsNote } from "./WindowsNote";

type Page = NonNullable<Awaited<ReturnType<typeof getEventPage>>["page"]>;
type Movers = Page["movers"];
type Detail = NonNullable<Awaited<ReturnType<typeof getEventDetail>>>;
type Events = ListedEvent[];

/** "Server 325 · Event Ledger", "kept by the Old Grandmas": the page title, under the header. */
function TitleBand({ copy }: { copy: Dictionary }) {
  return (
    <div className="mb-3">
      <h1 className="font-display text-display-lg leading-tight">{copy.site.ledger}</h1>
      <p className="text-body-sm text-ink/70">{copy.site.byline}</p>
      <hr className="drawn-rule mt-2 text-plum/40" />
    </div>
  );
}

/** The title row's controls: "⇄ Compare" (D57), the server balance link while its flag is on (D91), and
 * Exact numbers. */
async function TitleActions({
  events,
  eventId,
  copy,
}: {
  events: Events;
  eventId: number;
  copy: Dictionary;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <CompareLink events={events} eventId={eventId} copy={copy} />
      {(await isOn("server-balance")) && <BalanceLink copy={copy} />}
      <ExactToggle />
    </div>
  );
}

/** Under the ledger: the way to every alliance on the server (D133); none before the first board. */
async function AllAlliancesLink({ copy }: { copy: Dictionary }) {
  const n = (await sharedAllianceList(1)).total;
  if (n === 0) return null;
  return (
    <p className="mt-2">
      <TextLink href="/alliances" className="inline-flex min-h-11 items-center text-sm font-medium">
        {fill(copy.alliances.link, { n })}
        <span aria-hidden="true">&nbsp;→</span>
      </TextLink>
    </p>
  );
}

/** On the home event's page, a link to the newest event when it is another one (issue 899): "Next event" while
 * it is upcoming (no reading yet, so it does not take the home page; its page shows the KvK matchup before the
 * fight), else "Newest event". Named by its title or its long date, never the generated name. */
/** Under the event's head: the link to the newest event, then the note on windows with no reading. */
function EventNotes(props: Parameters<typeof NewestEventLink>[0]) {
  return (
    <>
      <NewestEventLink {...props} />
      <MissingWindows
        events={props.events.filter((e) => e.id === props.detailId)}
        copy={props.copy}
      />
    </>
  );
}

function NewestEventLink({
  events,
  detailId,
  homeId,
  clock,
  copy,
}: {
  events: Events;
  detailId: number;
  homeId: number | null;
  clock: Clock;
  copy: Dictionary;
}) {
  const newest = events[0];
  if (detailId !== homeId || !newest || newest.id === homeId) return null;
  return (
    <p>
      <TextLink
        href={`/events/${newest.id}`}
        className="inline-flex min-h-11 items-center text-sm font-medium"
      >
        {fill(isUpcoming(newest, new Date()) ? copy.site.nextEvent : copy.site.newestEvent, {
          event: eventTitle(newest) ?? clock.long(newest.eventAtUtc),
        })}
        <span aria-hidden="true">&nbsp;→</span>
      </TextLink>
    </p>
  );
}

/** The event's date (and name), where a KvK was fought (D174), with the compare and exact-numbers controls. */
function EventHead({
  detail,
  events,
  clock,
  copy,
}: {
  detail: Detail;
  events: Events;
  clock: Clock;
  copy: Dictionary;
}) {
  const listed = events.find((e) => e.id === detail.id);
  const fought = listed && kvkFought(listed, getEnv(), copy);
  return (
    <div className="mb-2 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
      <div className="min-w-0">
        <h2 className="font-subhead text-display-md leading-tight">
          {eventTitle(detail) ?? clock.long(detail.eventAtUtc)}
        </h2>
        {eventTitle(detail) && (
          <p className="flex gap-1.5 text-sm">
            {detail.manual && <ManualMark copy={copy} />}
            {clock.long(detail.eventAtUtc)}
          </p>
        )}
        {fought && <p className="text-sm">{fought}</p>}
      </div>
      <TitleActions events={events} eventId={detail.id} copy={copy} />
    </div>
  );
}

/** The progress while the event has no End (issue 931), what its figures are read from, and each alliance's
 * standing. */
function soFarView(progress: EventProgress | null) {
  if (!progress || progress.ended) return null;
  const standings = new Map(progress.standings.map((s) => [s.unionId, s]));
  return { progress, standings, at: soFarOf(progress.standings).at };
}

type SoFarView = ReturnType<typeof soFarView>;

/** The event's alliances' tags: the rows' own, and the newest known one of an alliance with no row. */
const tagsOf = (rows: ComparisonRow[], names: Page["names"]) =>
  new Map([
    ...[...names].flatMap(([id, list]) => {
      const tag = list.at(-1)?.tag;
      return tag ? [[id, tag] as const] : [];
    }),
    ...rows.map((r) => [r.unionId, r.tag] as const),
  ]);

/** The ledger's rows: so far, at each alliance's latest reading, the line since the previous event, and the
 * lines under each kills gain (issue 924), with a Start read after the event or its window began (issues 960, 1123). */
async function rowsOf(
  { detail, changes, names, ranks, previous }: Page,
  soFar: SoFarView,
  clock: Clock,
  copy: Dictionary,
  gains: Awaited<ReturnType<typeof loadEventGains>>,
) {
  const [kvk, later] = await Promise.all([loadKvkGains(detail.id), loadLaterStarts(detail.id)]);
  return comparisonRows(detail.snapshots, changes, names, ranks, copy, detail.between, gains)
    .map((r) => (soFar ? withSoFar(r, soFar.standings.get(r.unionId)) : r))
    .map((r) => sinceLast(r, previous, clock, copy))
    .map((r) => ({
      ...r,
      metrics: withKillsContext(
        r.metrics,
        copy.ledger.kills,
        withPerMember(
          killsContextOf(
            gains,
            kvk,
            r.unionId,
            clock,
            copy,
            lateStartOf(r.before?.sourceUpdatedAt, detail, later, r.unionId, clock, copy),
          ),
          detail.id,
          r.unionId,
          soFar === null,
        ),
      ),
    }));
}

function moverScopesOf(
  movers: Movers,
  rows: ComparisonRow[],
  soFar: SoFarView,
  eventId: number,
  changes: Map<number, RosterChange>,
  clock: Clock,
  copy: Dictionary,
  gains: Awaited<ReturnType<typeof loadEventGains>>,
) {
  if (soFar) {
    const labels = new Map(
      rows.map((r) => [
        r.unionId,
        { tag: r.tag, name: r.name, badgeId: r.before?.badgeId ?? null, rank: r.rank },
      ]),
    );
    const alliances = allianceMoversSoFar(soFar.progress.standings, labels, gains);
    const older = (at: Date) => (soFar.at && at < soFar.at ? clock.hhmm(at) : null);
    return [
      allianceScope(alliances, eventId, changes, copy, older),
      memberScope(movers.members, copy.ledger.members, older),
    ];
  }
  return [
    allianceScope(movers.alliances, eventId, changes, copy),
    memberScope(movers.members, copy.ledger.members),
  ];
}

/** Biggest changes' lists, and the tab it opens on (`kvkLead`). */
async function moversOf(...args: Parameters<typeof moverScopesOf>) {
  return { scopes: moverScopesOf(...args), lead: await kvkLead(args[3]) };
}

/**
 * When the numbers next change: while a reading is due or the End is read, what the "So far" lines say, so
 * never a time that has passed; otherwise the next snapshot on the schedule, for a past event too (owner,
 * 2026-11-05). An End run that stopped counts as run: the event itself promises nothing then.
 */
const nextAt = (detail: Detail, progress: EventProgress | null, now: Date) =>
  progress?.next || progress?.endRun === "running"
    ? nextAhead(progress)
    : nextUpdateAt(
        [...detail.snapshots, ...(detail.endRun ? [detail.endRun] : [])].map((s) => s.phase),
        detail,
        nextEvent(nextUpdateFrom(detail, now), getEnv()),
        nextUpdateFrom(detail, now),
      );

/** When the End ran; null until it has. */
function endTime(detail: Detail): Date | null {
  const end = endShown(detail);
  return end ? (end.finishedAt ?? end.startedAt) : null;
}

type ViewProps = Page & {
  events: Events;
  homeId: number | null;
  /** The page's address and the pulse interval its query splits (`?interval=`, D158 rule 7 (b)). */
  drill: PulseDrill;
  /** Shown under Movers: the event page's server-wide Kills by time (`/events/[id]` only). */
  belowMovers?: ReactNode;
};

/** The sections the top's result links reach (issue 939). */
const resultsOf = (
  page: Page,
  scopes: ReturnType<typeof moverScopesOf>,
  progress: Awaited<ReturnType<typeof loadProgress>>,
) => ({
  movers: scopes.some((s) => Object.values(s.lists).some((l) => l && l.length > 0)),
  turnout: page.turnout !== null,
  carried: page.carried !== null,
  during: progress !== null && progress.ended && progress.readings > 0,
});

/** The ledger's table. */
function Ledger({
  page: { detail, names },
  rows,
  newest,
  clock,
  copy,
}: {
  page: Page;
  rows: ComparisonRow[];
  /** The newest reading while there is no End; null otherwise. */
  newest: Date | null;
  clock: Clock;
  copy: Dictionary;
}) {
  return (
    <StatTable
      leadLabel={copy.ledger.alliance}
      columns={[copy.ledger.might, copy.ledger.kills, copy.ledger.members]}
      rows={rows.map((r) => toStatRow(detail.id, r, newest, names.get(r.unionId), clock, copy))}
      empty={emptyLine(detail.manual, detail.snapshots.length, copy)}
      copy={copy}
    />
  );
}

export async function EventView({ events, homeId, drill, belowMovers, ...page }: ViewProps) {
  const { detail, changes, movers, matchup } = page;
  const now = new Date();
  const [clock, copy, locale, progress, gains] = await Promise.all([
    requestClock(),
    requestCopy(),
    requestLocale(),
    loadProgress(detail, now),
    loadEventGains(detail.id),
  ]);
  // `/` is the Ledger tab; `/events/[id]` is an event opened from Events and has the breadcrumb (issue 1065).
  const section = drill.path === "/" ? "ledger" : "events";
  const soFar = soFarView(progress);
  const newest = soFar?.at ?? null;
  const rows = await rowsOf(page, soFar, clock, copy, gains);
  const moverView = await moversOf(movers, rows, soFar, detail.id, changes, clock, copy, gains);
  const tags = tagsOf(rows, page.names);
  const basis = { soFar, coverage: page.coverage, tags, clock, copy };
  const liveProps = {
    eventId: detail.id,
    rows,
    tags,
    endAt: endTime(detail),
    ...{ clock, copy, locale, drill },
  };
  const results = resultsOf(page, moverView.scopes, progress);
  return (
    <>
      <SiteHeader {...{ events, homeId, clock, copy }} currentId={detail.id} section={section} />
      <KeepPlace version={now.getTime()} />
      <main id="main" className="scroll-mt-header mx-auto max-w-[960px] px-4 py-4 sm:px-6">
        {section === "events" && <Breadcrumbs crumbs={eventCrumbs(detail, clock, copy)} />}
        <TitleBand copy={copy} />
        <EventHead detail={detail} events={events} clock={clock} copy={copy} />
        <EventNotes {...{ events, homeId, clock, copy }} detailId={detail.id} />
        {progress && <LiveStrip {...liveProps} progress={progress} />}
        <LivePage
          eventId={detail.id}
          progress={progress}
          keys={[page.reading]}
          ends={[liveProps.endAt !== null]}
        />
        <EventResults eventId={detail.id} has={results} copy={copy} />
        <TopStatus
          worst={rows.map((r) => worstOf(fresh(r.before), fresh(r.after)))}
          live={progress?.live === true}
          {...{ detail, now, clock, copy }}
        />
        <Legend
          memberMark={rows.some((r) => r.metrics.some((m) => m.memberMark || m.split))}
          split={rows.some((r) => r.metrics.some((m) => m.split))}
          copy={copy}
        />
        <MyAllianceJump tags={Object.fromEntries(rows.map((r) => [r.unionId, r.tag]))} />
        <LivePlaces
          key={detail.id}
          live={soFar !== null}
          sections={progress && <LiveSections {...liveProps} progress={progress} />}
        >
          <Basis {...basis} note={copy.ledger.soFarRanks} />
          <WindowsNote several={detail.several && liveProps.endAt !== null} copy={copy} />
          <Ledger {...{ page, rows, newest, clock, copy }} />
          <AllAlliancesLink copy={copy} />
          <NextUpdate
            at={nextAt(detail, progress, now)}
            manual={detail.manual}
            clock={clock}
            copy={copy}
          />
          {matchup && <Matchup data={matchup} endAt={detail.afterAt} event={detail} />}
          <KvkMud detail={detail} order={rows.map((r) => r.unionId)} />
          <Movers {...moverView} several={detail.several} note={<Basis {...basis} />} />
          {belowMovers}
        </LivePlaces>
        <WarSections {...{ page, basis, newest }} ended={liveProps.endAt !== null} />
      </main>
      <SiteFooter copy={copy} />
    </>
  );
}
