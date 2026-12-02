// "Through the event" on the player page: the player's might and kills at one event's Start, at each 15-minute
// reading of their alliance (D69) and at its End, each with its change since the reading before, so an officer
// can see when a figure moved. Readings that changed nothing, and readings not taken, fold into one line each
// run. A might drop beside a kills rise is shown as its two numbers, never named (D75). The newest sampled
// event by default; a plain GET picker (works without JavaScript, the URL holds the event) for the older ones.
// One list at every width: time, Might, Kills side by side from 360 px.
import type { ReactNode } from "react";

import { buttonClass } from "@/lib/brand/components/Button";
import type { Dictionary } from "@/lib/copy";
import type { ThroughLine, ThroughReading } from "@/lib/queries";
import { trackerTimes } from "@/lib/tracker-time";
import { fill } from "@/lib/words";

import { Announce } from "./Announce";
import { compact, signOf, type Clock } from "./format";
import { QueryForm, SubmitDot } from "./InPlace";
import { Delta, Num } from "./Num";
import { LABEL } from "./StatTable";
import { FreshDots } from "./Status";
import { WindowsNote } from "./WindowsNote";

const MUTED = "text-ink/70";
const ROW = "grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)] items-baseline gap-x-3 py-2";

export interface ThroughEventOption {
  id: number;
  label: string;
}

/** D173's words beside a kills gain: the time it starts at when that is an earlier reading than the might
 * change's, and "changed alliance". */
function killsNote(r: ThroughReading, clock: Clock, copy: Dictionary) {
  if (r.dKills === null) return undefined;
  const words = [
    r.killsSince && fill(copy.history.throughKillsSince, { time: clock.hhmm(r.killsSince) }),
    r.switched && copy.ledger.killsSwitched,
  ].filter(Boolean);
  return words.length > 0 ? words.join(" · ") : undefined;
}

function ReadingLine({ r, clock, copy }: { r: ThroughReading; clock: Clock; copy: Dictionary }) {
  const kind =
    r.kind === "before" ? copy.status.start : r.kind === "after" ? copy.status.end : null;
  const fell = (r.dMight ?? 0) < 0;
  // A stale reading's figures are the game's older data: dimmed, beside the Stale mark.
  const stale = r.read && !r.isFresh;
  const cell = (n: number | null, d: number | null, note?: string) => (
    <span className="min-w-0 text-right tabular-nums">
      <span className={`block font-medium ${stale ? MUTED : ""}`}>
        <Num n={n} />
      </span>
      {r.kind !== "before" && (
        <span className="block text-sm">
          <Delta delta={d} base={null} note={note} />
        </span>
      )}
    </span>
  );
  return (
    <li className={`${ROW} ${fell ? "bg-yarn/5" : ""} px-3`}>
      <span className="text-sm tabular-nums">
        <span className="block font-medium">
          {trackerTimes(r.tracker, clock) ?? clock.hhmm(r.at)}
        </span>
        {kind && (
          <span className={`block text-xs ${MUTED}`}>
            {r.tracker ? copy.history.throughEndTracker : kind}
          </span>
        )}
        {stale && (
          <span className="block text-xs">
            <FreshDots
              before={{ isFresh: false, failed: false, updatedAt: null }}
              after={null}
              copy={copy}
            />
          </span>
        )}
      </span>
      {r.read ? (
        <>
          {cell(r.might, r.dMight)}
          {cell(r.kills, r.dKills, killsNote(r, clock, copy))}
        </>
      ) : (
        <span className={`col-span-2 text-sm ${MUTED}`}>{copy.history.throughMissing}</span>
      )}
    </li>
  );
}

function FoldLine({
  line,
  clock,
  copy,
}: {
  line: Extract<ThroughLine, { kind: "still" | "missing" }>;
  clock: Clock;
  copy: Dictionary;
}) {
  const span =
    line.n > 1 ? `${clock.hhmm(line.from)}–${clock.hhmm(line.to)}` : clock.hhmm(line.from);
  const word = line.kind === "still" ? copy.history.throughStill : copy.history.throughMissing;
  return (
    <li className={`px-3 py-2 text-sm tabular-nums ${MUTED}`}>
      {span} · {word}
    </li>
  );
}

/** A plain GET form: works without JavaScript, and the URL names the event. */
function EventPicker({
  uid,
  options,
  selected,
  keep,
  copy,
}: {
  uid: number;
  options: ThroughEventOption[];
  selected: number;
  keep: Record<string, string>;
  copy: Dictionary;
}) {
  const h = copy.history;
  return (
    <QueryForm
      action={`/players/${uid}#through`}
      values={{ through: String(selected) }}
      className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:max-w-md"
    >
      {Object.entries(keep).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className="min-w-0">
        <span className={`${LABEL} block`}>{h.throughPick}</span>
        <select
          name="through"
          defaultValue={String(selected)}
          className="drawn-field min-h-11 w-full min-w-0 pl-3 pr-8 text-base"
        >
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={buttonClass("primary")}>
        {h.throughShow}
        <SubmitDot />
      </button>
    </QueryForm>
  );
}

/** `+38.8K`, `−5.2M`: a change in compact numbers with its sign. */
const signed = (n: number, locale: string) => `${signOf(n)}${compact(n, locale)}`;

/** The reading with the biggest kills rise and both its changes; null when kills never rose. */
function biggestKills(lines: ThroughLine[]) {
  let best: { dKills: number; dMight: number; since: Date; at: Date } | null = null;
  for (const l of lines) {
    if (l.kind !== "reading") continue;
    const { dKills, dMight, since, at, killsSince } = l.reading;
    // A D173 gain from an earlier reading than the might change's is over another span.
    if (dKills === null || dKills <= 0 || dMight === null || !since || killsSince) continue;
    if (!best || dKills > best.dKills) best = { dKills, dMight, since, at };
  }
  return best;
}

/** The reading with the biggest kills rise, as one line, or nothing. */
function Biggest({
  lines,
  clock,
  locale,
  copy,
}: {
  lines: ThroughLine[];
  clock: Clock;
  locale: string;
  copy: Dictionary;
}) {
  const biggest = biggestKills(lines);
  if (!biggest) return null;
  return (
    <p className="mb-2 text-sm">
      {fill(copy.history.throughBiggest, {
        kills: signed(biggest.dKills, locale),
        might: signed(biggest.dMight, locale),
        from: clock.hhmm(biggest.since),
        to: clock.hhmm(biggest.at),
      })}
    </p>
  );
}

export function PlayerThroughEvent({
  uid,
  options,
  selected,
  lines,
  windows,
  keep,
  live,
  clock,
  locale,
  copy,
}: {
  uid: number;
  /** The sampled events the player was read in, newest first. */
  options: ThroughEventOption[];
  selected: number;
  lines: ThroughLine[];
  /** Over the list while the event has no End: "So far" and the page's refresh. */
  live: ReactNode;
  /** How many of the event's windows the lines cover (D160). */
  windows: number;
  /** The page's other query values, kept when another event is picked. */
  keep: Record<string, string>;
  clock: Clock;
  locale: string;
  copy: Dictionary;
}) {
  const h = copy.history;
  const shown = options.find((o) => o.id === selected)?.label ?? "";
  return (
    <section id="through" className="mt-8 scroll-mt-header">
      <h2 className="mb-1 font-subhead text-display-md">{h.throughTitle}</h2>
      <p className={`mb-3 text-body-sm ${MUTED}`}>{h.throughLead}</p>
      {options.length > 1 && (
        <EventPicker uid={uid} options={options} selected={selected} keep={keep} copy={copy} />
      )}
      {/* The picker can already hold another choice. */}
      <p className="mb-2 font-medium">{shown}</p>
      <Announce of={String(selected)} text={shown} />
      {live}
      <Biggest {...{ lines, clock, locale, copy }} />
      <div className="drawn-card sm:max-w-xl">
        <div className={`${ROW} border-b border-rule px-3 ${LABEL}`}>
          {/* "Time (ST)" on the server's clock, short enough not to wrap at 360 px. */}
          <span>{clock.zone === copy.ledger.yourTime ? clock.zone : h.throughTime}</span>
          <span className="text-right">{copy.ledger.might}</span>
          <span className="text-right">{copy.ledger.kills}</span>
        </div>
        <ul className="divide-y divide-rule">
          {lines.map((line) =>
            line.kind === "reading" ? (
              <ReadingLine
                key={`${line.reading.kind}|${line.reading.at.getTime()}`}
                r={line.reading}
                clock={clock}
                copy={copy}
              />
            ) : (
              <FoldLine
                key={`${line.kind}|${line.from.getTime()}`}
                line={line}
                clock={clock}
                copy={copy}
              />
            ),
          )}
        </ul>
      </div>
      {windows <= 1 && <p className={`mt-2 text-sm ${MUTED}`}>{h.throughNote}</p>}
      <WindowsNote several={windows > 1} copy={copy} className="mt-1" />
      {lines.some((l) => l.kind === "reading" && l.reading.read && !l.reading.isFresh) && (
        <p className={`mt-1 text-sm ${MUTED}`}>{h.throughStale}</p>
      )}
    </section>
  );
}
