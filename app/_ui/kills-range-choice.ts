// Kills by time's picker contents (2026-11-28), built on the server: each reading's label in the page's
// clock, the quick ranges (with a KvK's own one), and the notes for a chosen reading the alliance lacks.
import type { Dictionary } from "@/lib/copy";
import { getEnv } from "@/lib/env";
import { nearestUsable, type RangeRead } from "@/lib/queries";
import { isKvkDay, serverDay } from "@/lib/schedule";
import { fill } from "@/lib/words";

import { hhmmOn, onTwoDays, type Clock } from "./format";
import { sharedEvents } from "./public-reads";
import type { RangeChoice } from "./RangeForm";

type Range = { from: RangeRead; to: RangeRead };

function labeler(reads: readonly RangeRead[], clock: Clock, copy: Dictionary) {
  const withDay = onTwoDays(clock, reads[0]?.at, reads.at(-1)?.at);
  return (r: RangeRead) => {
    const time = hhmmOn(clock, r.at, withDay);
    if (r.kind === "before") return `${copy.status.start} · ${time}`;
    if (r.kind === "after") return `${copy.status.end} · ${time}`;
    return time;
  };
}

/** The lines for a chosen reading `unionId` has no usable row at, each with the nearest reading it has on
 * that side of the range, as a link to the same list. */
export function missingNotes(
  reads: readonly RangeRead[],
  { from, to }: Range,
  href: (from: string, to: string) => string,
  labelOf: (r: RangeRead) => string,
  copy: Dictionary,
): RangeChoice["notes"] {
  const c = copy.killsRange;
  const sides = [
    {
      side: from,
      near: nearestUsable(
        reads.filter((r) => r.at < to.at),
        from,
      ),
    },
    {
      side: to,
      near: nearestUsable(
        reads.filter((r) => r.at > from.at),
        to,
      ),
    },
  ];
  return sides
    .filter((s) => !s.side.usable)
    .map(({ side, near }) => ({
      text: fill(c.missing, { time: labelOf(side) }),
      ...(near && {
        link: {
          href: side === from ? href(near.key, to.key) : href(from.key, near.key),
          label: fill(c.nearest, { time: labelOf(near) }),
        },
      }),
    }));
}

/** A KvK's own time (`event_at`): a scheduled event on a KvK day (`isKvkDay`, #806); null for any other
 * event (an Origin of Chaos, a manual round). */
export async function kvkAt(eventId: number): Promise<Date | null> {
  const e = (await sharedEvents()).find((x) => x.id === eventId);
  return e && !e.manual && isKvkDay(serverDay(e.eventAtUtc, getEnv())) ? e.eventAtUtc : null;
}

/** The quick ranges, each ending at the last reading. On a KvK: from its first sample at or after the KvK's
 * own time (owner, 2026-11-28: leaders fight before it opens, so the Start stays earlier). Then the last
 * hour and two hours (from the latest reading at least that long before the last; left out when that is the
 * first reading or there is none), then the whole event, "Pre-KvK (from Start)" on a KvK. */
function presetsOf(
  reads: readonly RangeRead[],
  kvk: Date | null,
  clock: Clock,
  copy: Dictionary,
): RangeChoice["presets"] {
  const c = copy.killsRange;
  const [first, last] = [reads[0], reads.at(-1)];
  if (!first || !last || first === last) return [];
  const back = (min: number) =>
    [...reads].reverse().find((r) => r.at.getTime() <= last.at.getTime() - min * 60_000);
  const open = kvk && reads.find((r) => r.kind === "sample" && r.at >= kvk);
  const hours = [
    ...(open ? [[`${c.kvk} (${clock.hhmm(open.at)} → ${copy.status.end})`, open] as const] : []),
    [c.lastHour, back(60)],
    [c.lastTwoHours, back(120)],
  ] as const;
  return [
    ...hours.flatMap(([label, from]) =>
      from && from !== first && from !== last ? [{ label, from: from.key, to: last.key }] : [],
    ),
    { label: kvk ? c.preKvk : c.wholeEvent, from: first.key, to: last.key },
  ];
}

/** The picker's options, the chosen range and its span line. */
export function choiceOf(
  reads: readonly RangeRead[],
  range: Range,
  kvk: Date | null,
  clock: Clock,
  copy: Dictionary,
) {
  const c = copy.killsRange;
  const labelOf = labeler(reads, clock, copy);
  const choice: RangeChoice = {
    isDefault: range.from === reads[0] && range.to === reads.at(-1),
    toLabel: labelOf(range.to),
    presets: presetsOf(reads, kvk, clock, copy),
    options: reads.map((r) => ({
      key: r.key,
      label: r.usable ? labelOf(r) : fill(c.notRead, { time: labelOf(r) }),
    })),
    from: range.from.key,
    to: range.to.key,
    span: fill(c.span, { from: labelOf(range.from), to: labelOf(range.to), zone: clock.zone }),
    notes: [],
  };
  return { choice, labelOf };
}
