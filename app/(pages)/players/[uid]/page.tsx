// `/players/[uid][?range=7d|30d|90d]`: one player, on the alliance page's head and growth card (issue 824): the
// photo, the name and the head's facts; might and kills over 7, 30 or 90 days of daily reads, with the 7-day
// comparison line and the events' readings as hollow dots (what was "Daily progress", issue 270); then History:
// the timelines and name history, day by day (issue 773) and the across-events view (plan Phase 5d, 5e).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { AsOf, publicAsOf } from "@/app/_ui/AsOf";
import { Breadcrumbs } from "@/app/_ui/Breadcrumbs";
import { PlayerCompareLink } from "@/app/_ui/ComparePicker";
import { DossierHead } from "@/app/_ui/DossierHead";
import { loadPlayerSteps } from "@/app/_ui/event-gains";
import { loadLive, loadSoFar } from "@/app/_ui/event-page";
import { ExactToggle } from "@/app/_ui/ExactToggle";
import { allianceLabel, type Clock } from "@/app/_ui/format";
import { rangeOf } from "@/app/_ui/growth";
import { GrowthCard } from "@/app/_ui/GrowthCard";
import { JumpLink } from "@/app/_ui/JumpLink";
import { KeepPlace } from "@/app/_ui/KeepPlace";
import { cardText, playerCard } from "@/app/_ui/link-card-facts";
import { LivePage } from "@/app/_ui/LivePage";
import { notFoundTitle, requestClock, requestCopy, requestLocale } from "@/app/_ui/locale";
import { MissingWindows } from "@/app/_ui/MissingWindows";
import { pageMain } from "@/app/_ui/page-frame";
import { AllianceBadge, PlayerAvatar } from "@/app/_ui/Pictures";
import { PlayerAcrossEvents } from "@/app/_ui/PlayerAcrossEvents";
import { PlayerDays } from "@/app/_ui/PlayerDays";
import { HistoryHeading, playerFacts, playerGrowth, playerNewest } from "@/app/_ui/PlayerDossier";
import { bandsOf, EventNote, summaryText } from "@/app/_ui/PlayerProgress";
import { PlayerThroughEvent } from "@/app/_ui/PlayerThroughEvent";
import { cardPreview } from "@/app/_ui/preview";
import { sharedEvents, sharedPlayer, sharedPlayerEvent } from "@/app/_ui/public-reads";
import { SiteFooter } from "@/app/_ui/SiteFooter";
import { SiteHeader } from "@/app/_ui/SiteHeader";
import { notInNewest, soFarText } from "@/app/_ui/SoFar";
import { SoFarLine } from "@/app/_ui/SoFarLine";
import { LABEL } from "@/app/_ui/StatTable";
import { Legend } from "@/app/_ui/Status";
import { loadWeekKills } from "@/app/_ui/week-kills";
import { WeekKillsCard } from "@/app/_ui/WeekKills";
import { TextLink } from "@/lib/brand/components/TextLink";
import { type Dictionary } from "@/lib/copy";
import { getEnv } from "@/lib/env";
import { soFarOf } from "@/lib/live";
import { homeEvent, isDone, progressSteps, throughEvent, type PlayerHistory } from "@/lib/queries";
import { isGeneratedName } from "@/lib/schedule";
import { asOfText } from "@/lib/tracker-time";

function Timelines({
  history,
  clock,
  copy,
}: {
  history: PlayerHistory;
  clock: Clock;
  copy: Dictionary;
}) {
  const { names, alliances } = history;
  // One name and one alliance: the identity row already says it all.
  if (names.length < 2 && alliances.length < 2) return null;
  const span = (a: { firstSeen: Date; lastSeen: Date }) =>
    `${clock.day(a.firstSeen)} – ${clock.day(a.lastSeen)}`;
  return (
    <div className="mb-3 grid gap-3 text-sm sm:grid-cols-2">
      {names.length > 1 && (
        <div>
          <p className={LABEL}>{copy.ledger.names}</p>
          <ul>
            {names.map((n) => (
              <li key={n.name} className="break-words">
                <bdi>{n.name}</bdi> <span className="text-ink/70">· {span(n)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <p className={LABEL}>{copy.ledger.alliances}</p>
        <ul>
          {alliances.map((a) => (
            <li
              key={`${a.unionId}|${a.firstSeen.getTime()}`}
              className="flex flex-wrap items-center gap-x-2"
            >
              <TextLink
                href={`/events/${a.lastEventId}/alliances/${a.unionId}`}
                className="inline-flex min-h-11 items-center gap-2 font-medium"
              >
                <AllianceBadge badgeId={a.badgeId} />
                {allianceLabel(a.tag, a.name)}
              </TextLink>
              <span className="text-ink/70">· {span(a)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Shared by the page and its <title> within one request, and with every viewer until the next write (D143).
 * An unknown uid is not kept (lib/public-cache.ts). */
const loadPlayer = cache(async (uid: number) => {
  const [player, events] = await Promise.all([sharedPlayer(uid), sharedEvents()]);
  return player && { ...player, events };
});

type Params = Promise<{ uid: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

/** Day by day's cursor (`?before=<ISO time>`); a malformed one reads as the newest page. */
const beforeOf = async (searchParams: Search) => {
  const { before } = await searchParams;
  const ms = typeof before === "string" ? Date.parse(before) : Number.NaN;
  return Number.isNaN(ms) ? null : new Date(ms);
};

const uidOf = async (params: Params) => {
  const { uid } = await params;
  return /^\d{1,15}$/.test(uid) ? Number(uid) : null;
};

/** `Name · Event Ledger`, with the player's card as the link preview (issue 830). */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const uid = await uidOf(params);
  const data = uid === null ? null : await loadPlayer(uid);
  if (!data) return notFoundTitle();
  const [copy, locale] = await Promise.all([requestCopy(), requestLocale()]);
  const title = `${data.history.current.name} · ${copy.site.name}`;
  const facts = cardText(playerCard(data, copy, locale));
  return { title, ...cardPreview(`/img/card/player/${data.history.uid}`, title, facts) };
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadPlayer>>>;

/** The sampled events the player was read in, newest first: those of their history, and a running one whose
 * samples list them though its Start does not. */
async function eventsOf({ history, events }: Loaded) {
  const known = new Set(history.rows.map((r) => r.eventId));
  const read = await Promise.all(
    events.map(async (e) => {
      if (!e.sampled) return false;
      if (known.has(e.id) || isDone(e)) return known.has(e.id);
      return (
        (await loadSoFar(e.id)) !== null && (await sharedPlayerEvent(history.uid, e.id)) !== null
      );
    }),
  );
  return events.filter((_, i) => read[i]);
}

/** "Through the event": the sampled events the player was read in, newest first, and the one `?through=`
 * names, else the newest; null when there is none. */
async function throughOf(
  data: Loaded,
  sp: Record<string, string | string[] | undefined>,
  clock: Clock,
) {
  const options = (await eventsOf(data)).map((e) => ({
    id: e.id,
    label: isGeneratedName(e.name) ? clock.weekday(e.eventAtUtc) : e.name,
  }));
  const asked = typeof sp.through === "string" ? Number(sp.through) : Number.NaN;
  const selected = options.find((o) => o.id === asked)?.id ?? options[0]?.id;
  if (selected === undefined) return null;
  // The live part first: a reading stored between the two reads then shows as new on the page's next poll.
  const live = await loadLive(selected);
  const readings = await sharedPlayerEvent(data.history.uid, selected);
  if (!readings) return null;
  // The page's other query values, kept when another event is picked.
  const keep = Object.fromEntries(
    (["range", "before"] as const).flatMap((k) => {
      const v = sp[k];
      return typeof v === "string" ? [[k, v]] : [];
    }),
  );
  // The player's own latest usable reading, for the "So far" line.
  const latest = readings.findLast((r) => r.kind === "sample" && r.read && r.isFresh);
  // Some tracked alliance of the newest reading lists the player, though maybe with stale figures.
  const newest = live && soFarOf(live.progress.standings).at;
  const inNewest = readings.some((r) => r.read && r.at.getTime() === newest?.getTime());
  const ended = readings.some((r) => r.kind === "after");
  const soFar = live && { ...live, at: latest?.at ?? null, inNewest, ended };
  const windows = Math.max(...readings.map((r) => (r.base ? 1 : (r.window ?? 1))));
  // D173: each kills change is the player's known gain (`loadPlayerSteps`); undefined keeps today's.
  const steps = await loadPlayerSteps(data.history.uid, selected);
  return { options, selected, lines: throughEvent(readings, steps), windows, keep, soFar };
}

/** "So far" over "Through the event" while its event has no End, with the page's refresh. */
function ThroughLive({
  through: { selected, soFar },
  clock,
  copy,
}: {
  through: NonNullable<Awaited<ReturnType<typeof throughOf>>>;
  clock: Clock;
  copy: Dictionary;
}) {
  if (!soFar) return null;
  const { progress, at, inNewest, ended } = soFar;
  return (
    <>
      {soFar.soFar && !ended && (
        <SoFarLine
          text={soFarText(progress, { at }, clock, copy)}
          notes={[inNewest ? null : notInNewest(progress, at, clock, copy)]}
        />
      )}
      {/* The event list, which has no End while `soFar` is there, and the player's readings. */}
      <LivePage eventId={selected} progress={progress} ends={[false, ended]} />
    </>
  );
}

/** The History tab: the timelines and name history, day by day and the across-events view. */
function History({
  data: { history, progress, events },
  before,
  through,
  clock,
  locale,
  copy,
}: {
  data: Loaded;
  before: Date | null;
  through: Awaited<ReturnType<typeof throughOf>>;
  clock: Clock;
  locale: string;
  copy: Dictionary;
}) {
  // "Minute by minute ›" on each Across events card whose event is in the picker.
  const listed = new Set(through?.options.map((o) => o.id));
  return (
    <>
      <HistoryHeading copy={copy} />
      <div className="mt-3">
        <Legend copy={copy} />
      </div>
      <MissingWindows
        events={events.filter((e) => history.rows.some((r) => r.eventId === e.id))}
        clock={clock}
        copy={copy}
      />
      <Timelines history={history} clock={clock} copy={copy} />
      <PlayerDays
        uid={history.uid}
        steps={progressSteps(progress.readings)}
        several={new Set(history.rows.flatMap((r) => (r.several ? [r.eventId] : [])))}
        before={before}
        clock={clock}
        copy={copy}
      />
      <PlayerAcrossEvents
        rows={history.rows}
        clock={clock}
        showAlliance={new Set(history.alliances.map((a) => a.unionId)).size > 1}
        throughHref={(id) =>
          listed.has(id) ? `/players/${history.uid}?through=${id}#through` : null
        }
      />
      {through && (
        <PlayerThroughEvent
          uid={history.uid}
          options={through.options}
          selected={through.selected}
          lines={through.lines}
          windows={through.windows}
          keep={through.keep}
          live={<ThroughLive through={through} clock={clock} copy={copy} />}
          clock={clock}
          locale={locale}
          copy={copy}
        />
      )}
    </>
  );
}

/** The head: photo, name, Compare and the exact-numbers switch, the facts, and when they were read. */
function Head({ data, clock, copy }: { data: Loaded; clock: Clock; copy: Dictionary }) {
  const { history, read } = data;
  const { current, uid } = history;
  const newest = playerNewest(data);
  return (
    <>
      <DossierHead
        picture={<PlayerAvatar uid={uid} photo={current} size="lg" />}
        title={<bdi>{current.name}</bdi>}
        actions={
          <>
            <PlayerCompareLink
              eventIds={history.rows.map((r) => r.eventId)}
              uid={uid}
              copy={copy}
            />
            <ExactToggle />
          </>
        }
        facts={playerFacts({ read, newest, history, copy })}
      />
      <AsOf className="mt-1" text={asOfText({ at: newest.at }, clock, publicAsOf(copy))} />
    </>
  );
}

/** Down to "Through the event", below the growth card and the History cards (issue 939). */
const ThroughLink = ({ copy }: { copy: Dictionary }) => (
  <JumpLink
    id="through"
    className="text-link inline-flex min-h-11 items-center text-sm font-medium"
  >
    {copy.history.throughTitle} <span aria-hidden="true">&nbsp;↓</span>
  </JumpLink>
);

export default async function PlayerPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const uid = await uidOf(params);
  if (uid === null) notFound();
  const [data, clock, copy, locale, before, sp] = await Promise.all([
    loadPlayer(uid),
    requestClock(),
    requestCopy(),
    requestLocale(),
    beforeOf(searchParams),
    searchParams,
  ]);
  if (!data) notFound();
  const { events, progress } = data;
  const { alliance } = playerNewest(data);
  const growth = playerGrowth(progress.readings, locale, copy);
  const bands = bandsOf(progress.readings);
  const range = rangeOf(sp.range);
  const [through, week] = await Promise.all([throughOf(data, sp, clock), loadWeekKills({ uid })]);
  return (
    <>
      <SiteHeader
        events={events}
        currentId={null}
        homeId={homeEvent(events, new Date(), getEnv().SNAPSHOT_WINDOW_MIN)?.id ?? null}
        section="players"
        clock={clock}
        copy={copy}
      />
      <KeepPlace version={new Date().getTime()} />
      <main id="main" className={pageMain()}>
        <Breadcrumbs
          crumbs={[
            { key: "ledger", href: "/", label: copy.site.home },
            {
              key: "alliance",
              href: alliance.href,
              label: (
                <>
                  <AllianceBadge badgeId={alliance.badgeId} />
                  {allianceLabel(alliance.tag, alliance.name)}
                </>
              ),
            },
          ]}
        />
        <Head data={data} clock={clock} copy={copy} />
        {through && <ThroughLink copy={copy} />}
        {growth.length > 0 && (
          <GrowthCard
            series={growth}
            range={range}
            hrefOf={(r) => `/players/${uid}?range=${r}d`}
            clock={clock}
            copy={copy}
            lead={(toDaily) => summaryText(progress, range, toDaily, clock, locale, copy)}
            bands={bands}
            note={(drawn) => <EventNote bands={drawn} clock={clock} copy={copy} />}
          />
        )}
        <WeekKillsCard week={week} clock={clock} copy={copy} />
        <History
          data={data}
          before={before}
          through={through}
          clock={clock}
          locale={locale}
          copy={copy}
        />
      </main>
      <SiteFooter ornament="granny" copy={copy} />
    </>
  );
}
