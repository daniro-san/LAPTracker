// Insights → KvK → Debrief's "Last KvKs" strip (issue 1031): this KvK and the ones before it, one row each,
// for the workspace's own alliance only (D71), from data already stored (0 upstream calls). Alliance-level
// only: no member is named, ranked or counted against (D75). Where we fought is the owner's (D174): a blank
// side stays blank, never inferred. Kills gained and the members who gained kills are D173's own alliance row
// from the Start to the End itself (`eventKills`); an event with several windows, or an End with no usable
// row, has none (point 6), and none while the gains are paused (point 8). Might change: the members in both
// the Start and the End (D69 amendment), from the same Start and End rows. Each row carries those rows'
// tracker times (D173 point 5). The debrief's Thanks reads the same result through the same `killsReader`.
import type { Db } from "../db";
import type { KillsResult } from "../kills";
import { eventKills } from "../queries/kills";
import { foughtEvents, type Fought } from "../repo/events";
import { scheduledEventMight, type EventMight } from "../repo/workspace-rosters";
import { isKvkDay } from "../schedule";
import { asOfText } from "../tracker-time";
import { deskAsOf, deskTimeWords } from "./as-of";
import { dayIn } from "./calendar-time";
import type { WorkspaceDictionary } from "./dictionary";

/** The strip shows at most this many KvKs, the debrief's own first. */
export const LAST_KVKS = 4;

export interface LastKvk {
  eventId: number;
  /** The KvK's server day and its own time (`event_at_utc`), for a Start read after it began (issue 960). */
  day: string;
  at: Date;
  fought: Fought;
  /** D173: the alliance's kills gained, and its members with kills gained of those in it at both readings;
   * null when unknown, never 0 in its place. */
  kills: number | null;
  gainers: number | null;
  members: number | null;
  /** The might change of the members in both the Start and the End; null with none known. */
  might: number | null;
  /** The Start and End rows' tracker times, epoch ms; null when either is unknown. */
  tracker: Tracker;
}

type Tracker = { from: number; to: number } | null;

/** "Tracker data: 14:02 to 16:05 ST" (D173 point 5) for the strip and the member's own line, through the
 * shared "as of" words (issue 1034); null when either time is unknown. */
export function trackerLine(
  tracker: Tracker,
  t: WorkspaceDictionary,
  language: string,
  zone: string,
): string | null {
  if (!tracker) return null;
  const { from, to } = tracker;
  return asOfText({ from, to }, deskTimeWords(language, zone), deskAsOf(t), new Date(from));
}

/** The tracker times when both are known. */
export const trackerOf = (from: number | null, to: number | null): Tracker =>
  from === null || to === null ? null : { from, to };

/** A member's might change from Start to End of `event`; null when either might is unknown (D15). */
export function mightChange(event: EventMight | undefined, uid: number): number | null {
  const [was, now] = [event?.before.get(uid), event?.after.get(uid)];
  return was == null || now == null ? null : now - was;
}

/** The might change of the members with a known might at both readings; null with none. */
function allianceMight(event: EventMight | undefined): number | null {
  const changes = [...(event?.before.keys() ?? [])].flatMap((uid) => mightChange(event, uid) ?? []);
  return changes.length === 0 ? null : changes.reduce((a, b) => a + b, 0);
}

/** D173's result from an event's Start to its End itself, null when there is none. */
export type KillsReader = (eventId: number) => Promise<KillsResult | null>;

/**
 * One request's D173 reads (`eventKills`, Start to End), each event read once, so the strip and the Thanks
 * card show the same result for the same KvK. Null for an End that isn't the End itself (an event with
 * several windows, D173 point 6, or an End with no usable row), and for every event while `paused` (point 8).
 */
export function killsReader(db: Db, paused: boolean): KillsReader {
  const reads = new Map<number, Promise<KillsResult | null>>();
  return (eventId) => {
    if (paused) return Promise.resolve(null);
    const read =
      reads.get(eventId) ??
      eventKills(db, eventId, "start", "end").then((r) => (r?.to === "end" ? r : null));
    reads.set(eventId, read);
    return read;
  };
}

/** The own alliance's row of a result, with a known gain; null without one. */
export function ownRow(result: KillsResult | null, unionId: number) {
  const own = result?.alliances.find((a) => a.unionId === unionId);
  return own?.gain == null ? null : { ...own, gain: own.gain };
}

type Kvk = { id: number; day: string; at: Date; side: Fought["side"]; server: Fought["server"] };

/** One row: D173's figures when known, the might change, and the rows' tracker times. */
function rowOf(e: Kvk, event: EventMight | undefined, own: ReturnType<typeof ownRow>): LastKvk {
  const kills = own ? { kills: own.gain, gainers: own.gainers, members: own.counted } : null;
  // Both are the same Start and End rows; D173's times when its row is usable, else the might's.
  const [from, to] = own ? [own.fromAt, own.toAt] : [event?.tracker.before, event?.tracker.after];
  return {
    eventId: e.id,
    day: e.day,
    at: e.at,
    fought: { side: e.side, server: e.server },
    ...(kills ?? { kills: null, gainers: null, members: null }),
    might: allianceMight(event),
    tracker: trackerOf(from ?? null, to ?? null),
  };
}

/**
 * The own alliance's KvKs at or before `upTo` (the debrief's KvK), the newest first, at most `LAST_KVKS`;
 * an Origin of the Curse is never one (#806). Two selects, and three per KvK for its kills.
 */
export async function lastKvks(
  db: Db,
  unionId: number,
  upTo: Date,
  { zone, read }: { zone: string; read: KillsReader },
): Promise<LastKvk[]> {
  // Origin of the Curse weeks sit between KvKs, so twice as many Saturdays hold the KvKs asked for.
  const kvks = (await foughtEvents(db, upTo, LAST_KVKS * 2))
    .map((e) => ({ ...e, day: dayIn(zone, e.at.getTime()) }))
    .filter((e) => isKvkDay(e.day))
    .slice(0, LAST_KVKS);
  const oldest = kvks.at(-1);
  if (!oldest) return [];
  const mights = await scheduledEventMight(db, unionId, oldest.at);
  const rows: LastKvk[] = [];
  for (const e of kvks) {
    const own = ownRow(await read(e.id), unionId);
    rows.push(
      rowOf(
        e,
        mights.find((m) => m.id === e.id),
        own,
      ),
    );
  }
  return rows;
}
