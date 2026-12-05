// The KvK debrief's "When the kills came" (issue 924): the thanked members' kills gained, Start to End,
// split at the KvK's own time and at the end of its game clock (12:00 and 16:00 ST, `KVK_EVENT_MIN`, config/kvk-map.ts). Pure.
// A member's gain is split only when every reading has their kills, in order, and they add up to the gain
// the Thanks list shows; otherwise all of it goes to "no clear time". Never estimated, so the parts always
// add up to the kills gained together, and a missing reading means no split at all (D75, D173 point 4).
import { endReadAt } from "../compute";
import type { EventReading } from "../repo/event-readings";
import { fill } from "../words";
import { clockIn } from "./calendar-time";
import { compact, type Formats } from "./insights-format";
import type { BarRow } from "./insights-words";

export interface KvkWhen {
  open: Date;
  close: Date;
  /** Start to the KvK's own time. */
  prep: number;
  /** The KvK's own time to its close, or to the End when the End comes first. */
  kvk: number;
  /** The close to the End; null when the End was read at or before the close (an early End too). */
  after: number | null;
  /** Gains with no clear time: a reading lacks the member's kills, or they go down. */
  unsplit: number;
}

/** The split, or the time of the first reading it needs and the alliance has no usable row at. */
export type KvkWhenResult = { split: KvkWhen } | { missing: Date };

/** A reading's kills by uid; someone listed twice has none. */
export function killsAt(r: EventReading): Map<number, number | null> {
  const out = new Map<number, number | null>();
  for (const m of r?.members ?? []) out.set(m.uid, out.has(m.uid) ? null : m.kills);
  return out;
}

const usableAt = (readings: readonly EventReading[], kind: EventReading["kind"], at: Date) =>
  readings.find((r) => r.kind === kind && r.members && r.dueAt.getTime() === at.getTime());

/** A member's three parts (prep, KvK, after), when every reading has their kills, never falling, and the
 * parts add up to `gain`; else null. */
export function partsOf(at: readonly Map<number, number | null>[], uid: number, gain: number) {
  const ks = at.map((k) => k.get(uid) ?? null);
  const [a, b, c, d] = ks;
  if (a == null || b == null || c == null || d == null) return null;
  return a <= b && b <= c && c <= d && d - a === gain
    ? { prep: b - a, kvk: c - b, after: d - c }
    : null;
}

/** The four readings the split needs: the Start, the reading at the KvK's own time, the one at its close (the
 * End when the End comes first) and the End, with when the End was read. */
export interface WhenFrame {
  start: EventReading;
  opened: EventReading;
  closed: EventReading;
  end: EventReading;
  endAt: Date;
  /** The End was read at or before the close: no after part. */
  endFirst: boolean;
}

/** The split's readings, the time of the first one the alliance has no usable row at, or null without a usable
 * Start or End. */
export function whenFrame(
  readings: readonly EventReading[],
  open: Date,
  close: Date,
): WhenFrame | { missing: Date } | null {
  const start = readings.find((r) => r.kind === "start" && r.members);
  const end = readings.find((r) => r.kind === "end" && r.members);
  if (!start || !end) return null;
  const opened = usableAt(readings, "sample", open);
  if (!opened) return { missing: open };
  // When the End was read, as every other page says it (`endReadAt`): an End run early is read at its data time.
  const endAt = endReadAt(
    end.dueAt,
    { startedAt: end.runEndedAt ?? end.dueAt, finishedAt: end.runEndedAt },
    end.readAt,
  );
  const endFirst = endAt.getTime() <= close.getTime();
  const closed = endFirst ? end : usableAt(readings, "sample", close);
  if (!closed) return { missing: close };
  return { start, opened, closed, end, endAt, endFirst };
}

/** The frame's four readings' kills by uid, for `partsOf`. */
export const frameKills = (f: WhenFrame) => [f.start, f.opened, f.closed, f.end].map(killsAt);

/**
 * `gainers`: the Thanks list's members and gains (Start to End). `readings`: the alliance's readings of the
 * event (`eventReadings`). Null without a usable Start or End.
 */
export function kvkWhen(
  readings: readonly EventReading[],
  gainers: readonly { uid: number; gain: number }[],
  open: Date,
  close: Date,
): KvkWhenResult | null {
  const f = whenFrame(readings, open, close);
  if (!f || "missing" in f) return f;
  const at = frameKills(f);
  const split: KvkWhen = { open, close, prep: 0, kvk: 0, after: f.endFirst ? null : 0, unsplit: 0 };
  for (const { uid, gain } of gainers) {
    const parts = partsOf(at, uid, gain);
    if (!parts) split.unsplit += gain;
    else {
      split.prep += parts.prep;
      split.kvk += parts.kvk;
      if (split.after !== null) split.after += parts.after;
    }
  }
  return { split };
}

/** The card's lead and rows (a missing part is left out, never 0), or one line saying why there is no split. */
export function kvkWhenWords(
  when: KvkWhenResult,
  gained: number,
  { t, language }: Formats,
  zone: string,
): { lead: string; rows: BarRow[] } {
  const time = (at: Date) => clockIn(at.getTime(), zone, "").time;
  if ("missing" in when)
    return { lead: fill(t["debrief.when.missing"], { time: time(when.missing) }), rows: [] };
  const w = when.split;
  const at = { open: time(w.open), close: time(w.close) };
  const row = (label: string, n: number | null, note?: string): BarRow[] =>
    n === null || (note && n === 0)
      ? []
      : [
          {
            label: fill(label, at),
            value: compact(n, language),
            share: gained > 0 ? n / gained : null,
            ...(note && { note }),
          },
        ];
  return {
    lead: fill(t["debrief.when.lead"], at),
    rows: [
      ...row(t["debrief.when.prep"], w.prep),
      ...row(t[w.after === null ? "debrief.when.kvkToEnd" : "debrief.when.kvk"], w.kvk),
      ...row(t["debrief.when.after"], w.after),
      ...row(t["debrief.when.unsplit"], w.unsplit, t["debrief.when.unsplitNote"]),
    ],
  };
}
