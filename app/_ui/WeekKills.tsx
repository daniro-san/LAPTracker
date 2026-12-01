// "Where the week's kills came from" (issue 919): the newest finished KvK's week in four parts, each with its gain
// and the tracker times of its two readings, then the parts added up only when every one is known. A part with
// no usable reading at an edge says "Not known", never 0. No percent. Numbers through `Num`, so the "Exact
// numbers" switch applies; a player's part also shows their might change (`MightChange`, issue 920).
import type { Dictionary } from "@/lib/copy";
import type { WeekKills, WeekPart } from "@/lib/queries/week-kills";
import { fill } from "@/lib/words";

import { dayDate, hhmmOn, signOf, type Clock } from "./format";
import { MightChange, Num } from "./Num";

function Signed({ n }: { n: number }) {
  return (
    <span className="whitespace-nowrap font-medium">
      {signOf(n)}
      <Num n={Math.abs(n)} />
    </span>
  );
}

function Part({ part, clock, copy }: { part: WeekPart; clock: Clock; copy: Dictionary }) {
  const c = copy.weekKills;
  const at = (ms: number) => hhmmOn(clock, new Date(ms), true);
  const tracker =
    part.fromAt !== null &&
    part.toAt !== null &&
    fill(copy.killsRange.trackerSpan, { from: at(part.fromAt), to: at(part.toAt) });
  return (
    <li className="flex items-start justify-between gap-3 border-t border-rule py-2 first:border-t-0">
      <div className="min-w-0">
        <p className="font-medium">{c[part.part]}</p>
        <p className="text-xs text-ink/70">{c[`${part.part}Span`]}</p>
        {tracker && <p className="text-xs text-ink/70">{tracker}</p>}
      </div>
      <div className="shrink-0 text-right">
        {part.gain === null ? (
          <span className="block max-w-[11rem] text-xs text-ink/70">{c.notKnown}</span>
        ) : (
          <>
            <Signed n={part.gain} />
            <MightChange n={part.might} />
          </>
        )}
      </div>
    </li>
  );
}

export function WeekKillsCard({
  week,
  clock,
  copy,
}: {
  week: WeekKills | undefined;
  clock: Clock;
  copy: Dictionary;
}) {
  // Nothing known in any part: the card would say only "Not known".
  if (!week || week.parts.every((p) => p.gain === null)) return null;
  const c = copy.weekKills;
  const [before, after] = c.total.split("{gain}");
  return (
    <section aria-labelledby="week-kills-h" className="mt-8">
      <h2 id="week-kills-h" className="mb-2 font-subhead text-display-md">
        {c.title}
      </h2>
      <div className="drawn-card px-3 py-3 sm:px-4">
        <p className="text-body-sm text-ink/70">
          {fill(c.lead, { day: clock.day(dayDate(week.day)) })}
        </p>
        <ul className="mt-2">
          {week.parts.map((p) => (
            <Part key={p.part} part={p} clock={clock} copy={copy} />
          ))}
        </ul>
        <p className="mt-2 border-t border-rule pt-2 text-body-sm">
          {week.total === null ? (
            c.noTotal
          ) : (
            <>
              {before}
              <Signed n={week.total} />
              {after}
            </>
          )}
        </p>
      </div>
    </section>
  );
}
