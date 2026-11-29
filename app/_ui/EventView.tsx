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
import type { getEventDetail, ListedEvent, RosterChange } from "@/lib/queries";
import type { getEventPage } from "@/lib/queries/event-page";
import { nextEvent } from "@/lib/schedule";
import { fill } from "@/lib/words";

import { BalanceLink, CompareLink } from "./ComparePicker";
import { DetailTable, figureRows } from "./DetailLines";
import { isUpcoming } from "./event-index";
import { loadProgress } from "./event-page";
import {
  comparisonRows,
  emptyLine,
  nextUpdateAt,
  withSinceLast,
  type AllianceCell,
  type ComparisonRow,
} from "./event-rows";
import { eventTitle, ManualMark } from "./EventLabel";
import { ExactToggle } from "./ExactToggle";
import { allianceLabel, rowAnchor, type Clock } from "./format";
import { LiveSections, LiveStrip } from "./LiveProgress";
import type { PulseDrill } from "./LivePulse";
import { requestClock, requestCopy, requestLocale } from "./locale";
import { Matchup } from "./Matchup";
import { MissingWindows } from "./MissingWindows";
import { allianceScope, memberScope } from "./mover-lists";
import { Movers } from "./Movers";
import { MyAllianceJump } from "./MyAlliance";
import { AllianceBadge } from "./Pictures";
import { sharedAllianceList } from "./public-reads";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import { StatTable, type StatRow } from "./StatTable";
import { FreshDots, Legend, NextUpdate, SideHead, worstOf, type FreshState } from "./Status";
import { TopStatus } from "./TopStatus";
import { WhoCarried } from "./WhoCarried";
import { WhoFought } from "./WhoFought";
import { WindowsNote } from "./WindowsNote";

type Page = NonNullable<Awaited<ReturnType<typeof getEventPage>>["page"]>;
type Movers = Page["movers"];
type Detail = NonNullable<Awaited<ReturnType<typeof getEventDetail>>>;
type Events = ListedEvent[];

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
        to={r.after ? <SideHead s={fresh(r.after)} clock={clock} copy={copy} /> : null}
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

function toStatRow(
  eventId: number,
  r: ComparisonRow,
  history: NameHistoryEntry[] | undefined,
  clock: Clock,
  copy: Dictionary,
): StatRow {
  // The After failed: the card keeps the Before figures and names their time instead of a bare `—`.
  const beforeTime = r.after?.failed ? r.before?.sourceUpdatedAt : null;
  const at = beforeTime ? clock.time(beforeTime) : null;
  return {
    key: String(r.unionId),
    anchor: rowAnchor(r.unionId),
    href: `/events/${eventId}/alliances/${r.unionId}`,
    members: `/events/${eventId}/alliances/${r.unionId}`,
    rank: { n: r.rank, move: r.rank === null ? null : r.ranks.might.move },
    lead: allianceLabel(r.tag, r.name),
    icon: <AllianceBadge badgeId={r.after?.badgeId ?? r.before?.badgeId} />,
    sub:
      r.formerly && fill(copy.ledger.was, { name: allianceLabel(r.formerly.tag, r.formerly.name) }),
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

function moverScopesOf(
  movers: Movers,
  eventId: number,
  changes: Map<number, RosterChange>,
  copy: Dictionary,
) {
  return [
    allianceScope(movers.alliances, eventId, changes, copy),
    memberScope(movers.members, copy.ledger.members),
  ];
}

/** Kill share's place for an event with several windows, while its flag is on: why there is none (D83). */
export async function NoKillShare({ detail, copy }: { detail: Detail; copy: Dictionary }) {
  if (!detail.several || !endTime(detail) || !(await isOn("kill-vs-might"))) return null;
  return (
    <section aria-labelledby="who-carried-h" className="mt-8">
      <h2 id="who-carried-h" className="font-subhead text-display-md">
        {copy.ledger.carried}
      </h2>
      <p className="text-body-sm text-ink/70">{copy.ledger.carriedWindows}</p>
    </section>
  );
}

/** When the End ran; null until it has. */
function endTime(detail: Detail): Date | null {
  const end = detail.snapshots.find((s) => s.phase === "after");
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

export async function EventView({ events, homeId, drill, belowMovers, ...page }: ViewProps) {
  const { detail, changes, names, ranks, movers, turnout, carried, previous, matchup } = page;
  const now = new Date();
  const [clock, copy, locale, progress] = await Promise.all([
    requestClock(),
    requestCopy(),
    requestLocale(),
    loadProgress(detail, now),
  ]);
  const rows = comparisonRows(detail.snapshots, changes, names, ranks, copy, detail.between).map(
    (r) => sinceLast(r, previous, clock, copy),
  );
  const moverScopes = moverScopesOf(movers, detail.id, changes, copy);
  const liveProps = {
    eventId: detail.id,
    rows,
    endAt: endTime(detail),
    clock,
    copy,
    locale,
    drill,
  };
  const hasMovers = moverScopes.some((s) => Object.values(s.lists).some((l) => l && l.length > 0));
  return (
    <>
      <SiteHeader events={events} currentId={detail.id} homeId={homeId} clock={clock} copy={copy} />
      <main id="main" className="scroll-mt-20 mx-auto max-w-[960px] px-4 py-4 sm:px-6">
        <TitleBand copy={copy} />
        <EventHead detail={detail} events={events} clock={clock} copy={copy} />
        <EventNotes {...{ events, homeId, clock, copy }} detailId={detail.id} />
        {progress && <LiveStrip {...liveProps} progress={progress} />}
        <TopStatus
          detail={detail}
          worst={rows.map((r) => worstOf(fresh(r.before), fresh(r.after)))}
          hasMovers={hasMovers}
          live={progress?.live === true}
          hasDuring={progress !== null && !progress.live && progress.readings > 0}
          now={now}
          clock={clock}
          copy={copy}
        />
        <Legend
          memberMark={rows.some((r) => r.metrics.some((m) => m.memberMark || m.split))}
          split={rows.some((r) => r.metrics.some((m) => m.split))}
          copy={copy}
        />
        <MyAllianceJump tags={Object.fromEntries(rows.map((r) => [r.unionId, r.tag]))} />
        {progress && <LiveSections {...liveProps} progress={progress} placement="above" />}
        <WindowsNote several={detail.several && liveProps.endAt !== null} copy={copy} />
        <StatTable
          leadLabel={copy.ledger.alliance}
          columns={[copy.ledger.might, copy.ledger.kills, copy.ledger.members]}
          rows={rows.map((r) => toStatRow(detail.id, r, names.get(r.unionId), clock, copy))}
          empty={emptyLine(detail.manual, detail.snapshots.length, copy)}
          copy={copy}
        />
        <AllAlliancesLink copy={copy} />
        <NextUpdate
          at={nextUpdateAt(
            detail.snapshots.map((s) => s.phase),
            detail,
            nextEvent(now, getEnv()),
            now,
          )}
          manual={detail.manual}
          clock={clock}
          copy={copy}
        />
        {matchup && <Matchup data={matchup} endAt={detail.afterAt} />}
        <Movers scopes={moverScopes} several={detail.several} />
        {belowMovers}
        {progress && <LiveSections {...liveProps} progress={progress} placement="below" />}
        {turnout && <WhoFought eventId={detail.id} lists={turnout} />}
        {carried && <WhoCarried eventId={detail.id} carried={carried} />}
        <NoKillShare detail={detail} copy={copy} />
      </main>
      <SiteFooter copy={copy} />
    </>
  );
}
