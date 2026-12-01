// Members → Recruit check, recent events (issue 974): what a player did in the last RECRUIT_EVENTS scheduled
// events whose End was taken (never a manual round, D28). Each event's kills gained, might change, tracker
// times and the turnout of the alliance the rule counts them in are lib/kills.ts's (D173, issue 920), read as
// the public player page reads them (`playerEventReads`); the alliance at the time comes from the event's own
// readings. Public fields only: kills, might, name and alliance. A value not known is null with its reason,
// never 0; not listed means "not seen", never "absent" (D75). Nothing ranks or labels the player. While the
// gains are paused (`kills-gained-paused`, D173 point 8) nothing is read and every figure is unknown.
import type { Db } from "../db";
import type { GainStatus } from "../kills";
import { D173_FIGURES_ON } from "../kills-switch";
import { endedScheduledEvents } from "../queries/events";
import { playerEventReads } from "../queries/history-gains";
import type { PlayerKills } from "../queries/kills";
import { trackerOf } from "./last-kvks";

/** How many scheduled events the check shows. */
export const RECRUIT_EVENTS = 6;

export interface RecruitAlliance {
  unionId: number;
  tag: string | null;
}

/** Why a seen player's kills gained are not known: paused; no Start-to-End range (several windows, D173 point
 * 6); no kills result for the event yet (`not_ready`, neutral: an End being read again, issue 974 panel); their
 * alliance not read at Start, at End or both; not in both lists; figures that give no one gain. */
export type KillsWhy = "paused" | "range" | "not_ready" | "not_read" | "lists" | "figures";

export interface RecentEvent {
  id: number;
  name: string;
  at: Date;
  /** Listed in this event's readings. False: not seen, which proves nothing about the player. */
  seen: boolean;
  /** The alliance the rule counts them in, else the one their reading lists; null when not seen. */
  alliance: RecruitAlliance | null;
  /** Their Start's alliance when it differs from `alliance` (they moved during the event); else null. */
  startAlliance: RecruitAlliance | null;
  /** Kills gained from Start to End; null when not known (`why`) or not seen. */
  kills: number | null;
  why: KillsWhy | null;
  /** Might change over the same two readings; null when not known. */
  might: number | null;
  /** The tracker times of those two readings, epoch ms; null when neither figure is known. */
  tracker: ReturnType<typeof trackerOf>;
  /** Their alliance's members who gained kills, of the members counted, as the event pages show it. */
  turnout: { gainers: number; counted: number } | null;
}

export interface RecentEvents {
  events: RecentEvent[];
  seen: number;
  /** Seen events whose kills gained are known. */
  known: number;
  /** Of those, the events with kills gained above 0. */
  gained: number;
  paused: boolean;
}

const FIGURES: ReadonlySet<GainStatus> = new Set([
  "two_lists",
  "unknown",
  "fell",
  "not_newer",
  "never",
]);

/** Why a gain is not known, from the player's kills read (null: no result for the range); null when known.
 * Shared with the recently-left list (issue 1033), which passes an event result's member. */
export function whyOf(
  read: Pick<PlayerKills, "member"> | null,
  paused: boolean,
  several: boolean,
): KillsWhy | null {
  if (paused) return "paused";
  if (!read) return several ? "range" : "not_ready";
  const m = read.member;
  if (!m) return "lists";
  if (m.gain !== null) return null;
  if (m.status === "not_read") return "not_read";
  return FIGURES.has(m.status) ? "figures" : "lists";
}

/** The alliance the rule counts them in, with its tag from the readings when the read has none. */
function allianceOf(read: PlayerKills | null, listed: RecruitAlliance | null | undefined) {
  const a = read?.alliance;
  if (!a) return listed ?? null;
  return { unionId: a.unionId, tag: a.tag ?? listed?.tag ?? null };
}

/** Their Start list's alliance, only when it is not the one they are counted in. */
function startOf(read: PlayerKills | null): RecruitAlliance | null {
  const [from, to] = [read?.startAlliance, read?.alliance];
  return from && to && from.unionId !== to.unionId
    ? { unionId: from.unionId, tag: from.tag }
    : null;
}

/** The member's figures over the event's Start and End, with those readings' tracker times. */
function figuresOf(read: PlayerKills | null) {
  const m = read?.member;
  const kills = m?.gain ?? null;
  const might = m?.might ?? null;
  const known = kills !== null || might !== null;
  const times = read?.times;
  return {
    kills,
    might,
    tracker: known && times ? trackerOf(times.fromAt, times.toAt) : null,
  };
}

/** Their alliance's turnout, as the event pages show it; none while its gain is unknown. */
function turnoutOf(read: PlayerKills | null): RecentEvent["turnout"] {
  const a = read?.alliance;
  return a && a.gain !== null && a.counted > 0 ? { gainers: a.gainers, counted: a.counted } : null;
}

/** One event's row from its kills read (null: none) and the alliance the event's readings list them in. */
export function recentEvent(
  event: { id: number; name: string; eventAtUtc: Date; several: boolean },
  read: PlayerKills | null,
  listed: RecruitAlliance | null | undefined,
  paused: boolean,
): RecentEvent {
  // `end` names a sample only while the End is being read again: no figure then.
  const own = read?.to === "end" ? read : null;
  const seen = listed !== undefined || Boolean(own?.member);
  return {
    id: event.id,
    name: event.name,
    at: event.eventAtUtc,
    seen,
    alliance: allianceOf(own, listed),
    startAlliance: startOf(own),
    ...figuresOf(own),
    why: seen ? whyOf(own, paused, event.several) : null,
    turnout: turnoutOf(own),
  };
}

/** The rows and the counts the headline says. */
export function recentOf(rows: RecentEvent[], paused: boolean): RecentEvents {
  const seen = rows.filter((r) => r.seen);
  const known = seen.filter((r) => r.kills !== null);
  return {
    events: rows,
    seen: seen.length,
    known: known.length,
    gained: known.filter((r) => (r.kills ?? 0) > 0).length,
    paused,
  };
}

/**
 * The last RECRUIT_EVENTS scheduled events, newest first. `listed`: the alliance each event's readings list the
 * player in, by event id (null: an alliance not known). One select, then at most four per event (none while
 * paused).
 */
export async function recentEvents(
  db: Db,
  uid: number,
  listed: ReadonlyMap<number, RecruitAlliance | null>,
  paused: boolean,
): Promise<RecentEvents> {
  const off = paused || !D173_FIGURES_ON;
  const list = await endedScheduledEvents(db, RECRUIT_EVENTS);
  const reads = await playerEventReads(
    db,
    list.map((e) => e.id),
    uid,
    off,
  );
  const rows = list.map((e) => recentEvent(e, reads.get(e.id) ?? null, listed.get(e.id), off));
  return recentOf(rows, off);
}
