// "Day by day" on the player page (issue 773): each reading of the player (the daily update, an event's
// Start or End) against the one before it, newest first, 14 a page: when and what was read, the alliance,
// Might and Kills with their change, a rename, a move to another alliance, and the days with no reading
// the change spans. A change that would read as the result of an event with several windows is not shown
// when it can count the time between them (`spansWindows`, D160). Built from the same readings as the growth card, so the page has one history. Below
// 640 px each line is a small card, the two figures side by side; from 640 px a compact row under one head
// (issue 906): when and what, then Might and Kills, each with its change beside it.
import { TextLink } from "@/lib/brand/components/TextLink";
import type { Dictionary } from "@/lib/copy";
import type { ProgressStep } from "@/lib/queries";
import { fill } from "@/lib/words";

import { allianceLabel, type Clock } from "./format";
import { Delta, Num } from "./Num";
import { Kind } from "./PlayerProgress";
import { LABEL } from "./StatTable";
import { WindowsNote } from "./WindowsNote";

const MUTED = "text-ink/70";
const PAGE = 14;
/** From 640 px: when and what, Might, Kills; shared by the head and every row so the columns line up. */
const ROW = "sm:grid sm:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))] sm:gap-x-3";

const tagOf = (a: { unionId: number; tag: string | null }) =>
  allianceLabel(a.tag ?? String(a.unionId), null);

/**
 * Whether the step's change would read as the result of an event with several windows (`several`: their ids)
 * while it can count the time between them: it ends at that event's own End, or is a daily update compared
 * with its Start. Another event's line keeps its change. The alliance's member history has the same rule
 * (lib/queries/member-history.ts).
 */
export const spansWindows = (
  { reading, previous }: ProgressStep,
  several: ReadonlySet<number>,
): boolean => {
  const at = (r: ProgressStep["previous"], phase: "before" | "after") =>
    r?.event?.phase === phase && several.has(r.event.id);
  return (
    previous !== null &&
    (at(reading, "after") || (reading.event === null && at(previous, "before")))
  );
};

/** `hidden`: the change is not shown (`spansWindows`); `note`: the windows note says why, under the totals. */
function Line({
  step,
  hidden,
  note,
  clock,
  copy,
}: {
  step: ProgressStep;
  hidden: boolean;
  note: boolean;
  clock: Clock;
  copy: Dictionary;
}) {
  const { reading: r, previous: p } = step;
  const l = copy.ledger;
  const h = copy.history;
  return (
    <li className={`border-b border-rule py-2 last:border-0 sm:items-baseline sm:py-1.5 ${ROW}`}>
      <p className="flex flex-wrap gap-x-2 text-sm">
        <span className="whitespace-nowrap font-medium">
          {clock.day(r.at)}, {clock.hhmm(r.at)}
        </span>
        <span className={`min-w-0 break-words ${MUTED}`}>
          <Kind r={r} clock={clock} copy={copy} /> · {tagOf(r)}
        </span>
      </p>
      <dl className="mt-1 grid max-w-md grid-cols-2 gap-x-3 tabular-nums sm:col-span-2 sm:mt-0 sm:max-w-none">
        {(
          [
            ["power", l.might],
            ["kills", l.kills],
          ] as const
        ).map(([key, label]) => (
          <div
            key={key}
            className="min-w-0 sm:flex sm:flex-wrap sm:items-baseline sm:justify-end sm:gap-x-2"
          >
            <dt className={`${LABEL} sm:sr-only`}>{label}</dt>
            <dd className="font-medium">
              <Num n={r[key]} />
            </dd>
            {p && !hidden && (
              <dd className="text-sm">
                <Delta delta={step[key]} base={p[key]} stack />
              </dd>
            )}
          </div>
        ))}
      </dl>
      <WindowsNote several={note} copy={copy} className="mt-1 sm:col-span-full" />
      {step.movedFrom && (
        <p className="mt-1 text-sm sm:col-span-full">
          {fill(h.moved, { tag: tagOf(r), from: tagOf(step.movedFrom) })}
        </p>
      )}
      {step.renamedFrom && (
        <p className="mt-1 break-words text-sm sm:col-span-full">
          {h.renamed} · <bdi>{fill(l.was, { name: step.renamedFrom })}</bdi>
        </p>
      )}
      {p && step.gap && (
        <p className={`mt-1 text-sm sm:col-span-full ${MUTED}`}>
          {fill(h.gap, { date: clock.day(p.at) })}
        </p>
      )}
      {!p && <p className={`mt-1 text-sm sm:col-span-full ${MUTED}`}>{h.first}</p>}
    </li>
  );
}

const href = (uid: number, before: Date | null) =>
  `/players/${uid}${before ? `?before=${encodeURIComponent(before.toISOString())}` : ""}#days`;

export function PlayerDays({
  uid,
  steps,
  several,
  before,
  clock,
  copy,
}: {
  uid: number;
  /** Newest first (`progressSteps`). */
  steps: ProgressStep[];
  /** The events with several windows. */
  several: ReadonlySet<number>;
  /** The page's cursor: readings older than this; null for the newest page. */
  before: Date | null;
  clock: Clock;
  copy: Dictionary;
}) {
  if (steps.length < 2) return null;
  const h = copy.history;
  const rest = before ? steps.filter((s) => s.reading.at < before) : steps;
  const page = rest.slice(0, PAGE);
  const hidden = page.map((s) => spansWindows(s, several));
  const older = rest.length > PAGE ? (page.at(-1)?.reading.at ?? null) : null;
  return (
    <section id="days" className="mt-8 scroll-mt-header">
      <h2 className="mb-1 font-subhead text-display-md">{h.playerTitle}</h2>
      <p className={`mb-3 text-body-sm ${MUTED}`}>{h.playerLead}</p>
      {page.length === 0 ? (
        <p className={`text-sm ${MUTED}`}>{h.none}</p>
      ) : (
        <div className="drawn-card px-3">
          <div
            aria-hidden="true"
            className={`hidden border-b border-rule pt-2 pb-1 ${ROW} ${LABEL}`}
          >
            <span />
            <span className="text-right">{copy.ledger.might}</span>
            <span className="text-right">{copy.ledger.kills}</span>
          </div>
          <ul>
            {page.map((s, i) => (
              <Line
                key={`${s.reading.at.getTime()}|${s.reading.unionId}`}
                step={s}
                hidden={hidden[i] === true}
                // Once for the lines of one event, which follow each other.
                note={hidden[i] === true && hidden[i - 1] !== true}
                clock={clock}
                copy={copy}
              />
            ))}
          </ul>
        </div>
      )}
      <nav className="mt-2 flex flex-wrap justify-between gap-2">
        {before && (
          <TextLink
            href={href(uid, null)}
            className="inline-flex min-h-11 items-center px-2 text-sm font-medium"
          >
            <span aria-hidden="true">↑&nbsp;</span>
            {h.newest}
          </TextLink>
        )}
        {older && (
          <TextLink
            href={href(uid, older)}
            className="ml-auto inline-flex min-h-11 items-center px-2 text-sm font-medium"
          >
            {h.older}
            <span aria-hidden="true">&nbsp;↓</span>
          </TextLink>
        )}
      </nav>
    </section>
  );
}
