// The officers' KvK map through one event: which reading the address asks for, its members with their last
// known places and kills, and one member's steps from reading to reading. Pure; lib/private/kvk-map.ts adds
// the rest. A place is the tracker's last known place, which can be hours old: never where a member was at
// the reading, where a kill happened or whether they fought (D163 amendment 2026-11-28f, D75).
import type { EventReading, ReadingMember, ReadingTime } from "../repo/event-readings";

export type { ReadingTime };

/** Why a member has no marker: the reading has them but stored no place, or did not read them. */
export type Unplaced = "noPlace" | "notRead";

export type LastKnownPlace = { x: number; y: number } | Unplaced;

/** A member at the chosen reading. */
export interface ThroughMember {
  uid: number;
  name: string;
  place: LastKnownPlace;
  /** Kills gained since Start, and since their previous reading with kills; null when not known. */
  gain: number | null;
  sincePrev: number | null;
}

/** One member at one reading: the changes are since their previous reading that sent the figure. */
export interface KvkStep extends ReadingTime {
  place: LastKnownPlace;
  gain: number | null;
  might: number | null;
}

/** Which of an event's readings is shown: what the picker needs, with no member. */
export interface KvkReadings {
  /** Start, the samples, End; `key` is the address's `reading`. */
  readings: (ReadingTime & { key: string })[];
  chosen: number;
  /** False when the address names a reading this event does not have. */
  found: boolean;
}

export interface KvkThrough extends KvkReadings {
  /** The Start read the alliance: kills since Start are known. */
  startRead: boolean;
  /** The Start's own time; null when it was not read or the tracker sent none. */
  startAt: Date | null;
  /** Everyone any reading of the event read, in name order. */
  members: ThroughMember[];
  /** The gainers' median at each member's newest known gain: one value for every reading. */
  median: number | null;
  /** Some reading of this event stored a place. */
  anyPlace: boolean;
}

/** A reading's key in the address: "start", "end", or a sample's slot as an ISO time. */
const readingKey = (r: ReadingTime) => (r.kind === "sample" ? r.dueAt.toISOString() : r.kind);

/** The readings and the one `key` names, or the newest; null with none. */
export function readingsOf(list: ReadingTime[], key: string | null): KvkReadings | null {
  if (list.length === 0) return null;
  const readings = list.map(({ kind, dueAt, readAt, runEndedAt, usable }) => {
    const time = { kind, dueAt, readAt, runEndedAt, usable };
    return { ...time, key: readingKey(time) };
  });
  const asked = readings.findIndex((r) => r.key === key);
  const chosen = asked < 0 ? readings.length - 1 : asked;
  return { readings, chosen, found: key === null || asked >= 0 };
}

const placeOf = (m: ReadingMember | undefined): LastKnownPlace =>
  !m ? "notRead" : m.x === null || m.y === null ? "noPlace" : { x: m.x, y: m.y };

const clamped = (n: number | null) => (n === null ? null : Math.max(0, n));

/** The change of one figure at reading `i` since the newest earlier one that sent it. */
function changeAt(at: (ReadingMember | undefined)[], key: "kills" | "power", i: number) {
  const now = at[i]?.[key] ?? null;
  const before = at.slice(0, i).findLast((m) => (m?.[key] ?? null) !== null)?.[key] ?? null;
  return now === null || before === null ? null : now - before;
}

/** One member's timeline: a step per reading; null when no reading of the event has them. */
export function stepsOf(readings: EventReading[], uid: number): KvkStep[] | null {
  const at = readings.map((r) => r.members?.find((m) => m.uid === uid));
  if (!at.some(Boolean)) return null;
  return readings.map(({ members: _, ...time }, i) => ({
    ...time,
    place: placeOf(at[i]),
    gain: clamped(changeAt(at, "kills", i)),
    might: changeAt(at, "power", i),
  }));
}

function medianOf(gains: (number | null)[]): number | null {
  const up = gains.filter((g) => g !== null && g > 0) as number[];
  up.sort((a, b) => a - b);
  return up[Math.floor((up.length - 1) / 2)] ?? null;
}

/** The event at the reading `key` names, or at its newest one; null with no reading. */
export function throughOf(readings: EventReading[], key: string | null): KvkThrough | null {
  const shown = readingsOf(readings, key);
  if (!shown) return null;
  const { chosen } = shown;
  const byUid = readings.map((r) => new Map((r.members ?? []).map((m) => [m.uid, m])));
  const start = readings[0]?.kind === "start" && readings[0].members ? readings[0] : null;
  const gainAt = (uid: number, i: number) => {
    const before = start ? (byUid[0]?.get(uid)?.kills ?? null) : null;
    const now = byUid[i]?.get(uid)?.kills ?? null;
    return clamped(now === null || before === null ? null : now - before);
  };
  // Each member's newest name.
  const names = new Map(readings.flatMap((r) => (r.members ?? []).map((m) => [m.uid, m.name])));
  const newestGain = (uid: number) =>
    readings.reduce<number | null>((last, _, i) => gainAt(uid, i) ?? last, null);
  return {
    ...shown,
    startRead: start !== null,
    startAt: start?.readAt ?? null,
    members: [...names]
      .map(([uid, name]) => ({
        uid,
        name,
        place: placeOf(byUid[chosen]?.get(uid)),
        gain: gainAt(uid, chosen),
        sincePrev: clamped(
          changeAt(
            byUid.map((m) => m.get(uid)),
            "kills",
            chosen,
          ),
        ),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    median: medianOf([...names.keys()].map(newestGain)),
    anyPlace: readings.some((r) => r.members?.some((m) => m.x !== null && m.y !== null)),
  };
}
