// Members → Recruit check, recently left (issue 1033): the players who left an alliance we read in the last
// LEFT_DAYS server days and are not seen in any alliance we read since (lib/queries/recently-left.ts), each with
// their kills gained in the newest KvK whose End was taken. That gain is D173's, from the event's Start to its
// End itself (`killsReader`, as the debrief's Last KvKs read it), one result for every row; an unknown is null
// with its reason (`whyOf`, as the recruit check's recent events say it), never 0. While the gains are paused
// (`kills-gained-paused`, D173 point 8) nothing is read. Public fields only: name, alliance tag, might, kills
// gained and tracker times. The order is the leave's, newest first: nothing ranks or labels a player (D75).
// Leavers of the workspace's own alliance stay on the list, marked `ours`, so an officer can tell them apart.
import { isKvkEvent } from "../calendar-time";
import type { Db } from "../db";
import { D173_FIGURES_ON } from "../kills-switch";
import { endedScheduledEvents } from "../queries/events";
import { recentlyLeft, type LeftPlayer } from "../queries/recently-left";
import { killsReader } from "./last-kvks";
import { whyOf, type KillsWhy } from "./recruit-events";

/** The newest KvK is among this many ended scheduled events: KvK and Origin of the Curse weeks alternate. */
const KVK_AMONG = 3;

export interface LeftRow extends LeftPlayer {
  /** They left the workspace's own alliance. */
  ours: boolean;
  /** Kills gained in the KvK, Start to End; null when not known. */
  kills: number | null;
  /** Why not known; `not_seen`: no reading of the KvK lists them. Null when known, or with no KvK. */
  why: KillsWhy | "not_seen" | null;
}

export interface LeftList {
  rows: LeftRow[];
  /** The KvK the kills are from; null when no KvK's End has been taken. */
  kvk: { id: number; name: string; at: Date } | null;
  checkedTo: Date | null;
}

/** The recently-left rows with the newest KvK's kills gained. Two selects, and three for the KvK's result. */
export async function recentlyLeftRows(
  db: Db,
  {
    today,
    zone,
    paused,
    ownUnionId,
  }: { today: string; zone: string; paused: boolean; ownUnionId: number },
): Promise<LeftList> {
  const off = paused || !D173_FIGURES_ON;
  const [left, ended] = await Promise.all([
    recentlyLeft(db, today),
    endedScheduledEvents(db, KVK_AMONG),
  ]);
  const players = left.players.map((p) => ({ ...p, ours: p.left.unionId === ownUnionId }));
  const event = ended.find((e) => isKvkEvent({ name: e.name, at: e.eventAtUtc }, zone));
  if (!event) {
    const rows = players.map((p) => ({ ...p, kills: null, why: null }));
    return { rows, kvk: null, checkedTo: left.checkedTo };
  }
  const result = await killsReader(db, off)(event.id);
  const rows = players.map((p): LeftRow => {
    const member = result?.members.find((m) => m.uid === p.uid) ?? null;
    if (result && !member) return { ...p, kills: null, why: "not_seen" };
    const read = result && { member };
    return { ...p, kills: member?.gain ?? null, why: whyOf(read, off, event.several) };
  });
  return {
    rows,
    kvk: { id: event.id, name: event.name, at: event.eventAtUtc },
    checkedTo: left.checkedTo,
  };
}
