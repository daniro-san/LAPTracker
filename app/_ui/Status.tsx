// The status strip, freshness marks and the legend (DESIGN.md `status-strip`, `legend`). Every state has
// a symbol, a colour and a word: colour is never the only cue. Run errors and quota live on /admin.
import type { ReactNode } from "react";

import { Chip, type ChipTone } from "@/lib/brand/components/Chip";
import {
  DroppedStitch,
  Hourglass,
  HourglassOutline,
  StitchedCheck,
} from "@/lib/brand/components/StatusIcons";
import { runAbandoned } from "@/lib/compute";
import { type Dictionary } from "@/lib/copy";
import { fill } from "@/lib/words";

import { MEMBER_MARK, type Clock } from "./format";

export interface PhaseStatus {
  phase: "before" | "after";
  status: "running" | "complete" | "partial" | "failed";
  startedAt: Date;
  finishedAt: Date | null;
}

// The time chip stays ink in every finished state (07c B1: a red chip read as "do not trust this time");
// what went wrong is the separate seal count of stale rows beside it.
const CHIP: Record<PhaseStatus["status"], { icon: ReactNode; tone: ChipTone }> = {
  complete: { icon: <StitchedCheck />, tone: "ink" },
  running: { icon: <Hourglass />, tone: "plum" },
  partial: { icon: <DroppedStitch />, tone: "ink" },
  failed: { icon: "✗", tone: "ink" },
} as const;

const finishedAt = (p: PhaseStatus) => p.finishedAt ?? p.startedAt;

/** A run left `running` past RUN_STALE_AFTER_MS was killed: it reads as failed at its start, never as
 * "Updating now" for good (the rule /admin's "Running now" and the upstream banner use). */
const settled = (p: PhaseStatus, now: Date): PhaseStatus =>
  runAbandoned(p, now) ? { ...p, status: "failed", finishedAt: p.startedAt } : p;

/** "Last updated at …" (a partial run shows its icon and the stale count beside it), "Last update
 * failed at …", "Updating now"; nothing yet: "Not updated yet" (owner, 2026-11-05). */
function LastChip({
  phases,
  clock,
  copy,
}: {
  phases: PhaseStatus[];
  clock: Clock;
  copy: Dictionary;
}) {
  const running = phases.find((p) => p.status === "running");
  if (running) {
    return (
      <Chip tone={CHIP.running.tone} icon={CHIP.running.icon}>
        {copy.status.running}
      </Chip>
    );
  }
  const last = phases
    .filter((p) => p.status !== "running")
    .sort((a, b) => finishedAt(b).getTime() - finishedAt(a).getTime())[0];
  if (!last) {
    return (
      <Chip tone="muted" icon={<HourglassOutline />}>
        {copy.status.none}
      </Chip>
    );
  }
  return (
    <Chip tone={CHIP[last.status].tone} icon={CHIP[last.status].icon}>
      {fill(last.status === "failed" ? copy.status.lastFailed : copy.status.lastUpdated, {
        time: clock.at(finishedAt(last)),
      })}
    </Chip>
  );
}

/** "Next update at …": the next snapshot, of this event or of the schedule (app/_ui/event-rows.ts).
 * It sits under the ledger, where "when does this change" is asked. A manual round (D28) is never run
 * by the tick, so it says "Run by hand by the admin" instead of a time. */
export function NextUpdate({
  at,
  manual = false,
  clock,
  copy,
}: {
  at: Date | null;
  manual?: boolean;
  clock: Clock;
  copy: Dictionary;
}) {
  if (!manual && !at) return null;
  return (
    <p className="mt-4">
      <Chip tone="muted" icon={<HourglassOutline />}>
        {manual ? copy.status.byHand : fill(copy.status.next, { time: clock.at(at as Date) })}
      </Chip>
    </p>
  );
}

/** The last update's chip with the seal counts of stale and failed rows beside it, on one line while
 * they fit; each count only when non-zero, never the time's tone. While the event runs (`live`) there is
 * no chip: the live strip and the capture window say what is current (UX review S1). */
export function StatusChips({
  phases,
  stale,
  failed,
  live = false,
  now,
  clock,
  copy,
}: {
  phases: PhaseStatus[];
  stale: number;
  failed: number;
  live?: boolean;
  /** The page's time: a run still running past RUN_STALE_AFTER_MS reads as failed. */
  now: Date;
  clock: Clock;
  copy: Dictionary;
}) {
  const counts = [
    [stale, "○", copy.status.stale],
    [failed, "✗", copy.status.failedRows],
  ] as const;
  if (live && stale === 0 && failed === 0) return null;
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1" aria-label={copy.status.label}>
      {!live && (
        <li className="min-w-0 flex-[1_1_12rem]">
          <LastChip phases={phases.map((p) => settled(p, now))} clock={clock} copy={copy} />
        </li>
      )}
      {counts.map(
        ([n, symbol, text]) =>
          n > 0 && (
            <li key={symbol} className="shrink-0 text-body-sm">
              <span className="whitespace-nowrap font-medium text-seal">
                <span aria-hidden="true">{symbol} </span>
                {fill(text, { n })}
              </span>
            </li>
          ),
      )}
    </ul>
  );
}

/** One phase's side of the window: its time, its state's word while it has none, or `—` before it ran. */
function sideValue(
  p: PhaseStatus | undefined,
  withDay: boolean,
  last: boolean,
  clock: Clock,
  copy: Dictionary,
) {
  if (!p) return "—";
  if (p.status === "running") return copy.status.running;
  if (p.status === "failed") return copy.status.failed;
  const d = finishedAt(p);
  if (last) return withDay ? clock.at(d) : clock.time(d);
  return withDay ? `${clock.day(d)}, ${clock.hhmm(d)}` : clock.hhmm(d);
}

const hasTime = (p: PhaseStatus | undefined): p is PhaseStatus =>
  p !== undefined && (p.status === "complete" || p.status === "partial");

/** The capture window (issue 180): `START 10:00 → END 13:01 server time` (the Before's time, then the After's), so a reader sees what span a
 * change covers without opening Details. The day shows when the two times fall on different days; the
 * clock's word follows the last time shown. One window per call: a page with several repeats it. */
export function CaptureWindow({
  endDue,
  now,
  clock,
  copy,
  ...phases
}: {
  before: PhaseStatus | undefined;
  after: PhaseStatus | undefined;
  /** While the event runs: when the End is due, shown as `END after 16:31` instead of `END —`. */
  endDue?: Date | null;
  /** The page's time: a run still running past RUN_STALE_AFTER_MS reads as failed. */
  now: Date;
  clock: Clock;
  copy: Dictionary;
}) {
  const [before, after] = [phases.before, phases.after].map((p) => p && settled(p, now));
  const withDay =
    hasTime(before) &&
    hasTime(after) &&
    clock.day(finishedAt(before)) !== clock.day(finishedAt(after));
  const sides = [
    [copy.status.start, before, !hasTime(after)],
    [copy.status.end, after, true],
  ] as const;
  return (
    <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-body-sm tabular-nums">
      {sides.map(([label, p, last], i) => (
        <span key={label} className="inline-flex items-baseline gap-x-2 whitespace-nowrap">
          {i > 0 && " "}
          {i > 0 && <span aria-hidden="true">→</span>}
          <span className="text-label font-semibold uppercase tracking-[0.04em] text-ink/70">
            {label}
          </span>{" "}
          {!p && last && endDue
            ? fill(copy.status.endAfter, { time: clock.time(endDue) })
            : sideValue(p, withDay, last, clock, copy)}
        </span>
      ))}
    </p>
  );
}

export interface FreshState {
  isFresh: boolean;
  updatedAt: Date | null;
  failed: boolean;
}

type FreshWord = keyof Dictionary["fresh"];

const wordOf = (s: FreshState | null): FreshWord =>
  !s ? "missing" : s.failed ? "failed" : s.isFresh ? "fresh" : "stale";

/** The row's worst state over the snapshot sides present; "fresh" when nothing is wrong. */
export function worstOf(before: FreshState | null, after: FreshState | null): FreshWord {
  const words = [before, after].filter((s) => s !== null).map(wordOf);
  return (["failed", "stale"] as const).find((w) => words.includes(w)) ?? "fresh";
}

const MARK: Record<FreshWord, { symbol: string; tone: string }> = {
  fresh: { symbol: "●", tone: "text-ink" },
  stale: { symbol: "○", tone: "text-seal" },
  failed: { symbol: "✗", tone: "text-seal" },
  missing: { symbol: "–", tone: "text-ink/70" },
};

function Mark({ word, copy }: { word: FreshWord; copy: Dictionary }) {
  return (
    <span className={`whitespace-nowrap font-medium ${MARK[word].tone}`}>
      <span aria-hidden="true">{MARK[word].symbol} </span>
      {copy.fresh[word]}
    </span>
  );
}

/** The row's mark, only when something is wrong (07c S2: "Fresh" on history meant nothing). */
export function FreshDots({
  before,
  after,
  copy,
}: {
  before: FreshState | null;
  after: FreshState | null;
  copy: Dictionary;
}) {
  const worst = worstOf(before, after);
  return worst === "fresh" ? null : <Mark word={worst} copy={copy} />;
}

/** One snapshot side as a column head: its time (`10:00`), with the mark only when it is not fresh. */
export function SideHead({
  s,
  clock,
  copy,
}: {
  s: FreshState | null;
  clock: Clock;
  copy: Dictionary;
}) {
  const word = wordOf(s);
  return (
    <span className="whitespace-nowrap">
      {word !== "fresh" && (
        <span className={MARK[word].tone}>
          <span aria-hidden="true">{MARK[word].symbol} </span>
          <span className="sr-only">{copy.fresh[word]} </span>
        </span>
      )}
      {s?.updatedAt ? clock.hhmm(s.updatedAt) : null}
    </span>
  );
}

/** The one legend (DESIGN.md "One legend, once"), under the page title. `memberMark`: the page shows a `*`
 * on some change, so its item is listed; otherwise the legend does not grow for nothing. `split`: some `*`
 * opens its split when tapped (D69 amendment, 2026-11-21), and the item says so. */
export function Legend({
  memberMark = false,
  split = false,
  inMargin = false,
  copy,
}: {
  memberMark?: boolean;
  split?: boolean;
  /** In a spread's margin note (issue 905): from 1024 the note's ruled head replaces the legend's own rules. */
  inMargin?: boolean;
  copy: Dictionary;
}) {
  const l = copy.legend;
  const items: [ReactNode, string, string][] = [
    ["▲", l.up, "text-yarn"],
    ["▼", l.down, "text-seal"],
    ["=", l.same, "text-ink/70"],
    ["#", l.rank, "text-ink"],
    ["○", l.stale, "text-seal"],
    ["≈", l.rounded, "text-ink"],
    ...(memberMark
      ? [[MEMBER_MARK, split ? l.membersTap : l.members, "text-ink"] as [ReactNode, string, string]]
      : []),
  ];
  return (
    <ul
      aria-label={l.label}
      className={`my-3 flex flex-wrap gap-x-4 gap-y-1 border-y border-rule py-2 text-xs text-ink/70 ${inMargin ? "lg:my-0 lg:border-y-0" : ""}`}
    >
      {items.map(([symbol, word, tone], i) => (
        <li key={i} className="inline-flex items-center gap-1">
          <span aria-hidden="true" className={`font-semibold ${tone}`}>
            {symbol}
          </span>
          {word}
        </li>
      ))}
    </ul>
  );
}
