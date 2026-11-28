// The comparison page for one event: `/` and `/events/[id]` render this (plan Phase 5, 5f). Top to
// bottom: ledger title and byline, the event's date, the status strip and legend, then every alliance by
// rank. Quota, run errors and the run buttons live on /admin. The game's own board feeds no number on this
// page (owner, 2026-11-05): here it is only a cross-check. D133 shows its numbers on /alliances and each
// alliance's own page, labelled "Ranks board", and this page links there.
import type { ReactNode } from "react";

import { TextLink } from "@/lib/brand/components/TextLink";
import type { NameHistoryEntry } from "@/lib/compute";
import { type Dictionary } from "@/lib/copy";
import { getEnv } from "@/lib/env";
import { isOn } from "@/lib/flags";
import { soFarOf } from "@/lib/live";
import {
  allianceMoversSoFar,
  type EventProgress,
  type getEventDetail,
  type listEvents,
  type RosterChange,
} from "@/lib/queries";
import type { getEventPage } from "@/lib/queries/event-page";
import { nextEvent } from "@/lib/schedule";
import { fill } from "@/lib/words";

import { BalanceLink, CompareLink } from "./ComparePicker";
import { DetailTable, figureRows } from "./DetailLines";
import { endShown } from "./end-time";
import { loadProgress } from "./event-page";
import {
  comparisonRows,
  emptyLine,
  nextUpdateAt,
  withSinceLast,
  withSoFar,
  type AllianceCell,
  type ComparisonRow,
} from "./event-rows";
import { eventTitle, ManualMark } from "./EventLabel";
import { ExactToggle } from "./ExactToggle";
import { allianceLabel, rowAnchor, type Clock } from "./format";
import { GapNote } from "./GapNote";
import { KILLS_BY_TIME_ID } from "./KillsByTime";
import { LivePage } from "./LivePage";
import { LiveSections, LiveStrip } from "./LiveProgress";
import type { PulseDrill } from "./LivePulse";
import { requestClock, requestCopy, requestLocale } from "./locale";
import { Matchup } from "./Matchup";
import { allianceScope, memberScope } from "./mover-lists";
import { Movers } from "./Movers";
import { MyAllianceJump } from "./MyAlliance";
import { AllianceBadge } from "./Pictures";
import { sharedAllianceList } from "./public-reads";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { Basis, nextAhead } from "./SoFar";
import { StatTable, type StatRow } from "./StatTable";
import { FreshDots, Legend, NextUpdate, SideHead, worstOf, type FreshState } from "./Status";
import { TopStatus } from "./TopStatus";
import { WhoCarried } from "./WhoCarried";
import { WhoFought } from "./WhoFought";

type Page = NonNullable<Awaited<ReturnType<typeof getEventPage>>["page"]>;
type Movers = Page["movers"];
type Detail = NonNullable<Awaited<ReturnType<typeof getEventDetail>>>;
type Events = Awaited<ReturnType<typeof listEvents>>;

const fresh = (c: AllianceCell | undefined): FreshState | null =>
  c ? { isFresh: c.isFresh, updatedAt: c.sourceUpdatedAt, failed: c.failed } : null;

/** The full figures behind the simple card (DESIGN.md `details-table`): one table whose heads are the two
 * snapshot times, then the name history. */
function RowDetail({
  r,
  history,
  clock,
  copy,
}: {
  r: ComparisonRow;
  history: NameHistoryEntry[] | undefined;
  clock: Clock;
  copy: Dictionary;
}) {
  return (
    <>
      <DetailTable
        corner={clock.zone}
        from={<SideHead s={fresh(r.before)} clock={clock} copy={copy} />}
        to={
          r.after ? (
            <SideHead s={fresh(r.after)} clock={clock} copy={copy} />
          ) : r.soFarAt ? (
            clock.hhmm(r.soFarAt)
          ) : null
        }
        rows={figureRows(r.metrics, r.ranks, copy.ledger.ranking)}
      />
      {history && history.length > 1 && (
        <ul className="mt-2 text-ink/70">
          {history.map((h) => (
            <li key={`${h.tag}|${h.name}`}>
              <bdi>{allianceLabel(h.tag, h.name)}</bdi> · {clock.day(h.firstSeen)} –{" "}
              {clock.day(h.lastSeen)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The row with its "since" line under each figure when it changed a lot since the previous event (issue
 * 473). The figures shown are the End's, or the Start's when the End failed. */
function sinceLast(
  r: ComparisonRow,
  previous: Page["previous"],
  clock: Clock,
  copy: Dictionary,
): ComparisonRow {
  if (!previous) return r;
  const shown = r.after && !r.after.failed ? r.after : r.before;
  const label = fill(copy.ledger.sinceLast, { date: clock.day(previous.at) });
  const fresh = shown?.isFresh === true && !shown.failed;
  return { ...r, metrics: withSinceLast(r.metrics, previous.rows.get(r.unionId), fresh, label) };
}

/** Under the name: the earlier name, and while there is no End the time of figures older than `newest`. */
function subOf(r: ComparisonRow, newest: Date | null, clock: Clock, copy: Dictionary) {
  const was =
    r.formerly && fill(copy.ledger.was, { name: allianceLabel(r.formerly.tag, r.formerly.name) });
  const older =
    r.soFarAt && newest && r.soFarAt < newest
      ? fill(copy.ledger.asOf, { time: clock.time(r.soFarAt) })
      : null;
  return [was, older].filter(Boolean).join(" · ") || null;
}

function toStatRow(
  eventId: number,
  r: ComparisonRow,
  newest: Date | null,
  history: NameHistoryEntry[] | undefined,
  clock: Clock,
  copy: Dictionary,
): StatRow {
  // The After failed, or the others have readings so far and this row has none (`newest`): the card keeps the
  // Before figures and names their time instead of a bare `—`.
  const onlyBefore = r.after?.failed || (newest !== null && !r.soFarAt);
  const beforeTime = onlyBefore ? r.before?.sourceUpdatedAt : null;
  const at = beforeTime ? clock.time(beforeTime) : null;
  return {
    key: String(r.unionId),
    anchor: rowAnchor(r.unionId),
    href: `/events/${eventId}/alliances/${r.unionId}`,
    members: `/events/${eventId}/alliances/${r.unionId}`,
    rank: { n: r.rank, move: r.rank === null ? null : r.ranks.might.move },
    lead: allianceLabel(r.tag, r.name),
    icon: <AllianceBadge badgeId={r.after?.badgeId ?? r.before?.badgeId} />,
    sub: subOf(r, newest, clock, copy),
    metrics: at ? r.metrics.map((m) => (m.value === null ? m : { ...m, at })) : r.metrics,
    summary: <FreshDots before={fresh(r.before)} after={fresh(r.after)} copy={copy} />,
    detail: <RowDetail r={r} history={history} clock={clock} copy={copy} />,
  };
}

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

/** The event's date (and name) with the compare and exact-numbers controls. */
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

/** The ledger's changes leave out what happened between windows (D160). */
const skipsGap = (detail: Detail, soFar: SoFarView) =>
  soFar ? soFar.progress.skipsGap : detail.between !== undefined;

/** The event's alliances' tags: the rows' own, and the newest known one of an alliance with no row. */
const tagsOf = (rows: ComparisonRow[], names: Page["names"]) =>
  new Map([
    ...[...names].flatMap(([id, list]) => {
      const tag = list.at(-1)?.tag;
      return tag ? [[id, tag] as const] : [];
    }),
    ...rows.map((r) => [r.unionId, r.tag] as const),
  ]);

/** The ledger's rows: so far, at each alliance's latest reading, and the line since the previous event. */
function rowsOf(
  { detail, changes, names, ranks, previous }: Page,
  soFar: SoFarView,
  clock: Clock,
  copy: Dictionary,
) {
  return comparisonRows(detail.snapshots, changes, names, ranks, copy, detail.between)
    .map((r) => (soFar ? withSoFar(r, soFar.standings.get(r.unionId)) : r))
    .map((r) => sinceLast(r, previous, clock, copy));
}

function moverScopesOf(
  movers: Movers,
  rows: ComparisonRow[],
  soFar: SoFarView,
  eventId: number,
  changes: Map<number, RosterChange>,
  clock: Clock,
  copy: Dictionary,
) {
  if (soFar) {
    const labels = new Map(
      rows.map((r) => [
        r.unionId,
        { tag: r.tag, name: r.name, badgeId: r.before?.badgeId ?? null, rank: r.rank },
      ]),
    );
    const alliances = allianceMoversSoFar(soFar.progress.standings, labels);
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
        nextEvent(now, getEnv()),
        now,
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

/** By alliance, the time of a War turnout so far that is older than the newest reading. */
const turnoutTimes = (turnout: NonNullable<Page["turnout"]>, newest: Date | null, clock: Clock) =>
  Object.fromEntries(
    turnout.withKills.flatMap((t) =>
      t.at && newest && t.at < newest ? [[t.unionId, clock.hhmm(t.at)]] : [],
    ),
  );

export async function EventView({ events, homeId, drill, belowMovers, ...page }: ViewProps) {
  const { detail, changes, movers, turnout, carried, matchup } = page;
  const now = new Date();
  const [clock, copy, locale, progress] = await Promise.all([
    requestClock(),
    requestCopy(),
    requestLocale(),
    loadProgress(detail, now),
  ]);
  const soFar = soFarView(progress);
  const newest = soFar?.at ?? null;
  const rows = rowsOf(page, soFar, clock, copy);
  const moverScopes = moverScopesOf(movers, rows, soFar, detail.id, changes, clock, copy);
  const tags = tagsOf(rows, page.names);
  const basis = { soFar, coverage: page.coverage, tags, clock, copy };
  const liveProps = {
    eventId: detail.id,
    killsHref: `/events/${detail.id}#${KILLS_BY_TIME_ID}`,
    rows,
    tags,
    endAt: endTime(detail),
    ...{ clock, copy, locale, drill },
  };
  const hasMovers = moverScopes.some((s) => Object.values(s.lists).some((l) => l && l.length > 0));
  return (
    <>
      <SiteHeader events={events} currentId={detail.id} homeId={homeId} clock={clock} copy={copy} />
      <main id="main" className="scroll-mt-20 mx-auto max-w-[960px] px-4 py-4 sm:px-6">
        <TitleBand copy={copy} />
        <EventHead detail={detail} events={events} clock={clock} copy={copy} />
        {progress && <LiveStrip {...liveProps} progress={progress} />}
        <LivePage
          eventId={detail.id}
          progress={progress}
          keys={[page.reading]}
          ends={[liveProps.endAt !== null]}
        />
        <TopStatus
          worst={rows.map((r) => worstOf(fresh(r.before), fresh(r.after)))}
          live={progress?.live === true}
          hasDuring={progress !== null && progress.ended && progress.readings > 0}
          {...{ detail, hasMovers, now, clock, copy }}
        />
        <Legend
          memberMark={rows.some((r) => r.metrics.some((m) => m.memberMark || m.split))}
          split={rows.some((r) => r.metrics.some((m) => m.split))}
          copy={copy}
        />
        <MyAllianceJump tags={Object.fromEntries(rows.map((r) => [r.unionId, r.tag]))} />
        {progress && <LiveSections {...liveProps} progress={progress} placement="above" />}
        <Basis {...basis} note={copy.ledger.soFarRanks} />
        <GapNote show={skipsGap(detail, soFar)} copy={copy} />
        <Ledger {...{ page, rows, newest, clock, copy }} />
        <AllAlliancesLink copy={copy} />
        <NextUpdate
          at={nextAt(detail, progress, now)}
          manual={detail.manual}
          clock={clock}
          copy={copy}
        />
        {matchup && <Matchup data={matchup} endAt={detail.afterAt} />}
        <Movers scopes={moverScopes} note={<Basis {...basis} />} />
        {belowMovers}
        {progress && <LiveSections {...liveProps} progress={progress} placement="below" />}
        {turnout && (
          <WhoFought
            eventId={detail.id}
            lists={turnout}
            note={<Basis {...basis} />}
            times={turnoutTimes(turnout, newest, clock)}
          />
        )}
        {carried && (
          <WhoCarried eventId={detail.id} carried={carried} note={<Basis {...basis} />} />
        )}
      </main>
      <SiteFooter copy={copy} />
    </>
  );
}
