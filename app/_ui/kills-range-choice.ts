// Kills by time's picker contents (2026-11-28), built on the server: each reading's label in the page's
// clock, the quick ranges (with a KvK's own one), and the notes for a chosen reading the alliance lacks.
import type { Dictionary } from "@/lib/copy";
import { getEnv } from "@/lib/env";
import {
  isRunning,
  latestRead,
  nearestUsable,
  slotKey,
  type EventProgress,
  type PickedRange,
  type RangeRead,
} from "@/lib/queries";
import { isKvkDay, serverDay, serverInstant } from "@/lib/schedule";
import { fill } from "@/lib/words";

import { hhmmOn, onTwoDays, type Clock } from "./format";
import { sharedEvents } from "./public-reads";
import type { RangeChoice } from "./RangeForm";
import { soFarText } from "./SoFar";

type Range = Pick<PickedRange, "from" | "to">;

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

/** The KvK quick range between two fixed server times (owner, 2026-11-28), on the event's own server day. */
const KVK_WINDOW = { from: "10:45", to: "14:00" } as const;

/** A KvK's own time (`event_at`) and the instants of `KVK_WINDOW` on its server day. */
export interface KvkTimes {
  at: Date;
  from: Date;
  to: Date;
}

export function kvkTimes(at: Date, cfg: Parameters<typeof serverDay>[1]): KvkTimes {
  const on = (hhmm: string) => serverInstant(serverDay(at, cfg), hhmm, cfg);
  return { at, from: on(KVK_WINDOW.from), to: on(KVK_WINDOW.to) };
}

/** A KvK's times: a scheduled event on a KvK day (`isKvkDay`, #806); null for any other event (an Origin
 * of Chaos, a manual round). */
export async function kvkOf(eventId: number): Promise<KvkTimes | null> {
  const e = (await sharedEvents()).find((x) => x.id === eventId);
  const env = getEnv();
  return e && !e.manual && isKvkDay(serverDay(e.eventAtUtc, env))
    ? kvkTimes(e.eventAtUtc, env)
    : null;
}

type Presets = RangeChoice["presets"];

/** Where a quick range to the End links to: the End, or `end` while there is none, which moves on. */
const endKey = (reads: readonly RangeRead[], last: RangeRead) =>
  isRunning(reads) ? "end" : last.key;

/** A KvK's own quick ranges: from its first sample at or after the KvK's own time to the End; `KVK_WINDOW`,
 * from the first to the last usable reading in it (a missing edge slot gives the nearest one inside, and the
 * label says the times used; left out with fewer than two); then the whole event (owner, 2026-11-28:
 * leaders fight before the KvK opens, so the Start stays earlier). While there is no End (issue 931), the
 * End's place is the latest reading's, and so is the window's end while that time is ahead: the label has
 * the reading's time and the link keeps `end` or the time ahead, so it follows the readings. */
function kvkPresets(
  reads: readonly RangeRead[],
  [first, last]: readonly [RangeRead, RangeRead],
  kvk: KvkTimes,
  clock: Clock,
  copy: Dictionary,
): Presets {
  const c = copy.killsRange;
  const open = reads.find((r) => r.kind === "sample" && r.at >= kvk.at);
  const inside = reads.filter((r) => r.usable && r.at >= kvk.from && r.at <= kvk.to);
  const [from, to] = [inside[0], inside.at(-1)];
  const running = isRunning(reads);
  const ahead = running && last.at < kvk.to;
  const end = endKey(reads, last);
  const range = (label: string, a: RangeRead, to: string) => ({ label, from: a.key, to });
  return [
    ...(open && open !== first && open !== last
      ? [
          range(
            `${c.kvk} (${clock.hhmm(open.at)} → ${running ? clock.hhmm(last.at) : copy.status.end})`,
            open,
            end,
          ),
        ]
      : []),
    ...(from && to && from !== to
      ? [
          range(
            `${clock.hhmm(from.at)} → ${clock.hhmm(to.at)}`,
            from,
            ahead ? slotKey(kvk.to) : to.key,
          ),
        ]
      : []),
    range(c.preKvk, first, end),
  ];
}

/** The quick ranges: a KvK's own ones first (`kvkPresets`); the last hour and two hours, to the latest
 * reading by its own time, so a shared link keeps its hour (from the latest reading at least that long before it; left out when that is the first reading or there is
 * none); on any other event, the whole event. */
function presetsOf(
  reads: readonly RangeRead[],
  kvk: KvkTimes | null,
  clock: Clock,
  copy: Dictionary,
): Presets {
  const c = copy.killsRange;
  const [first, last] = [reads[0], latestRead(reads)];
  if (!first || !last || first === last) return [];
  const back = (min: number) =>
    [...reads].reverse().find((r) => r.at.getTime() <= last.at.getTime() - min * 60_000);
  const hours = [
    [c.lastHour, back(60)],
    [c.lastTwoHours, back(120)],
  ] as const;
  return [
    ...(kvk ? kvkPresets(reads, [first, last], kvk, clock, copy) : []),
    ...hours.flatMap(([label, from]) =>
      from && from !== first ? [{ label, from: from.key, to: last.key }] : [],
    ),
    ...(kvk ? [] : [{ label: c.wholeEvent, from: first.key, to: endKey(reads, last) }]),
  ];
}

/** The readings as options. While there is no End, the latest one is `end`, the option that moves on with
 * each new reading, under the readings by their own time; a time ahead that the address names is one too,
 * so the select keeps it across updates. */
function optionsOf(
  reads: readonly RangeRead[],
  range: PickedRange,
  labelOf: (r: RangeRead) => string,
  clock: Clock,
  copy: Dictionary,
): RangeChoice["options"] {
  const c = copy.killsRange;
  const latest = latestRead(reads);
  const own = reads.map((r) => ({
    key: r.key,
    label: r.usable ? labelOf(r) : fill(c.notRead, { time: labelOf(r) }),
  }));
  if (!isRunning(reads) || !latest) return own;
  const soFar = fill(c.latest, { time: labelOf(latest) });
  const aheadAt = reads.some((r) => r.key === range.toKey) ? Number.NaN : Date.parse(range.toKey);
  return [
    ...own,
    ...(Number.isNaN(aheadAt)
      ? []
      : [
          {
            key: range.toKey,
            label: fill(c.ahead, {
              time: clock.hhmm(new Date(aheadAt)),
              latest: labelOf(range.to),
            }),
          },
        ]),
    { key: "end", label: soFar },
  ];
}

/** The range's "So far" line, for one that runs to the latest reading (`toKey` moves on with it). */
function soFarLineOf(
  reads: readonly RangeRead[],
  { from, to, toKey }: PickedRange,
  progress: EventProgress | null,
  labelOf: (r: RangeRead) => string,
  clock: Clock,
  copy: Dictionary,
) {
  if (!progress || !isRunning(reads) || toKey === to.key) return null;
  return soFarText(progress, { at: to.at, from: labelOf(from) }, clock, copy);
}

/** A reading as a picker option: its time first, because a phone cuts off what follows. */
function optionLabeler(reads: readonly RangeRead[], clock: Clock, copy: Dictionary) {
  const withDay = onTwoDays(clock, reads[0]?.at, reads.at(-1)?.at);
  return (r: RangeRead) => {
    const time = hhmmOn(clock, r.at, withDay);
    if (r.kind === "before") return `${time} · ${copy.status.start}`;
    if (r.kind === "after") return `${time} · ${copy.status.end}`;
    return time;
  };
}

/** The picker's options, the chosen range and its span line. `progress`: the event's, while it has no End. */
export function choiceOf(
  reads: readonly RangeRead[],
  range: PickedRange,
  kvk: KvkTimes | null,
  progress: EventProgress | null,
  clock: Clock,
  copy: Dictionary,
) {
  const c = copy.killsRange;
  const labelOf = labeler(reads, clock, copy);
  const choice: RangeChoice = {
    isDefault: range.from === reads[0] && range.toKey === "end",
    soFar: soFarLineOf(reads, range, progress, labelOf, clock, copy),
    toLabel: labelOf(range.to),
    presets: presetsOf(reads, kvk, clock, copy),
    options: optionsOf(reads, range, optionLabeler(reads, clock, copy), clock, copy),
    from: range.from.key,
    to: range.toKey,
    span: fill(c.span, { from: labelOf(range.from), to: labelOf(range.to), zone: clock.zone }),
    notes: [],
  };
  return { choice, labelOf };
}
