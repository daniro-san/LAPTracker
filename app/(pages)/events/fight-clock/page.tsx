// `/events/fight-clock`: the server fight clock (issue 284, D86; redesigned in issue 903). One row per
// scheduled public event, newest first: a sentence naming its busiest 30 minutes, then its 15-minute slots on
// the server clock, so noon is noon in every row, each column drawn against the event's own busiest slot,
// whose kills sit at the top line. An event with no readings (every event before the first sampled one) is
// a disabled row with the reason in words: it appears in the sampled views as soon as it has samples, with
// no further change. A tap on a column picks it in the readout under the strips (D158 rule 7 (a)); the link
// under a strip opens that slot's detail under it, the strip kept (`?event=<id>&at=<minute>`): its kills,
// its biggest alliance and every alliance's bar, each linking to that alliance's members by kills.
import type { Metadata } from "next";
import Link from "next/link";

import { Readout, ReadoutLink } from "@/app/_ui/charts/Readout";
import { CoverageNote } from "@/app/_ui/CoverageNote";
import { loadFightClock, loadLive, type Live } from "@/app/_ui/event-page";
import { eventLabel, eventTitle, EventLabel } from "@/app/_ui/EventLabel";
import { allianceLabel, type Clock } from "@/app/_ui/format";
import { KeepPlace } from "@/app/_ui/KeepPlace";
import { LivePage } from "@/app/_ui/LivePage";
import { LIVE_DURING_ID } from "@/app/_ui/LiveProgress";
import { PulseLegend } from "@/app/_ui/LivePulse";
import { requestClock, requestCopy, requestLocale } from "@/app/_ui/locale";
import { drillHref } from "@/app/_ui/member-views";
import { MissingWindows } from "@/app/_ui/MissingWindows";
import { pageMain } from "@/app/_ui/page-frame";
import { sharedEventAllianceLabels, sharedEvents } from "@/app/_ui/public-reads";
import { PulseSplit } from "@/app/_ui/PulseSplit";
import {
  clockHeadline,
  FIGHT_CLOCK_PATH,
  noTotalText,
  peakKills,
  PulseDetails,
  PulseStrip,
  stripsReadout,
  stripWords,
  type Column,
} from "@/app/_ui/PulseStrip";
import { SiteFooter } from "@/app/_ui/SiteFooter";
import { SiteHeader } from "@/app/_ui/SiteHeader";
import { SoFarAll } from "@/app/_ui/SoFar";
import { LABEL } from "@/app/_ui/StatTable";
import { WindowsNote } from "@/app/_ui/WindowsNote";
import { type Dictionary } from "@/lib/copy";
import { getEnv } from "@/lib/env";
import { clockColumns, type ClockSlot, type OffReason } from "@/lib/fight-clock";
import { isOn } from "@/lib/flags";
import { homeEvent, isDone, type FightClockEvent } from "@/lib/queries";
import { fill } from "@/lib/words";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await requestCopy();
  return { title: `${copy.ledger.fightClock} · ${copy.site.name}` };
}

function offText(off: OffReason, min: number, clock: Clock, copy: Dictionary): string {
  const l = copy.ledger;
  switch (off.kind) {
    case "since":
      return fill(l.fightClockOffSince, { min, date: clock.day(off.at) });
    case "next":
      return fill(l.fightClockOffNext, { min });
    case "missed":
      return fill(l.fightClockOffMissed, { min });
    case "waiting":
      return fill(l.fightClockOffWaiting, { min });
  }
}

function Heading({
  event,
  clock,
  copy,
}: {
  event: FightClockEvent;
  clock: Clock;
  copy: Dictionary;
}) {
  const title = eventTitle(event);
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <span className="font-medium">
        <EventLabel event={event} clock={clock} copy={copy} />
      </span>
      {title && <span className="text-body-sm text-ink/70">{clock.weekday(event.eventAtUtc)}</span>}
    </span>
  );
}

interface View {
  everyMin: number;
  /** The `chart-details` flag (D91): off, no figures table under a row. */
  details: boolean;
  clock: Clock;
  copy: Dictionary;
  locale: string;
  /** The slot the address opens, with the alliances' names; null for none. */
  split: Split | null;
  /** By event with no End: its progress and its alliances' tags (issue 931). */
  live: LiveEvents;
  /** By event whose kills lack an alliance: its alliances' tags. */
  tags: Map<number, Map<number, string>>;
}

type LiveEvents = Map<number, Live & { tags: Map<number, string> }>;

async function tagsOf(eventId: number) {
  const labels = await sharedEventAllianceLabels(eventId);
  return new Map(labels.map((a) => [a.id, a.tag ?? String(a.id)]));
}

/** The tags of each event whose kills lack an alliance, for its warning; other events read nothing. */
async function tagsOfMissing(events: readonly FightClockEvent[]) {
  const lacking = events.filter((e) => e.pulse.coverage?.missing.length);
  return new Map(await Promise.all(lacking.map(async (e) => [e.id, await tagsOf(e.id)] as const)));
}

/** The sampled events with no End, read first: a reading stored before the clock's own read then shows as
 * new on the page's next poll. */
async function liveEvents(): Promise<LiveEvents> {
  const open = (await sharedEvents()).filter((e) => e.sampled && !e.manual && !isDone(e));
  const read = await Promise.all(
    open.map(async ({ id }) => {
      const live = await loadLive(id);
      if (!live) return [];
      return [[id, { ...live, tags: await tagsOf(id) }] as const];
    }),
  );
  return new Map(read.flat());
}

interface Split {
  event: number;
  slot: ClockSlot;
  labels: Map<number, string>;
}

const rowId = (id: number) => `clock-${id}`;
/** A column's slot on the grid, "12:00–12:15": the strips' and the readout's name for it. */
const spanOf = (at: Date, v: View) =>
  `${v.clock.hhmm(at)}–${v.clock.hhmm(new Date(at.getTime() + v.everyMin * 60_000))}`;

/** The slot `?event=&at=` names, when that event has it and it moved. */
function splitOf(events: FightClockEvent[], event: unknown, at: unknown) {
  if (typeof event !== "string" || typeof at !== "string" || !/^\d{1,9}$/.test(event)) return null;
  const e = events.find((x) => x.id === Number(event));
  const slot = e?.pulse.clock?.slots.find((s) => String(s.minute) === at);
  return e && slot?.state === "moved" ? { event: e.id, slot } : null;
}

/** A slot's detail under its strip (D158 rule 7 (a)): a 44 px Close step, then its kills by alliance, each
 * alliance linking to its members sorted by kills on the event's alliance page. */
function SlotDetail({ event, split, v }: { event: FightClockEvent; split: Split; v: View }) {
  // The detail names the two updates it compares: the first slot's starts at the off-grid Start.
  const times = { from: v.clock.hhmm(split.slot.read.from), to: v.clock.hhmm(split.slot.read.to) };
  return (
    <div className="mt-2 border-t border-rule px-1">
      <Link
        href={`${FIGHT_CLOCK_PATH}#${rowId(event.id)}`}
        scroll={false}
        prefetch={false}
        className="tint-button inline-flex min-h-11 items-center px-1 text-body-sm font-semibold"
      >
        <span aria-hidden="true">×&nbsp;</span>
        {v.copy.ledger.splitClose}
      </Link>
      <PulseSplit
        parts={split.slot.parts}
        kills={split.slot.kills ?? 0}
        read={event.pulse.allianceIds}
        noTotal={event.pulse.noTotal}
        several={event.pulse.several}
        times={times}
        labels={split.labels}
        copy={v.copy}
        locale={v.locale}
        href={(unionId) =>
          drillHref(`/events/${event.id}/alliances/${unionId}`, { sort: "killsDelta" })
        }
      />
    </div>
  );
}

/** Under a strip: the chosen column's link to its slot's detail, where the slot moved and is not open. */
function SlotLinks({ event, columns, v }: { event: FightClockEvent; columns: Column[]; v: View }) {
  const open = v.split?.event === event.id ? v.split.slot.minute : null;
  const slots = new Map((event.pulse.clock?.slots ?? []).map((s) => [s.minute, s]));
  const links = columns.flatMap((c, at) => {
    const s = slots.get(c.minute);
    return s?.state === "moved" && s.minute !== open
      ? [
          {
            at,
            href: `${FIGHT_CLOCK_PATH}?event=${event.id}&at=${c.minute}#${rowId(event.id)}`,
            label: fill(v.copy.ledger.splitLink, { span: spanOf(s.at, v) }),
            count: s.alliances,
          },
        ]
      : [];
  });
  return (
    <div className="px-1">
      <ReadoutLink links={links} surface="fight_clock" kind="alliances" />
    </div>
  );
}

/** An event with no readings: muted, not a link, the reason in one line. */
function OffRow({ event, v }: { event: FightClockEvent; v: View }) {
  return (
    <li className="rounded-sm border border-dashed border-rule px-3 py-2 text-ink/70">
      <Heading event={event} clock={v.clock} copy={v.copy} />
      <p className="text-body-sm">
        {event.off ? offText(event.off, v.everyMin, v.clock, v.copy) : null}
      </p>
    </li>
  );
}

/** Under an event's heading: "So far" and its refresh while it runs, else which alliances its figures cover. */
function RowStatus({ event, v }: { event: FightClockEvent; v: View }) {
  const { clock, copy } = v;
  const live = v.live.get(event.id);
  return (
    <>
      {live?.soFar ? (
        <SoFarAll progress={live.progress} tags={live.tags} clock={clock} copy={copy} />
      ) : (
        <CoverageNote
          coverage={event.pulse.coverage}
          tags={v.tags.get(event.id) ?? new Map<number, string>()}
          copy={copy}
        />
      )}
      {live && (
        <LivePage
          eventId={event.id}
          progress={live.progress}
          // The event list, which `liveEvents` read without an End, and the clock's own read.
          ends={[false, isDone(event)]}
        />
      )}
    </>
  );
}

/** A sampled event: the heading links to its "During the event" section; under it the headline, the strip
 * drawn against its own busiest slot, the open slot's detail, and the figures under Details while the
 * `chart-details` flag is on. */
function SampledRow({ event, columns, v }: { event: FightClockEvent; columns: Column[]; v: View }) {
  const { everyMin, details, clock, copy, locale } = v;
  const own = event.pulse.clock;
  if (!own) return null;
  const label = eventLabel(event, clock, copy);
  const noTotal = noTotalText(event.pulse.noTotal, copy);
  // Its own busiest slot is the top line: its kills are written there and draw full height.
  const peak = peakKills([own]);
  return (
    <li id={rowId(event.id)} className="scroll-mt-header border-b border-rule pb-1">
      <Link
        href={`/events/${event.id}#${LIVE_DURING_ID}`}
        className="tint-button block min-h-11 px-1 py-1"
      >
        <Heading event={event} clock={clock} copy={copy} />
        <span className="block text-body-sm text-ink/70">{copy.ledger.liveDuring} ›</span>
      </Link>
      <RowStatus event={event} v={v} />
      {(own.slots.length > 0 || !noTotal) && (
        <p className="mb-2 px-1 font-medium tabular-nums">
          {clockHeadline(own, everyMin, clock, copy, locale)}
        </p>
      )}
      <WindowsNote several={event.pulse.several} copy={copy} className="mb-2 px-1" />
      {noTotal && <p className="mb-2 px-1 text-body-sm text-ink/70">{noTotal}</p>}
      {own.slots.length > 0 ? (
        <>
          {/* Outside the link: a tap on a column picks it in the readout under the strips (D158 rule 7 (a)). */}
          <PulseStrip
            columns={columns}
            clock={own}
            peak={peak}
            everyMin={everyMin}
            zone={clock}
            words={stripWords(copy)}
            locale={locale}
          />
          <SlotLinks event={event} columns={columns} v={v} />
          {v.split?.event === event.id && <SlotDetail event={event} split={v.split} v={v} />}
        </>
      ) : (
        !noTotal && <p className="px-1 text-body-sm text-ink/70">{copy.ledger.liveNoReading}</p>
      )}
      {details && own.slots.length > 0 && (
        <PulseDetails
          columns={own.slots}
          events={[{ key: String(event.id), label, clock: own }]}
          clock={clock}
          everyMin={everyMin}
          copy={copy}
          locale={locale}
          lead={label}
        />
      )}
    </li>
  );
}

/** Every event's strip, with one readout for all of them at the chosen slot, kept in view (D158 rule 7 (a)).
 * It starts on the open slot, else on the first event's busiest. */
function Strips(props: { events: FightClockEvent[]; columns: Column[]; v: View }) {
  const { events, columns, v } = props;
  const list = (
    <ul className="grid gap-3">
      {events.map((e) =>
        e.pulse.clock ? (
          <SampledRow key={e.id} event={e} columns={columns} v={v} />
        ) : (
          <OffRow key={e.id} event={e} v={v} />
        ),
      )}
    </ul>
  );
  const sampled = events.flatMap((e) =>
    e.pulse.clock && e.pulse.clock.slots.length > 0
      ? [{ short: eventLabel(e, v.clock, v.copy), clock: e.pulse.clock }]
      : [],
  );
  if (sampled.length === 0 || columns.length === 0) return list;
  const l = v.copy.ledger;
  const readout = stripsReadout(columns, sampled, v.everyMin, v.clock, v.copy, v.locale);
  const open = columns.findIndex((c) => c.minute === v.split?.slot.minute);
  return (
    <Readout
      id="clock"
      items={readout.items}
      initial={open >= 0 ? open : readout.initial}
      words={{ earlier: l.readoutEarlier, later: l.readoutLater }}
      sticky
    >
      {list}
    </Readout>
  );
}

export default async function FightClockPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string | string[]; at?: string | string[] }>;
}) {
  const live = await liveEvents();
  const [data, clock, copy, locale, details, query] = await Promise.all([
    loadFightClock(),
    requestClock(),
    requestCopy(),
    requestLocale(),
    isOn("chart-details"),
    searchParams,
  ]);
  const { listed, events, everyMin } = data;
  const l = copy.ledger;
  const clocks = events.flatMap((e) => (e.pulse.clock ? [e.pulse.clock] : []));
  const columns = clockColumns(clocks);
  const picked = splitOf(events, query.event, query.at);
  const split = picked && {
    ...picked,
    // The event's alliances, shown and named as left out, from the shared public cache (D143).
    labels: new Map(
      (await sharedEventAllianceLabels(picked.event)).map((a) => [
        a.id,
        allianceLabel(a.tag, a.name),
      ]),
    ),
  };
  const tags = await tagsOfMissing(events);
  const v: View = { everyMin, details, clock, copy, locale, split, live, tags };
  const sampled = new Set(events.filter((e) => e.pulse.sampled).map((e) => e.id));
  return (
    <>
      <SiteHeader
        events={listed.map((e) => ({ ...e, sampled: sampled.has(e.id) }))}
        currentId={null}
        homeId={homeEvent(listed, new Date(), getEnv().SNAPSHOT_WINDOW_MIN)?.id ?? null}
        section="fightClock"
        clock={clock}
        copy={copy}
      />
      <KeepPlace version={new Date().getTime()} />
      <main id="main" className={pageMain()}>
        <h1 className="mb-1 font-display text-display-lg leading-tight">{l.fightClock}</h1>
        <p className="mb-3 text-body-sm text-ink/70">{fill(l.fightClockLead, { min: everyMin })}</p>
        {clocks.length === 0 ? (
          <p className="mb-3 font-medium">{fill(l.fightClockNone, { min: everyMin })}</p>
        ) : (
          <div className="mb-3 text-body-sm text-ink/70">
            <p className={LABEL}>{clock.zone}</p>
            <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block h-3 w-4 rounded-t-sm bg-plum" />
                {fill(l.fightClockBusiestKey, { span: 2 * everyMin })}
              </span>
            </p>
            <PulseLegend pulse={clocks.flatMap((c) => c.slots)} copy={copy} />
          </div>
        )}
        <MissingWindows events={events} clock={clock} copy={copy} />
        <Strips events={events} columns={columns} v={v} />
      </main>
      <SiteFooter copy={copy} />
    </>
  );
}
