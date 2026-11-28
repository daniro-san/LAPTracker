// Pure arithmetic for the live event section (issue 307): each alliance's change since Start, the server's
// kills per reading interval, the busiest two intervals, and when the page should look again. Readings are
// alliance totals only (no rosters). The game moves an alliance's numbers in steps of about 10-13 minutes
// (measured 2026-11-16), so an interval at the default 15-minute cadence holds 0, 1 or 2 game updates: the
// section reads cumulative changes, and the busiest span is two intervals (`2 × SAMPLE_EVERY_MIN` minutes).
import { delta, windowedStart, type Measured } from "./compute";
import { slotOf } from "./schedule";

const MINUTE = 60_000;
/** How long after a slot its sample is expected on the page: the tick runs just after the slot and a read of 20 alliances takes ~1 min. */
export const SAMPLE_WAIT_MS = MINUTE;
/** How long after an event's End is due the page looks once more for it. */
export const END_WAIT_MS = 2 * MINUTE;
/** The busiest span is named only once this many intervals were compared: before that it is noise. */
export const BUSIEST_MIN_INTERVALS = 4;
/** A slot's sample that is still missing this long after the slot is called overdue. */
export const OVERDUE_MS = 3 * MINUTE;

/**
 * One alliance in one reading. Kills are compared over the members only (D69 amendment, 2026-11-21), so a
 * member who joins mid-event does not bring their lifetime kills into the event: `gained`, the kills its
 * members gained since their first reading of the event in the alliance (the Start, or later for one who
 * joined); `step`, the kills gained by the members also in the alliance's previous reading. Absent when the
 * row has no members: the totals are compared then. Neither counts what changed between two event windows
 * (D160). `members`: the alliance's member count.
 */
export type Reading = Measured & { gained?: number; step?: number; members?: number | null };

/** One reading: its time and every alliance that was read (a failed alliance is absent). */
export interface Slice {
  at: Date;
  alliances: ReadonlyMap<number, Reading>;
  /** The Befores and Afters between windows before this reading, in `windowedStart`'s order (D160), each by
   * alliance; absent in window 1. */
  between?: readonly ReadonlyMap<number, Measured>[];
}

export interface Standing {
  unionId: number;
  /** The time of the reading `latest` is from: the alliance's latest usable sample, which is older than the
   * newest reading when the alliance was stale or not read in it; null when there is no sample yet. */
  at: Date | null;
  /** `latest` is a usable sample: the alliance was read, and fresh, after the Start. */
  usable: boolean;
  start: Measured;
  latest: Reading;
  /** Latest usable sample minus Start (kills: its members' `gained`); null when no sample of the alliance is
   * usable, or the Start is stale. */
  change: { power: number; kills: number } | null;
}

/**
 * Every alliance of the Start with its change since Start at its latest usable sample in `samples` (issue
 * 307: "at its latest usable sample"): the newest sample in which the alliance was read and fresh. With
 * none, `latest` is the newest sample's stale figures, or the Start's when it was not read at all.
 * INVARIANT freshness.no-stale-delta: a stale or missing side gives no change. Most kills gained first,
 * no change last, then by id.
 */
export function standings(start: Slice, samples: readonly Slice[]): Standing[] {
  const newest = samples.at(-1);
  return [...start.alliances]
    .map(([unionId, from]): Standing => {
      const usable = samples.findLast((s) => s.alliances.get(unionId)?.isFresh);
      const slice = usable ?? newest;
      const to = slice?.alliances.get(unionId);
      const between = (slice?.between ?? []).map((m) => m.get(unionId));
      const d = to ? delta(windowedStart<Measured>(from, between), to) : null;
      return {
        unionId,
        at: slice?.at ?? null,
        usable: usable !== undefined,
        start: from,
        latest: to ?? from,
        change: d && to ? { power: d.power, kills: to.gained ?? d.kills } : null,
      };
    })
    .sort(
      (a, b) =>
        (b.change?.kills ?? Number.NEGATIVE_INFINITY) -
          (a.change?.kills ?? Number.NEGATIVE_INFINITY) || a.unionId - b.unionId,
    );
}

/** The alliances a ranking of the standings has: those with a change since the Start. */
export const comparedIn = (rank: readonly Standing[]) =>
  rank.flatMap((s) => (s.change ? [s.unionId] : []));

/** What the figures so far are read from: the newest usable reading, the alliances whose own latest usable
 * reading is older (with its time), and those with none since the Start. */
export function soFarOf(rank: readonly Standing[]) {
  const read = rank.flatMap((s) => (s.usable && s.at ? [{ unionId: s.unionId, at: s.at }] : []));
  const at = read.length > 0 ? new Date(Math.max(...read.map((s) => s.at.getTime()))) : null;
  return {
    at,
    older: read.filter((s) => at !== null && s.at < at),
    missing: rank.filter((s) => !s.usable).map((s) => s.unionId),
  };
}

/** `moved`: some alliance's numbers changed; `still`: alliances were compared and none changed (the game
 * sent no update); `missing`: no alliance could be compared (no reading, or stale). */
export type PulseState = "moved" | "still" | "missing";

/** One alliance's kills in one interval (D158 rule 7 (b)): the parts `kills` adds up. */
export interface AlliancePart {
  unionId: number;
  kills: number;
}

export interface PulseSlot {
  from: Date;
  to: Date;
  /** Kills gained by the alliances compared in this interval; null when `missing`. */
  kills: number | null;
  /** How many alliances were compared. */
  alliances: number;
  state: PulseState;
  /** Each compared alliance's kills, in the order read: `kills` is their sum, `alliances` their count. */
  parts: AlliancePart[];
}

const missing = (from: number, to: number): PulseSlot => ({
  from: new Date(from),
  to: new Date(to),
  kills: null,
  alliances: 0,
  state: "missing",
  parts: [],
});

/**
 * One interval's kills over the alliances read fresh in both readings, by their members' `step`: each
 * alliance's part, and their sum and count, from the same loop.
 */
function compared(prev: Slice, cur: Slice) {
  let [kills, changed] = [0, false];
  const parts: AlliancePart[] = [];
  for (const [unionId, was] of prev.alliances) {
    const now = cur.alliances.get(unionId);
    const d = delta(was, now ?? { ...was, isFresh: false });
    if (!d) continue;
    const gained = now?.step ?? d.kills;
    kills += gained;
    parts.push({ unionId, kills: gained });
    changed ||= gained !== 0 || d.power !== 0;
  }
  return { kills, alliances: parts.length, changed, parts };
}

/**
 * Kills gained per reading interval across the alliances, between consecutive readings of each alliance
 * (`readings`: the Start, then the samples in time order), by the members in both (`step`): one who joins,
 * leaves or is missing from one reading neither adds nor takes kills. An alliance that is stale in either
 * reading is left out of that interval. A gap of two or more cadences (a reading is missing) gives `missing` intervals.
 */
export function serverPulse(readings: readonly Slice[], everyMs: number): PulseSlot[] {
  const slots: PulseSlot[] = [];
  if (everyMs <= 0) return slots; // sampling is off: no interval to read
  for (let i = 1; i < readings.length; i++) {
    const [prev, cur] = [readings[i - 1] as Slice, readings[i] as Slice];
    const [from, to] = [prev.at.getTime(), cur.at.getTime()];
    // A reading is missing when the gap holds two or more cadences. The Start is off the grid (12:01), so
    // the gap is rounded to whole cadences: the first slot starts at `from` and the last ends at `to`.
    const gaps = Math.round((to - from) / everyMs);
    if (gaps > 1) {
      const edge = (k: number) => (k === gaps ? to : from + k * everyMs);
      for (let k = 0; k < gaps; k++) slots.push(missing(edge(k), edge(k + 1)));
      continue;
    }
    const { kills, alliances, changed, parts } = compared(prev, cur);
    slots.push(
      alliances === 0
        ? missing(from, to)
        : {
            from: prev.at,
            to: cur.at,
            kills,
            alliances,
            state: changed ? "moved" : "still",
            parts,
          },
    );
  }
  return slots;
}

/**
 * The event's kills since Start: each alliance's change at its latest usable reading (`standings`), added up.
 * ONE DEFINITION (issue 902): every share of an event's kills divides by this, on the event page (the busiest
 * span) and on the fight clock (each slot and the busiest span). Not the sum of the compared intervals: a
 * missed reading would drop its kills from the whole and inflate every share.
 */
export const killsSinceStart = (rank: readonly Standing[]) =>
  rank.reduce((sum, s) => sum + (s.change?.kills ?? 0), 0);

export interface Busiest {
  from: Date;
  to: Date;
  kills: number;
  /** This span's kills over all the kills gained since Start, 0..1. */
  share: number;
  /** Index of its first interval in the pulse. */
  index: number;
}

/**
 * The two consecutive intervals with the most kills: a rolling `2 × SAMPLE_EVERY_MIN` minutes (30 at the
 * default 15-minute cadence), which holds about the same number of game updates whatever the phase. Needs
 * both intervals compared and a gain; null otherwise. The first such span wins a tie. `total` is
 * `killsSinceStart`, the one denominator of the event page and the fight clock. An interval whose
 * alliances lost kills on balance counts as 0 (a loss is no gain), as its column draws it on both views.
 */
export function busiestSpan(slots: readonly PulseSlot[], total: number): Busiest | null {
  let best: Busiest | null = null;
  for (let i = 0; i + 1 < slots.length; i++) {
    const [a, b] = [slots[i] as PulseSlot, slots[i + 1] as PulseSlot];
    if (a.kills === null || b.kills === null) continue;
    const kills = Math.max(0, a.kills) + Math.max(0, b.kills);
    if (kills > 0 && total > 0 && (!best || kills > best.kills))
      best = { from: a.from, to: b.to, kills, share: Math.min(1, kills / total), index: i };
  }
  return best;
}

/**
 * The next reading the page waits for and when to look again, or null once the event's End has had its
 * time (`END_WAIT_MS` after `afterAt`) or there are no samples (`everyMin` 0). A slot's sample is expected
 * `SAMPLE_WAIT_MS` after the slot, so the slot holding `now` still counts for its first minute. When that
 * slot has no sample by then (`sinceAt`, the latest sample's or the Start's time, is before it) the page
 * keeps waiting for it until `OVERDUE_MS`, so a tick that lands late does not leave the viewer a whole
 * slot behind, and the refresh then names the reading as due. A slot that holds no sample (the End's own
 * slot or later) is replaced by the End.
 */
export function nextReading(
  now: Date,
  everyMin: number,
  afterAt: Date,
  sinceAt: Date,
): { at: Date; refreshAt: Date } | null {
  if (everyMin <= 0 || now.getTime() >= afterAt.getTime() + END_WAIT_MS) return null;
  const slot = slotOf(now, everyMin).getTime();
  // A slot whose sample is already stored needs no wait: look at the next one.
  const sampled = slot <= sinceAt.getTime();
  const late = !sampled && now.getTime() < slot + OVERDUE_MS;
  const [at, wait]: [number, number] =
    !sampled && slot + SAMPLE_WAIT_MS > now.getTime()
      ? [slot, SAMPLE_WAIT_MS]
      : late
        ? [slot, OVERDUE_MS]
        : [slot + everyMin * MINUTE, SAMPLE_WAIT_MS];
  if (at >= slotOf(afterAt, everyMin).getTime())
    return { at: afterAt, refreshAt: new Date(afterAt.getTime() + END_WAIT_MS) };
  return { at: new Date(at), refreshAt: new Date(at + wait) };
}

/**
 * The slot whose sample is overdue: the current slot when it is after `sinceAt` (the latest sample, or the
 * Start), before the End's own slot, and began more than `OVERDUE_MS` ago; otherwise null.
 */
export function overdueSlot(
  now: Date,
  everyMin: number,
  sinceAt: Date,
  afterAt: Date,
): Date | null {
  if (everyMin <= 0) return null;
  const slot = slotOf(now, everyMin);
  const due =
    slot.getTime() > sinceAt.getTime() &&
    slot.getTime() < slotOf(afterAt, everyMin).getTime() &&
    now.getTime() - slot.getTime() > OVERDUE_MS;
  return due ? slot : null;
}

/** How long before the next window an open page starts to ask for readings again. */
export const POLL_AHEAD_MS = 2 * MINUTE;

/** How often an open page asks for a new reading; the poll adds a random wait (`app/_ui/live-poll.ts`). */
export const POLL_EVERY_MS = 45_000;
/** How often it asks once the wait for the End is over. */
export const POLL_SLOW_MS = 5 * MINUTE;
/** How long it asks that slowly: time for the End to be run by hand. Then it stops. */
export const POLL_SLOW_FOR_MS = 60 * MINUTE;

/** How an open page asks for new readings. `refreshAt`: when its words change though nothing is stored;
 * `pollFrom`: when to start; `stopAt`: when to give up, whatever the answers. */
export interface PollPlan {
  everyMs: number;
  refreshAt: Date;
  pollFrom?: Date;
  stopAt: Date;
}

/**
 * The plan of an event with no End, or null when its page does not ask. `next`: the reading due. `runOverAt`:
 * when the End's first run, going now, counts as killed; else null. `endMissing`: the End should be there and
 * is not. `closesAt`: the wait for the End is over (the same time `homeEvent` waits).
 */
export function pollPlan(
  now: Date,
  closesAt: Date,
  {
    next,
    runOverAt,
    endMissing,
  }: {
    next: { refreshAt: Date; pollFrom?: Date } | null;
    runOverAt: Date | null;
    endMissing: boolean;
  },
): PollPlan | null {
  const end = new Date(closesAt.getTime() + POLL_SLOW_FOR_MS);
  if (runOverAt)
    return {
      everyMs: POLL_EVERY_MS,
      refreshAt: runOverAt,
      stopAt: new Date(Math.max(end.getTime(), runOverAt.getTime())),
    };
  if (next)
    return {
      everyMs: POLL_EVERY_MS,
      refreshAt: next.refreshAt,
      ...(next.pollFrom && { pollFrom: next.pollFrom }),
      stopAt: end,
    };
  if (!endMissing || now >= end) return null;
  return now < closesAt
    ? { everyMs: POLL_EVERY_MS, refreshAt: closesAt, stopAt: end }
    : { everyMs: POLL_SLOW_MS, refreshAt: end, stopAt: end };
}

/** An event window (D160) with whether its Before has finished and its After has a row. */
export interface WindowState {
  beforeAt: Date;
  afterAt: Date;
  started: boolean;
  ended: boolean;
}

/**
 * The reading an event with no End waits for, from its stored windows and the cadence: the next sample or
 * After of the window that runs, or between two windows the next one's Before. A late Before or After is
 * waited for until its run can no longer start (`lateMs`, SNAPSHOT_WINDOW_MIN). `refreshAt`: when the words
 * change though nothing is stored; `overdue`: the time of a reading more than `OVERDUE_MS` late; `pollFrom`:
 * between two windows, when an open page starts to ask again (`POLL_AHEAD_MS` before the next one). Null
 * when no reading comes any more, or sampling is off.
 */
export function dueReading(
  now: Date,
  everyMin: number,
  windows: readonly WindowState[],
  sinceAt: Date,
  lateMs: number,
): { at: Date; refreshAt: Date; overdue: Date | null; pollFrom?: Date } | null {
  const open = windows.find((w) => !w.ended && now.getTime() < w.afterAt.getTime() + lateMs);
  if (everyMin <= 0 || !open) return null;
  const closes = new Date(open.afterAt.getTime() + lateMs);
  const waitFor = (at: Date) => {
    const lateAt = new Date(at.getTime() + OVERDUE_MS + 1);
    return now < lateAt
      ? { at, refreshAt: lateAt, overdue: null }
      : { at, refreshAt: closes, overdue: at };
  };
  if (!open.started) {
    const due = now.getTime() < open.beforeAt.getTime() + lateMs ? open.beforeAt : open.afterAt;
    return { ...waitFor(due), pollFrom: new Date(due.getTime() - POLL_AHEAD_MS) };
  }
  const next = nextReading(now, everyMin, open.afterAt, sinceAt);
  if (!next) return waitFor(open.afterAt);
  return { ...next, overdue: overdueSlot(now, everyMin, sinceAt, open.afterAt) };
}
