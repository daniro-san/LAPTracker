// The officers' KvK map through the event (owner, 2026-11-28): which reading the address asks for, its
// members' places with their kills at Start and then, and each member's steps from reading to reading. Pure;
// lib/private/kvk-map.ts draws the map from it. A place is where a member was at a reading, never where
// they fought (D75).
import type {
  EventEndPlaces,
  EventReading,
  EventReadings,
  ReadingMember,
} from "../repo/event-readings";

/** A member at one reading: the place (null: not read at this time) and the changes since their previous
 * reading that sent the figure; null at the first such reading or when this one sent none. */
export interface KvkStep {
  kind: EventReading["kind"];
  at: Date;
  x: number | null;
  y: number | null;
  gain: number | null;
  might: number | null;
}

export interface KvkThrough {
  /** The KvK is still running: the newest reading is the default, not an End. */
  live: boolean;
  /** The alliance's Start was read: the baseline of kills since Start. */
  startRead: boolean;
  /** Start, the samples, End; `key` is the address's `reading`. */
  readings: { kind: EventReading["kind"]; at: Date; key: string }[];
  chosen: number;
  /** The event's members with no place at the chosen reading, in name order. */
  notRead: { uid: number; name: string }[];
  /** Per uid: kills gained since their previous reading, at the chosen one. */
  sincePrev: Map<number, number | null>;
  /** Per uid: one step per reading. */
  steps: Map<number, KvkStep[]>;
}

/** A reading's key in the address: "start", "end", or a sample's slot as an ISO time. */
const readingKey = (r: EventReading) => (r.kind === "sample" ? r.at.toISOString() : r.kind);

/** One member's steps; `at` holds their row at each reading. */
function stepsOf(readings: EventReading[], at: (ReadingMember | undefined)[]): KvkStep[] {
  const change = (key: "kills" | "power", i: number) => {
    const now = at[i]?.[key] ?? null;
    const before = at.slice(0, i).findLast((m) => (m?.[key] ?? null) !== null)?.[key] ?? null;
    return now === null || before === null ? null : now - before;
  };
  return readings.map((r, i) => {
    const gain = change("kills", i);
    return {
      kind: r.kind,
      at: r.at,
      x: at[i]?.x ?? null,
      y: at[i]?.y ?? null,
      gain: gain === null ? null : Math.max(0, gain),
      might: change("power", i),
    };
  });
}

/** The reading `key` names (the newest when it names none: the End once it is stored): its places, as the map draws them, and the steps. */
export function throughOf(
  ev: EventReadings,
  key: string | null,
): { places: EventEndPlaces; through: KvkThrough } {
  const { readings } = ev;
  const found = readings.findIndex((r) => readingKey(r) === key);
  const chosen = found < 0 ? readings.length - 1 : found;
  const byUid = readings.map((r) => new Map((r.members ?? []).map((m) => [m.uid, m])));
  const members = readings[chosen]?.members ?? [];
  const places = members.flatMap(({ uid, name, x, y, kills }) =>
    x === null || y === null
      ? []
      : [{ uid, name, x, y, before: byUid[0]?.get(uid)?.kills ?? null, after: kills }],
  );
  // Each member's newest name.
  const names = new Map(readings.flatMap((r) => (r.members ?? []).map((m) => [m.uid, m.name])));
  const steps = new Map(
    [...names.keys()].map((uid) => [
      uid,
      stepsOf(
        readings,
        byUid.map((m) => m.get(uid)),
      ),
    ]),
  );
  const placed = new Set(places.map((p) => p.uid));
  return {
    places: { at: ev.at, endAt: ev.endAt, places, unplaced: members.length - places.length },
    through: {
      live: ev.live !== null,
      startRead: (readings[0]?.members ?? null) !== null,
      readings: readings.map((r) => ({ kind: r.kind, at: r.at, key: readingKey(r) })),
      chosen,
      notRead: [...names]
        .flatMap(([uid, name]) => (placed.has(uid) ? [] : [{ uid, name }]))
        .sort((a, b) => a.name.localeCompare(b.name)),
      sincePrev: new Map([...steps].map(([uid, s]) => [uid, s[chosen]?.gain ?? null])),
      steps,
    },
  };
}
