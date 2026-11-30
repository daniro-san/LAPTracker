// The live event section (issue 307, D69): the strip while the event runs, the server pulse (kills per
// reading interval as bars) and the standings since Start. The strip shows from the Start; the pulse and
// the standings only once a reading exists. After the End the same blocks stay under "During the event".
// Every state has a word, a shape and a colour: the strip says "Live" beside its dot, a slot the game did
// not update is a hollow stub with the words in the Details table, the busiest 30 minutes are named in
// text and underlined.
import { Chip } from "@/lib/brand/components/Chip";
import { type Dictionary } from "@/lib/copy";
import { isOn } from "@/lib/flags";
import { soFarOf } from "@/lib/live";
import type { EventProgress } from "@/lib/queries";
import { fill } from "@/lib/words";

import { CoverageNote } from "./CoverageNote";
import type { ComparisonRow } from "./event-rows";
import { allianceLabel, compact, signOf, type Clock } from "./format";
import { Pulse, type PulseDrill } from "./LivePulse";
import { LiveStandings } from "./LiveStandings";
import { AllianceBadge } from "./Pictures";
import { sharedEventAllianceLabels } from "./public-reads";
import { SoFarAll, soFarText } from "./SoFar";
import type { StatRow } from "./StatTable";
import { WindowsNote } from "./WindowsNote";

type Progress = EventProgress;

/** The anchor of the finished event's "During the event" section (the jump link under the title). */
export const LIVE_DURING_ID = "live-during";

/** `NSE +10.9M · OGs +8.0M (13:00) · TmS +6.6M`: the three alliances that gained most kills since Start, with
 * the time of a figure older than the newest reading. */
function topThree(progress: Progress, rows: ComparisonRow[], clock: Clock, locale: string): string {
  const older = new Map(soFarOf(progress.standings).older.map((s) => [s.unionId, s.at]));
  const named = new Map(rows.map((r) => [r.unionId, r.tag]));
  return progress.standings
    .flatMap((s) => {
      const tag = named.get(s.unionId);
      const kills = s.change?.kills ?? 0;
      const at = older.get(s.unionId);
      const when = at ? `\u00a0(${clock.hhmm(at)})` : "";
      // A no-break space keeps a tag with its figure when the line wraps.
      return tag !== undefined && kills > 0
        ? [`${tag}\u00a0${signOf(kills)}${compact(kills, locale)}${when}`]
        : [];
    })
    .slice(0, 3)
    .join(" · ");
}

/** "● Live · So far, as of 12:30 server time · next reading 12:45" (before the first reading "No readings
 * yet · …"; while the End is read "Updating now"), the readings count beside it, who leads under it and the
 * way to Kills by time (`killsHref`). */
export function LiveStrip({
  progress,
  rows,
  tags,
  killsHref,
  clock,
  copy,
  locale,
}: {
  progress: Progress;
  rows: ComparisonRow[];
  tags: ReadonlyMap<number, string>;
  killsHref: string;
  clock: Clock;
  copy: Dictionary;
  locale: string;
}) {
  if (!progress.live && progress.endRun !== "running") return null;
  const top = topThree(progress, rows, clock, locale);
  const { at } = soFarOf(progress.standings);
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Chip
          tone="plum"
          icon={
            <span className="inline-flex size-4 items-center justify-center rounded-full border-2 border-plum">
              <span className="size-1.5 rounded-full bg-plum motion-safe:animate-pulse" />
            </span>
          }
        >
          <span className="font-semibold">{copy.ledger.live}</span>
          <span aria-hidden="true">·</span>
          <span>{soFarText(progress, { at, from: null }, clock, copy)}</span>
        </Chip>
        {progress.readings > 0 && (
          <span className="text-body-sm text-ink/70">
            {fill(copy.ledger.liveReadings, { n: progress.readings })}
          </span>
        )}
      </div>
      {top && <CoverageNote coverage={progress.coverage} tags={tags} copy={copy} />}
      {top && (
        <>
          <p className="mt-2 font-medium tabular-nums">
            {fill(copy.ledger.liveKillsSoFar, { kills: top })}
          </p>
          <WindowsNote several={progress.several} copy={copy} />
        </>
      )}
      {progress.readings > 0 && (
        <a
          href={killsHref}
          className="text-link inline-flex min-h-11 items-center text-sm font-medium"
        >
          {copy.killsRange.serverTitle}
          <span aria-hidden="true">&nbsp;›</span>
        </a>
      )}
    </div>
  );
}

type StandingOf = Progress["standings"][number];

/** The card's sub line. No change: the alliance was not read, or a side was stale, said in words. A change
 * from an older reading than the newest one says which reading it is from. */
function standingNote(
  s: StandingOf,
  { latestAt, windows }: Pick<Progress, "latestAt" | "windows">,
  clock: Clock,
  copy: Dictionary,
): string | null {
  if (!s.change) {
    if (s.latest === s.start) return copy.fresh.missing;
    // Both readings are fresh: a reading between the windows is what the change lacks (D160).
    const gap = windows > 1 && s.start.isFresh && s.latest.isFresh;
    return gap ? copy.killsRange.gap : `○ ${copy.fresh.stale}`;
  }
  return s.at && latestAt && s.at < latestAt
    ? fill(copy.status.lastUpdated, { time: clock.time(s.at) })
    : null;
}

const metric = (label: string, from: number | null, value: number | null, d: number | null) => ({
  label,
  value,
  from,
  base: from,
  delta: d,
});

/** Each alliance's might and kills since Start at its latest usable reading, most kills gained first. */
function Standings({
  progress,
  eventId,
  rows,
  endAt,
  clock,
  copy,
}: {
  progress: Progress;
  eventId: number;
  rows: ComparisonRow[];
  endAt: Date | null;
  clock: Clock;
  copy: Dictionary;
}) {
  const named = new Map(rows.map((r) => [r.unionId, r]));
  const statRows = progress.standings.flatMap((s, i): StatRow[] => {
    const r = named.get(s.unionId);
    if (!r) return [];
    return [
      {
        key: String(s.unionId),
        href: `/events/${eventId}/alliances/${s.unionId}`,
        rank: { n: s.change && s.change.kills !== null ? i + 1 : null },
        lead: allianceLabel(r.tag, r.name),
        icon: <AllianceBadge badgeId={r.after?.badgeId ?? r.before?.badgeId} />,
        sub: standingNote(s, progress, clock, copy),
        metrics: [
          metric(
            copy.ledger.kills,
            s.start.totalKills,
            s.latest.totalKills,
            s.change?.kills ?? null,
          ),
          metric(
            copy.ledger.might,
            s.start.totalPower,
            s.latest.totalPower,
            s.change?.power ?? null,
          ),
        ],
      },
    ];
  });
  // After the End the ledger above uses the End; these figures are the last reading's.
  const help =
    progress.ended && endAt && progress.latestAt
      ? fill(copy.ledger.liveDone, {
          time: clock.hhmm(progress.latestAt),
          end: clock.time(endAt),
        })
      : copy.ledger.liveStandingsHelp;
  return (
    <section aria-labelledby="live-standings">
      <h3 id="live-standings" className="font-subhead text-display-sm leading-tight">
        {progress.ended ? copy.ledger.liveStandingsDone : copy.ledger.liveStandings}
      </h3>
      <p className="mb-2 text-body-sm text-ink/70">{help}</p>
      <WindowsNote several={progress.several} copy={copy} />
      <LiveStandings rows={statRows} />
    </section>
  );
}

/** Each alliance's "[TAG] Name". One left out of the pulse that no row of the page has gets its newest name,
 * as on the fight clock. */
async function labelsOf(eventId: number, rows: ComparisonRow[], { noTotal = [] }: Progress) {
  const own = rows.map((r) => [r.unionId, allianceLabel(r.tag, r.name)] as const);
  const known = new Set(rows.map((r) => r.unionId));
  if (noTotal.every((id) => known.has(id))) return new Map(own);
  const listed = await sharedEventAllianceLabels(eventId);
  return new Map([...listed.map((a) => [a.id, allianceLabel(a.tag, a.name)] as const), ...own]);
}

/** The pulse and the standings, once there is a reading: until the End under their own titles, after it under
 * one "During the event" title. `LivePlaces` puts them above the ledger or below it. The pulse's Details table
 * follows the `chart-details` flag (D91). */
export async function LiveSections({
  progress,
  eventId,
  rows,
  tags,
  endAt,
  clock,
  copy,
  locale,
  drill,
}: {
  progress: Progress;
  eventId: number;
  rows: ComparisonRow[];
  /** The event's alliances by id, those with no row too. */
  tags: ReadonlyMap<number, string>;
  /** The End's time, once it ran. */
  endAt: Date | null;
  clock: Clock;
  copy: Dictionary;
  locale: string;
  /** The page's address and the interval its query splits. */
  drill: PulseDrill;
}) {
  if (progress.readings === 0) return null;
  const details = await isOn("chart-details");
  return (
    <div id={LIVE_DURING_ID} className={`mt-6 scroll-mt-20 ${progress.ended ? "" : "mb-6"}`}>
      {progress.ended ? (
        <>
          <h2 className="mb-3 font-subhead text-display-md leading-tight">
            {copy.ledger.liveDuring}
          </h2>
          <CoverageNote coverage={progress.coverage} tags={tags} copy={copy} />
        </>
      ) : (
        <SoFarAll progress={progress} tags={tags} clock={clock} copy={copy} />
      )}
      <Pulse
        {...{ progress, details, clock, copy, locale, drill }}
        labels={await labelsOf(eventId, rows, progress)}
      />
      <Standings
        progress={progress}
        eventId={eventId}
        rows={rows}
        endAt={endAt}
        clock={clock}
        copy={copy}
      />
    </div>
  );
}
