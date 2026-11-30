// "Across events" for a player (plan Phase 5e): one card / row per event, newest first. The row is the
// alliance page's row shape turned on its side (Session 7g): Might, Kills and Level are columns, and each
// line under them has its own head on the left — the time the values are from, the change since the
// before snapshot (`since 10:00`) and the change since the previous event (`since Oct 24`) — so the two
// changes read apart (07c N2). The rank is the player's ledger rank by might inside their alliance,
// moved event over event while they stay in it.
import type { CSSProperties, ReactNode } from "react";

import { TextLink } from "@/lib/brand/components/TextLink";
import { rankDelta } from "@/lib/compute";
import { type Dictionary } from "@/lib/copy";
import type { PlayerEventRow } from "@/lib/queries";
import { isGeneratedName } from "@/lib/schedule";
import { fill } from "@/lib/words";

import { DetailTable, rankCell, type RankPair } from "./DetailLines";
import { EmptyState } from "./EmptyState";
import { unnamedEvent } from "./EventLabel";
import { allianceLabel, changeText, hhmmOn, onTwoDays, type Clock } from "./format";
import { requestCopy } from "./locale";
import { Delta, Num, Rank } from "./Num";
import { LABEL, MoreBar } from "./StatTable";
import { FreshDots, SideHead } from "./Status";
import { WindowsNote } from "./WindowsNote";

const SHOWN = 12;
const MUTED = "text-ink/70";
/** ≥ 640 px: event · line head · Might · Kills · Level · Details, shared by the header and every row. From
 * 768 px a figure column is at least 6.75rem (`--fig-min`), so most changes stay on one line (issue 473). */
const GRID = {
  "--cols": "minmax(0,1.5fr) minmax(0,1fr) repeat(3,minmax(var(--fig-min),1fr)) 6.75rem",
} as CSSProperties;

type Stat = "power" | "kills" | "lv";
const STATS: Stat[] = ["power", "kills", "lv"];
const labelsOf = (copy: Dictionary) => [copy.ledger.might, copy.ledger.kills, copy.ledger.level];
const FROM = { power: "fromPower", kills: "fromKills", lv: "fromLv" } as const;

const baseOf = (value: number | null, delta: number | null) =>
  value !== null && delta !== null ? value - delta : null;

/** `Name: Old → New`, `Alliance: [OLD] → [NEW]`, for what changed since the previous event. */
function changes(r: PlayerEventRow, copy: Dictionary): string | null {
  if (!r.previous) return null;
  const parts: string[] = [];
  if (r.step.changed.name) parts.push(changeText(copy.members.name, r.previous.name, r.name));
  if (r.step.changed.alliance) {
    const tag = (t: string | null) => (t === null ? "?" : `[${t}]`);
    parts.push(changeText(copy.ledger.alliance, tag(r.previous.tag), tag(r.tag)));
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

const freshOf = (r: PlayerEventRow) => ({
  before: r.before && { ...r.before, failed: false },
  after: r.after && { ...r.after, failed: false },
});

/** In-alliance ranks vs the previous event; they move only within one alliance and with fresh data. */
function rankPairs(r: PlayerEventRow, prev: PlayerEventRow | undefined) {
  const canMove = prev !== undefined && prev.unionId === r.unionId && !r.step.changed.alliance;
  const pair = (key: "might" | "kills"): RankPair => ({
    before: prev?.rank[key] ?? null,
    after: r.rank[key],
    move: canMove && r.step.power !== null ? rankDelta(prev.rank[key], r.rank[key]) : null,
  });
  return { might: pair("might"), kills: pair("kills") };
}

/** One line of the row: its head on the left, then a cell per figure, all on one baseline. At ≥ 640 px
 * the head starts each line in column 2, so no line runs on into the Details column. */
function Line({ head, cells }: { head: ReactNode; cells: ReactNode[] }) {
  return (
    <>
      {/* Below 640 px the head shares the card with three figures: it wraps at 7.5rem, so a time with its
          day never squeezes them (issue 473). */}
      <span className={`max-w-[7.5rem] text-xs tabular-nums sm:col-start-2 sm:max-w-none ${MUTED}`}>
        {head}
      </span>
      {cells.map((c, i) => (
        <span key={i} className="text-right tabular-nums">
          {c}
        </span>
      ))}
    </>
  );
}

interface RowProps {
  r: PlayerEventRow;
  prev: PlayerEventRow | undefined;
  clock: Clock;
  showAlliance: boolean;
  /** The link to this event's readings in "Through the event"; null when it has none. */
  throughHref: string | null;
  copy: Dictionary;
}

const SPAN = { 1: "", 2: "sm:row-span-2", 3: "sm:row-span-3" } as const;

/** Rank and date on one baseline; the alliance and what changed under them when they say something. */
function RowLead({
  r,
  clock,
  showAlliance,
  copy,
  rank,
  lines,
}: RowProps & { rank: RankPair; lines: 1 | 2 | 3 }) {
  const note = changes(r, copy);
  // The event by its title (D49), its date under it; by its date while it keeps its generated name.
  const title = isGeneratedName(r.eventName) ? null : r.eventName;
  return (
    <div
      className={`col-span-full mb-1 border-b border-rule pb-2 sm:col-span-1 sm:mb-0 sm:border-0 sm:pb-0 ${SPAN[lines]}`}
    >
      <div className="flex items-baseline gap-3">
        <span className="text-base">
          <Rank n={rank.after} move={rank.move} />
          {/* What the rank is of: the player's place in that alliance's roster (issue 473). */}
          {rank.after !== null && r.tag !== null && (
            <span className={`block whitespace-nowrap text-xs ${MUTED}`}>
              {fill(copy.ledger.rankIn, { tag: r.tag })}
            </span>
          )}
        </span>
        <TextLink
          stretch
          href={`/events/${r.eventId}/alliances/${r.unionId}`}
          className="min-w-0 break-words font-subhead text-display-sm leading-tight"
        >
          {title ?? unnamedEvent(r.eventAtUtc, clock, copy)}
        </TextLink>
      </div>
      {title && <div className={`text-sm ${MUTED}`}>{clock.weekday(r.eventAtUtc)}</div>}
      {(showAlliance || note) && (
        <div className={`mt-0.5 break-words text-sm ${MUTED}`}>
          {showAlliance && allianceLabel(r.tag, r.allianceName)}
          {note && <span className="block text-xs">{note}</span>}
        </div>
      )}
    </div>
  );
}

/** A line of changes: `delta(f)` per figure, the percent relative to `base(f)` (none for Level). The
 * percent stays under the change up to 768 px: the Details column leaves the figures about 73 px at 640. */
function ChangeLine({
  head,
  delta,
  base,
  note = () => undefined,
}: {
  head: string;
  delta: (f: Stat) => number | null;
  base: (f: Stat) => number | null;
  note?: (f: Stat) => string | undefined;
}) {
  return (
    <Line
      head={head}
      cells={STATS.map((f) => (
        <span key={f} className="text-sm">
          <Delta delta={delta(f)} base={f === "lv" ? null : base(f)} note={note(f)} stack="md" />
        </span>
      ))}
    />
  );
}

/** Details: the before → after snapshot values with the in-event change and the in-alliance rank. */
function rowDetail(
  r: PlayerEventRow,
  ranks: ReturnType<typeof rankPairs>,
  clock: Clock,
  copy: Dictionary,
) {
  const fresh = freshOf(r);
  const labels = labelsOf(copy);
  const rankOf = [ranks.might, ranks.kills];
  return (
    <DetailTable
      corner={clock.zone}
      from={<SideHead s={fresh.before} clock={clock} copy={copy} />}
      to={fresh.after && <SideHead s={fresh.after} clock={clock} copy={copy} />}
      rows={STATS.map((f, i) => {
        const rank = rankOf[i];
        return {
          label: labels[i] as string,
          from: <Num n={r.inEvent?.[FROM[f]] ?? null} />,
          to: <Num n={r[f]} />,
          change: <Delta delta={r.inEvent?.[f] ?? null} base={null} />,
          ...(rank && { rank: rankCell(rank) }),
        };
      })}
    />
  );
}

/** The row's two times: its figures' and its Start's. A Start and an End on two days both carry their day,
 * as does a time on another day than the event's (issue 473). */
function timesOf(clock: Clock, eventAt: Date, dataAt: Date | null, beforeAt: Date | null) {
  const split = onTwoDays(clock, beforeAt, dataAt);
  const dataDay = split || onTwoDays(clock, dataAt, eventAt);
  return {
    data: dataAt && (dataDay ? clock.at(dataAt) : clock.time(dataAt)),
    since: beforeAt ? hhmmOn(clock, beforeAt, split) : "",
  };
}

/** The windows note: once the event has the player's End, so a change. */
const noted = (r: PlayerEventRow) => r.several && r.after !== null;

function EventRow(props: RowProps) {
  const { r, prev, clock, throughHref, copy } = props;
  const ranks = rankPairs(r, prev);
  const dataAt = (r.reference === "before" ? r.before : r.after)?.updatedAt ?? null;
  const beforeAt = r.inEvent ? (r.before?.updatedAt ?? null) : null;
  const lines = (1 + (beforeAt ? 1 : 0) + (prev ? 1 : 0)) as 1 | 2 | 3;
  const times = timesOf(clock, r.eventAtUtc, dataAt, beforeAt);
  return (
    <li
      style={GRID}
      className="stat-card relative mb-3 grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 border border-rule p-3 sm:mb-0 sm:grid-cols-[var(--cols)] sm:border-0 sm:border-b sm:py-2"
    >
      <RowLead {...props} rank={ranks.might} lines={lines} />
      {/* Column heads inside the card below 640 px; the table header carries them above. */}
      <span className="sm:hidden" />
      {labelsOf(copy).map((h) => (
        <span key={h} className={`${LABEL} text-right sm:hidden`}>
          {h}
        </span>
      ))}
      <Line
        head={times.data}
        cells={STATS.map((f) => (
          <span key={f} className="text-base font-medium">
            <Num n={r[f]} />
          </span>
        ))}
      />
      {beforeAt && (
        <ChangeLine
          head={fill(copy.ledger.since, { date: times.since })}
          delta={(f) => r.inEvent?.[f] ?? null}
          base={(f) => (f === "kills" && r.inEvent?.gained ? null : (r.inEvent?.[FROM[f]] ?? null))}
          note={(f) =>
            f === "kills" && r.inEvent?.gained?.switched ? copy.ledger.killsSwitched : undefined
          }
        />
      )}
      {prev && (
        <ChangeLine
          head={fill(copy.ledger.since, { date: clock.day(prev.eventAtUtc) })}
          delta={(f) => r.step[f]}
          base={(f) => baseOf(r[f], r.step[f])}
        />
      )}
      <WindowsNote several={noted(r)} copy={copy} className="col-span-full" />
      {throughHref && (
        // Above the card's stretched link, so it takes its own tap.
        <TextLink
          href={throughHref}
          className="relative z-10 col-span-full inline-flex min-h-11 items-center justify-self-start text-sm font-medium"
        >
          {copy.history.throughLink}
          <span aria-hidden="true">&nbsp;›</span>
        </TextLink>
      )}
      <MoreBar
        row={{
          key: String(r.eventId),
          lead: null,
          metrics: [],
          summary: <FreshDots {...freshOf(r)} copy={copy} />,
          detail: rowDetail(r, ranks, clock, copy),
        }}
        copy={copy}
        inline="sm"
      />
    </li>
  );
}

export async function PlayerAcrossEvents({
  rows,
  clock,
  showAlliance,
  throughHref,
}: {
  rows: PlayerEventRow[];
  clock: Clock;
  /** Each event's link to "Through the event", or null. */
  throughHref: (eventId: number) => string | null;
  /** Name the alliance on each row only when the player has been in more than one. */
  showAlliance: boolean;
}) {
  const copy = await requestCopy();
  const l = copy.ledger;
  const newestFirst = rows
    .map((r, i) => (
      <EventRow
        key={r.eventId}
        r={r}
        prev={rows[i - 1]}
        clock={clock}
        showAlliance={showAlliance}
        throughHref={throughHref(r.eventId)}
        copy={copy}
      />
    ))
    .reverse();
  const header = (
    <div
      className={`hidden border-b border-rule px-3 pb-1 sm:grid sm:grid-cols-[var(--cols)] sm:gap-x-3 ${LABEL}`}
      style={GRID}
    >
      <span className="col-span-2">{l.event}</span>
      {labelsOf(copy).map((c) => (
        <span key={c} className="text-right">
          {c}
        </span>
      ))}
    </div>
  );
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-subhead text-display-md">{l.acrossEvents}</h2>
      {rows.length === 0 && <EmptyState>{copy.empty.noEvents}</EmptyState>}
      {rows.length > 0 && header}
      <ul>{newestFirst.slice(0, SHOWN)}</ul>
      {newestFirst.length > SHOWN && (
        <details className="mt-3">
          <summary className="text-button flex min-h-11 items-center font-medium text-plum">
            {fill(l.showAll, { n: newestFirst.length })}
          </summary>
          <ul>{newestFirst.slice(SHOWN)}</ul>
        </details>
      )}
    </section>
  );
}
