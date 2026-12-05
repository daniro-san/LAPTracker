// Insights → KvK → Debrief (issue 872): the post-war meeting on one screen, from data already stored (0
// upstream calls). Officers only, behind requireWorkspace, for the workspace's own alliance (D71). The KvK is
// the newest public scheduled event of the last 4 weeks with a fresh Start and End;
// an Origin of the Curse week has no debrief (#806). Thanks: D173's kills gained from the Start to the End
// itself, the same result the Last KvKs strip reads (`killsReader`): the alliance's own totals, and its members
// with a known gain above 0 in name order, those who changed alliance marked and left out of the totals as on
// the public pages; nothing while the gains are paused, and an unknown total is never 0. Roll call:
// the ✓ marks of that KvK's Raid prep (D103, D137), in name order. Recovery: Insights' KvK cost and recovery for that KvK. Opponent: the matchup's Start to End (D152),
// sums only, while the `kvk-matchup` flag is on. Nobody is ranked, and nobody who gained nothing is named as
// a gainer (D75). Fighting in the mud (issue 1005, D163 amendment 2026-11-29): counts beside each thanked
// member's kills and per reading for the alliance, each reading with its members by name in name order (in the
// mud, fighting outside, fighting with no place: issue 1114), never a place; never on the card. Under each
// thanked member's mud line, where their city stood at the fight readings, by named area in a fixed order
// (near a turret, by the castle's wall, in the mud, outside it: `placeLine`, issue 1005, 2026-12-01).
// Context (issues 920, 924): each thanked member's might change beside their kills, the share the 5 biggest
// gains made, and when the kills came (`kvkWhen`), all from the same Start and End as the Thanks list.
// Where we fought (issue 941, D174): the side and server the owner set on /admin, never inferred.
// Last KvKs (issue 1031): this KvK and the ones before it, alliance-level only (`lastKvks`).
// The lead on Home and Insights (issue 912): this KvK's day and Thanks figures, the same D173 read, for
// `LEAD_DAYS` days (`kvkDebriefLead`).
import { KVK_EVENT_MIN } from "../../config/kvk-map";
import { TURNOUT_MIN_GAINERS } from "../compute";
import type { Db } from "../db";
import type { KvkLine } from "../event-image-kvk";
import { ownMembers, type KillsResult } from "../kills";
import type { MemberChange } from "../kvk";
import { eventMatchup, type EventMatchup } from "../queries/kvk";
import { recordFailure } from "../repo/auth-attempts";
import { eventReadings } from "../repo/event-readings";
import { foughtEvents, type Fought } from "../repo/events";
import { callsOfWeeks, newestMarks, type MarkRow } from "../repo/roll-call";
import {
  endOfDayReads,
  newestEndedEvent,
  recapKills,
  scheduledEventMight,
  type RecapMember,
  type RosterRead,
} from "../repo/workspace-rosters";
import { isKvkDay, type ScheduleConfig } from "../schedule";
import { raidOf } from "../shield-check";
import type { WorkspaceAccess } from "./access";
import { addDays, dayIn, mondayOf } from "./calendar-time";
import { KVK_EVENTS, kvkOf, type KvkEvent } from "./insights-kvk";
import { kvkSlots, type KvkSlots } from "./kvk-debrief-slots";
import { kvkWhen, type KvkWhenResult } from "./kvk-debrief-when";
import { kvkMudView, type MudLine, type MudReading, type MudWho } from "./kvk-mud";
import {
  killsReader,
  lastKvks,
  mightChange,
  ownRow,
  type KillsReader,
  type LastKvk,
} from "./last-kvks";
import { raidOpponentView, type RaidOpponentView } from "./raid-opponent";

/** The debrief is for a KvK of about the KvK card's month. */
const SINCE_MS = KVK_EVENTS * 7 * 86_400_000;
/** Daily updates read: from the day before that KvK to today, at most the month and a day or two. */
const READS = KVK_EVENTS * 7 + 2;

export type Named = { uid: number; name: string };

/** A Fighting in the mud reading as the debrief shows it: its counts, and the members behind them by name. */
export type DebriefMudReading = Omit<MudReading, "who"> & { who: Record<keyof MudWho, Named[]> };

export interface KvkDebrief {
  /** The KvK's server day. */
  day: string;
  /** The KvK's own time (`event_at_utc`), and the own alliance's Start tracker time in D173's result, epoch
   * ms (null: unknown): a Start read after the KvK began says so (issue 960, lib/late-start.ts). */
  at: Date;
  startAt: number | null;
  /** Where we fought, as the owner set it on /admin (D174); each part null until set. */
  fought: Fought;
  /** Members with a known D173 gain above 0, in name order (never a zero, a fall or an unknown), with their
   * gain, whether they changed alliance (`switched`: marked, and not in the totals), their might change from
   * Start to End (null when either might is unknown, D15) and their Fighting in the mud line (null: no data). */
  thanks: {
    uid: number;
    name: string;
    gain: number;
    switched: boolean;
    might: number | null;
    mud: MudLine | null;
  }[];
  /** D173's own-alliance figures: members with a known gain, those of them above 0, and their kills gained
   * together; all null when unknown or paused, never 0 in its place. */
  counted: number | null;
  gainers: number | null;
  gained: number | null;
  /** The kills the 5 biggest gains made up, a part of `gained`; null with fewer than
   * `TURNOUT_MIN_GAINERS` gainers, as the event page's turnout (the share is near 100 % by arithmetic). */
  top: number | null;
  /** When the kills came; null without the event's usable Start and End rows. */
  when: KvkWhenResult | null;
  /** The same kills by 15 minutes (issue 284); null without a split, or with sampling off. */
  slots: KvkSlots | null;
  /** That KvK's Raid prep ✓ marks by name, in name order; null with no Raid prep that week. */
  rollCall: { shield: Named[]; wall: Named[] } | null;
  /** The KvK's scheduled event, for the KvK map beside the debrief (issue 1088); null when not found. */
  eventId: number | null;
  /** Insights' cost and recovery of that KvK, without its per-member lists; null before a daily update. */
  recovery: KvkEvent | null;
  /** The matchup's Start to End, each side's sums; null with no opponent, before the End, or flag off. */
  opponent: KvkLine | null;
  /**
   * With no matchup: that KvK's raid opponent (issue 861, D165) and each side's Start→End of the raid; null
   * with none set, with Raid prep's check off, or while either side lacks a usable read.
   */
  raid: { tag: string; server: number; us: MemberChange; them: MemberChange } | null;
  /** This KvK and the ones before it, the newest first (issue 1031). */
  last: LastKvk[];
  /** Fighting in the mud per reading of the event: its counts and who is behind them, by name in name order
   * (issue 1114), never a place; null when the event is not found. */
  mud: {
    from: Date;
    to: Date;
    fights: number;
    readings: DebriefMudReading[];
  } | null;
}

/** At most this many card renders per workspace per hour: far above officers saving a card or two. */
export const CARD_RENDERS = 10;
const CARD_WINDOW_MS = 3_600_000;

/** Counts one card render of the workspace; false once it is past CARD_RENDERS this hour. */
export async function cardRenderAllowed(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
): Promise<boolean> {
  const tries = await recordFailure(
    db,
    `debrief-card:ws:${access.workspaceId}`,
    CARD_WINDOW_MS,
    now,
  );
  return tries <= CARD_RENDERS;
}

const byName = (a: string, b: string) => a.localeCompare(b);

type Recap = { before: RecapMember[]; after: RecapMember[] } | null | undefined;

/** D173's Thanks: the own alliance's totals, its Start's tracker time and its members with a known gain above 0,
 * in name order (D75: never a ranking), those who changed alliance marked. Nothing known without a result or an own figure. */
export function thanksOf(result: KillsResult | null, unionId: number) {
  const own = ownRow(result, unionId);
  if (!result || !own)
    return { thanks: [], counted: null, gainers: null, gained: null, top: null, startAt: null };
  const thanks = ownMembers(result, unionId)
    .members.filter((m) => (m.status === "counted" || m.status === "switched") && (m.gain ?? 0) > 0)
    .map((m) => ({
      uid: m.uid,
      name: m.name,
      gain: m.gain ?? 0,
      switched: m.status === "switched",
    }))
    .sort((a, b) => byName(a.name, b.name) || a.uid - b.uid);
  return {
    thanks,
    counted: own.counted,
    gainers: own.gainers,
    gained: own.gain,
    top: own.gainers >= TURNOUT_MIN_GAINERS ? own.top5 : null,
    startAt: own.fromAt,
  };
}

/** When the thanked members' kills came, from the event's readings, and the same kills by 15 minutes; only the
 * gains the total counts (not a member who changed alliance), so the parts add up to it. */
async function whenOf(
  db: Db,
  unionId: number,
  eventId: number | undefined,
  thanks: readonly { uid: number; gain: number; switched: boolean }[],
  at: Date,
  everyMin: number | undefined,
) {
  if (eventId === undefined) return { when: null, slots: null };
  const readings = await eventReadings(db, unionId, eventId);
  const counted = thanks.filter((p) => !p.switched);
  const close = new Date(at.getTime() + KVK_EVENT_MIN * 60_000);
  return {
    when: kvkWhen(readings, counted, at, close),
    slots: kvkSlots(readings, counted, at, close, everyMin),
  };
}

/** Public names (D22): the event's Start and End, else the newest daily update's. */
function namesOf(reads: readonly RosterRead[], recap: Recap): Map<number, string> {
  const names = new Map((reads.at(-1)?.members ?? []).map((m) => [m.uid, m.name]));
  for (const m of [...(recap?.before ?? []), ...(recap?.after ?? [])]) names.set(m.uid, m.name);
  return names;
}

/** Members by public name with their uid (for the debrief's map, issue 1088), in name order; a member with
 * no known name is left out. */
const named = (uids: readonly number[], names: ReadonlyMap<number, string>): Named[] =>
  uids
    .flatMap((uid) => {
      const name = names.get(uid);
      return name === undefined ? [] : [{ uid, name }];
    })
    .sort((a, b) => byName(a.name, b.name) || a.uid - b.uid);

/** The ✓ marks by name. */
const ticked = (marks: readonly MarkRow[], names: ReadonlyMap<number, string>) =>
  named(
    marks.filter((m) => m.mark === "yes").map((m) => m.uid),
    names,
  );

/** A mud reading's members by name (issue 1114). */
const mudNamed = ({ who, ...r }: MudReading, names: ReadonlyMap<number, string>) => ({
  ...r,
  who: {
    inMud: named(who.inMud, names),
    outside: named(who.outside, names),
    unknownPlace: named(who.unknownPlace, names),
  },
});

/** Each side's Start to End, once the End has run and both sides count an alliance. */
function opponentOf(m: EventMatchup | null): KvkLine | null {
  const us = m?.matchup.us.change;
  const them = m?.matchup.them.change;
  return m?.ended && us && them ? { server: m.server, us, them } : null;
}

/** Where we fought, as the event's row has it; blank without the row. */
const foughtOf = (row: Fought | undefined): Fought => ({
  side: row?.side ?? null,
  server: row?.server ?? null,
});

/** The raid opponent's tag and server and both sides' Start→End, once both sides have usable reads. */
function raidResultOf(view: RaidOpponentView | null): KvkDebrief["raid"] {
  const o = view?.opponent;
  const us = view?.result?.us.change;
  const them = view?.result?.them.change;
  return o && us && them ? { tag: o.tag, server: o.server, us, them } : null;
}

/** Fighting in the mud for the KvK's Start and End members (issue 1005). */
function mudOf(db: Db, access: WorkspaceAccess, eventId: number, recap: Recap, paused: boolean) {
  const uids = new Set([...(recap?.before ?? []), ...(recap?.after ?? [])].map((m) => m.uid));
  return kvkMudView(db, access.unionId, eventId, [...uids], paused);
}

/** That KvK's Raid prep: the week's Raid Shield roll call whose raid is that Saturday, and its marks. */
async function prepOf(db: Db, access: WorkspaceAccess, day: string, zone: string) {
  const calls = await callsOfWeeks(db, access.workspaceId, [mondayOf(day)]);
  const prep = calls.find(
    (c) => c.kind === "shield" && raidOf(c.day, { SERVER_TZ: zone }).saturday === day,
  );
  if (!prep) return null;
  const [shield, wall] = await Promise.all([
    newestMarks(db, [prep.id]),
    newestMarks(db, [prep.id], "wall"),
  ]);
  return { shield, wall };
}

/** The own alliance's newest KvK End read of the last 4 weeks and its server day; null for none or an Origin of the Curse. */
async function newestKvk(db: Db, access: WorkspaceAccess, now: Date, zone: string) {
  const at = await newestEndedEvent(db, access.unionId, new Date(now.getTime() - SINCE_MS));
  if (!at) return null;
  const day = dayIn(zone, at.getTime());
  return isKvkDay(day) ? { at, day } : null;
}

const idOf = (event: { id: number } | undefined) => event?.id ?? null;

/**
 * The newest KvK's might lost per member, the debrief's might change turned around (a gain is below zero),
 * for the caravan suggestions (issue 1059); only members with both mights. Null with no KvK, as the debrief.
 */
/** Home and Insights lead to the debrief for this many server days from its KvK's day (issue 912): the
 * Saturday after its End, then up to the Friday before the next Saturday. */
export const LEAD_DAYS = 7;

/** The debrief's KvK day and its Thanks figures, for the lead on Home and Insights. */
export type DebriefLead = Pick<KvkDebrief, "day" | "counted" | "gainers" | "gained">;

/**
 * The lead to the debrief (issue 912): the debrief's own KvK and its Thanks figures through the same
 * `killsReader` and `thanksOf` (D173, null while `paused` or unknown, never 0), while that KvK is less than
 * `LEAD_DAYS` server days old; null otherwise, or with no debrief.
 */
export async function kvkDebriefLead(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  { zone, paused }: { zone: string; paused: boolean },
): Promise<DebriefLead | null> {
  const kvk = await newestKvk(db, access, now, zone);
  if (!kvk || addDays(kvk.day, LEAD_DAYS) <= dayIn(zone, now.getTime())) return null;
  const event = (await foughtEvents(db, kvk.at, 1)).find(
    (e) => e.at.getTime() === kvk.at.getTime(),
  );
  const result = event ? await killsReader(db, paused)(event.id) : null;
  const { counted, gainers, gained } = thanksOf(result, access.unionId);
  return { day: kvk.day, counted, gainers, gained };
}

export async function kvkMightLost(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  zone: string,
): Promise<{ day: string; lost: Map<number, number> } | null> {
  const kvk = await newestKvk(db, access, now, zone);
  if (!kvk) return null;
  const events = await scheduledEventMight(db, access.unionId, kvk.at);
  const event = events.find((e) => e.at.getTime() === kvk.at.getTime());
  const lost = new Map<number, number>();
  for (const uid of event?.after.keys() ?? []) {
    const change = mightChange(event, uid);
    if (change !== null) lost.set(uid, -change);
  }
  return { day: kvk.day, lost };
}

/**
 * The debrief of the own alliance's newest KvK as of `now`; null with no KvK End read in the last 4 weeks, or
 * when that event is an Origin of the Curse. `matchup`: the `kvk-matchup` flag (D91), so the opponent shows only
 * where the event page shows it; `cfg`: the schedule, for the raid opponent's read times. `paused`: D173's
 * kills gains are paused (point 8). `everyMin`: the sample cadence (`SAMPLE_EVERY_MIN`), for the slots; 0 gives
 * none.
 */
export async function kvkDebriefView(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
  {
    cfg,
    matchup,
    paused = false,
    everyMin,
  }: { cfg: ScheduleConfig; matchup: boolean; paused?: boolean; everyMin?: number },
): Promise<KvkDebrief | null> {
  const zone = cfg.SERVER_TZ;
  const kvk = await newestKvk(db, access, now, zone);
  if (!kvk) return null;
  const { at, day } = kvk;
  const read: KillsReader = killsReader(db, paused);
  const [recap, events, reads, prep, [where], last] = await Promise.all([
    recapKills(db, access.unionId, at, new Date(at.getTime() + 1)),
    scheduledEventMight(db, access.unionId, at),
    endOfDayReads(db, access.unionId, READS),
    prepOf(db, access, day, zone),
    foughtEvents(db, at, 1),
    lastKvks(db, access.unionId, at, { zone, read }),
  ]);
  const event = events.find((e) => e.at.getTime() === at.getTime());
  const opponent = opponentOf(matchup && event ? await eventMatchup(db, event.id, paused) : null);
  const raidView = opponent ? null : await raidOpponentView(db, access, day, cfg, now, paused);
  const raid = raidResultOf(raidView);
  const names = namesOf(reads, recap);
  const mud = event ? await mudOf(db, access, event.id, recap, paused) : null;
  const thanks = thanksOf(event ? await read(event.id) : null, access.unionId);
  const { when, slots } = await whenOf(db, access.unionId, event?.id, thanks.thanks, at, everyMin);
  const recovery = kvkOf(events, reads, zone, new Set(), now).events.find((e) => e.day === day);
  return {
    day,
    at,
    fought: foughtOf(where),
    ...thanks,
    thanks: thanks.thanks.map((p) => ({
      ...p,
      might: mightChange(event, p.uid),
      mud: mud?.members.get(p.uid) ?? null,
    })),
    when,
    slots,
    rollCall: prep && { shield: ticked(prep.shield, names), wall: ticked(prep.wall, names) },
    eventId: idOf(event),
    recovery: recovery ? { ...recovery, people: [], help: [] } : null,
    opponent,
    raid,
    last,
    mud: mud && {
      from: mud.from,
      to: mud.to,
      fights: mud.fights,
      readings: mud.readings.map((r) => mudNamed(r, names)),
    },
  };
}
