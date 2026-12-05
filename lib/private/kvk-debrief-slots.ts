// The KvK debrief's "By 15 minutes" (issue 284): the kills of "When the kills came" placed in the 15-minute
// slots of the alliance's own readings, from the Start to the End. It refines that split and is never a second
// one: only a member it splits (`partsOf`) is placed, and inside each of their parts (before the KvK, the KvK,
// after it) only when every reading of that part has their kills, never falling. Otherwise that part, and any
// step across a missing reading (longer than one slot), go to `rest`. So the slots and `rest` add up to the kills
// gained together that "When the kills came" splits, and nothing is estimated (D75, D173 point 4). Pure.
import { eventClock, type EventClock } from "../fight-clock";
import type { PulseSlot, PulseState } from "../live";
import type { EventReading } from "../repo/event-readings";
import { serverMinuteOfDay } from "../schedule";
import { fill } from "../words";
import { clockIn } from "./calendar-time";
import { compact, percent, type Formats } from "./insights-format";
import { frameKills, killsAt, partsOf, whenFrame, type WhenFrame } from "./kvk-debrief-when";

export interface KvkSlots {
  /**
   * One per slot of the sample grid from the Start to the End, as the fight clock's (`PulseSlot`): `kills`
   * the kills placed in it (null when `missing`), `state` `moved`, `still` (no member's kills or might changed
   * in it: no update from the game) or `missing` (no step between two readings fits inside it).
   */
  pulse: PulseSlot[];
  /** Per slot, the uids with placed kills above 0 in it. */
  who: number[][];
  /** The kills gained together that no slot holds. */
  rest: number;
}

/** The Start, the usable samples strictly between it and the End's read time, and the End. */
function stepsOf(readings: readonly EventReading[], f: WhenFrame): EventReading[] {
  const [from, to] = [f.start.dueAt.getTime(), f.endAt.getTime()];
  const samples = readings.filter(
    (r) => r.kind === "sample" && r.members && r.dueAt.getTime() > from && r.dueAt.getTime() < to,
  );
  return [f.start, ...samples, f.end];
}

/** Whether any member in both readings has other kills or might: the game sent an update. */
function changed(a: EventReading, b: EventReading): boolean {
  const was = new Map((a.members ?? []).map((m) => [m.uid, m]));
  return (b.members ?? []).some((m) => {
    const p = was.get(m.uid);
    return p !== undefined && (p.kills !== m.kills || p.power !== m.power);
  });
}

/** A member's kills at readings `a` to `b` when every one has them, never falling; else null. */
function cleanRun(kills: readonly Map<number, number | null>[], uid: number, a: number, b: number) {
  const run = kills.slice(a, b + 1).map((k) => k.get(uid) ?? null);
  return run.every((v, i) => v !== null && (i === 0 || v >= (run[i - 1] as number)))
    ? (run as number[])
    : null;
}

/**
 * Each gainer's kills per step (step i: reading i to i + 1) when "When the kills came" splits them and the part
 * holding the step (before the KvK, the KvK, after it) has their kills at every reading, never falling.
 */
function memberSteps(
  steps: readonly EventReading[],
  f: WhenFrame,
  gainers: readonly { uid: number; gain: number }[],
) {
  const at = steps.map(killsAt);
  const frame = frameKills(f);
  const [iOpen, iClose] = [steps.indexOf(f.opened), steps.indexOf(f.closed)];
  const parts = [
    [0, iOpen],
    [iOpen, iClose],
    [iClose, steps.length - 1],
  ] as const;
  return gainers.flatMap(({ uid, gain }) =>
    partsOf(frame, uid, gain)
      ? parts.flatMap(([a, b]) => {
          const run = cleanRun(at, uid, a, b);
          return run
            ? run.slice(1).map((v, j) => ({ uid, step: a + j, d: v - (run[j] as number) }))
            : [];
        })
      : [],
  );
}

/**
 * `gainers`: the Thanks list's counted members and gains, as "When the kills came" gets them; `open` and
 * `close` its times; `everyMin` the sample cadence. Null when that card has no split, or sampling is off.
 */
export function kvkSlots(
  readings: readonly EventReading[],
  gainers: readonly { uid: number; gain: number }[],
  open: Date,
  close: Date,
  everyMin = 0,
): KvkSlots | null {
  const f = whenFrame(readings, open, close);
  if (!f || "missing" in f || everyMin <= 0) return null;
  const every = everyMin * 60_000;
  const g0 = f.start.dueAt.getTime();
  const steps = stepsOf(readings, f);
  const time = (i: number) => (i === steps.length - 1 ? f.endAt : (steps[i] as EventReading).dueAt);
  const count = Math.max(1, Math.ceil((f.endAt.getTime() - g0) / every));
  // Step i (reading i to i + 1) is in slot `slotOf[i]`, or null when it does not fit inside one slot.
  const slotOf = steps.slice(1).map((_, i) => {
    const k = Math.floor((time(i).getTime() - g0) / every);
    return time(i + 1).getTime() <= g0 + (k + 1) * every ? k : null;
  });
  const state: PulseState[] = Array.from({ length: count }, () => "missing");
  slotOf.forEach((k, i) => {
    if (k === null) return;
    if (changed(steps[i] as EventReading, steps[i + 1] as EventReading)) state[k] = "moved";
    else if (state[k] === "missing") state[k] = "still";
  });
  const kills = Array.from({ length: count }, () => 0);
  const who: number[][] = Array.from({ length: count }, () => []);
  let placed = 0;
  for (const { uid, step, d } of memberSteps(steps, f, gainers)) {
    const k = slotOf[step];
    if (k == null) continue;
    kills[k] = (kills[k] as number) + d;
    placed += d;
    if (d > 0) (who[k] as number[]).push(uid);
  }
  const pulse = state.map((s, k): PulseSlot => ({
    from: new Date(g0 + k * every),
    to: new Date(g0 + (k + 1) * every),
    kills: s === "missing" ? null : (kills[k] as number),
    alliances: s === "missing" ? 0 : 1,
    state: s,
    parts: [],
  }));
  const total = gainers.reduce((sum, g) => sum + g.gain, 0);
  return { pulse, who, rest: total - placed };
}

export interface KvkSlotsWords {
  /** The slots as the fight clock draws them (`eventClock`), shares of `gained`, and their busiest 30 minutes. */
  clock: EventClock;
  /** The KvK's own hours in server-clock minutes, shaded behind the columns. */
  band: { from: number; to: number };
  /** The busiest 30 minutes in a sentence, or that there are too few readings to name them. */
  lead: string;
  /** What the shading, a hollow box and a line mean. */
  key: string;
  /** That the columns and the kills no slot holds add up to "When the kills came", and why a column can be 0. */
  rest: string;
  /** Per slot: its readout label and line, and the head over who gained kills in it (none when nobody did). */
  items: { label: string; line: string; who: string | null }[];
  /** The slot the readout starts on: the one of the busiest 30 minutes with more kills (the first on a tie),
   * else the last. */
  initial: number;
}

/** Whether slot `i + 1` holds more kills than slot `i`. */
const more = (c: EventClock, i: number) => (c.slots[i + 1]?.kills ?? 0) > (c.slots[i]?.kills ?? 0);

/** The chart's words; `gained`: the kills gained together (the When bars' denominator, null when unknown). */
export function kvkSlotsWords(
  s: KvkSlots,
  gained: number | null,
  frame: { open: Date; close: Date; everyMin: number },
  { t, language }: Formats,
  zone: string,
): KvkSlotsWords {
  const time = (at: Date) => clockIn(at.getTime(), zone, "").time;
  const minute = (at: Date) => serverMinuteOfDay(at, { SERVER_TZ: zone });
  const clock = eventClock(s.pulse, frame.everyMin, minute, gained ?? 0, gained !== null);
  const b = clock.busiest;
  const kills = (n: number) => compact(n, language);
  const items = s.pulse.map((p, k) => {
    const span = { from: time(p.from), to: time(p.to) };
    const n = (s.who[k] as number[]).length;
    const line =
      p.state === "missing"
        ? t["debrief.slots.noReading"]
        : p.state === "still"
          ? t["debrief.slots.noUpdate"]
          : fill(t["debrief.slots.line"], { kills: kills(p.kills ?? 0), n });
    return {
      label: `${span.from}–${span.to}`,
      line,
      who: n > 0 ? fill(t["debrief.slots.who"], { ...span, n }) : null,
    };
  });
  return {
    clock,
    band: { from: minute(frame.open), to: minute(frame.close) },
    lead: b
      ? fill(t["debrief.slots.busiest"], {
          from: time(b.from),
          to: time(b.to),
          kills: kills(b.kills),
          share: b.share === null ? t["nodata.mark"] : percent(b.share, language),
        })
      : t["debrief.slots.noBusiest"],
    key: fill(t["debrief.slots.key"], { open: time(frame.open), close: time(frame.close) }),
    rest: fill(t["debrief.slots.rest"], { rest: kills(s.rest) }),
    items,
    initial: b ? b.index + Number(more(clock, b.index)) : items.length - 1,
  };
}
