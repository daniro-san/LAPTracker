// A member's own page (issue 487, D142): the read behind /w/[slug]/board/me. It takes a MeAccess (the
// board's door and an approved link), so the uid is the link's and never the request's, and every read is
// of that one player of the workspace's own alliance (D71). A member no longer in the alliance's newest
// roster gets nothing past that check. Never read here: rankings, other members, officers' notes, facts,
// statuses or follow-ups, and x, y, online, last_online_at, joined_at and avatar_url. The member's own
// daily_tech, daily_honor and active (owner, 2026-11-21, D142) are returned to this page only: nothing
// here is logged, cached or sent anywhere. Their own last KvK (issues 793, 1035): their kills gained from
// D173's result for that event, of which only their own uid's figure is kept, and their own might at its
// Start and End, with the tracker times of those rows; no other member's figure is returned. The head (issue
// 914): the public player page's facts for their own uid, from their newest roster row, and its tracker time.
import type { Db } from "../db";
import type { GrowthRange } from "../growth-range";
import { playerEventKills } from "../queries/kills";
import { photosOf, type Photo } from "../queries/photo";
import { heroNames } from "../repo/hero-catalog";
import {
  mightBeforeEvents,
  ownDays,
  ownEventReads,
  ownMarks,
  ownSeats,
  ownTeam,
  type OwnDay,
  type OwnEventRead,
} from "../repo/me";
import { squadPairs } from "../repo/squads";
import { isKvkDay } from "../schedule";
import { asOfText } from "../tracker-time";
import type { MeAccess } from "./access";
import { deskAsOf, deskTimeWords } from "./as-of";
import { addDays, dayIn, mondayOf, zonedInstant } from "./calendar-time";
import { endOf } from "./calendar-words";
import type { WorkspaceDictionary, WorkspaceLanguage } from "./dictionary";
import { signed } from "./insights-format";
import { trackerLine, trackerOf } from "./last-kvks";
import {
  lastKvkLine,
  neededLines,
  recoveryLine,
  seriesOf,
  weekCard,
  PROGRESS_DAYS,
  type NeededLine,
  type OwnKvk,
  type Series,
} from "./me-parts";
import { cardFormats } from "./member-card";
import { daysFormats } from "./member-card-parts";
import type { DaysCard } from "./member-days";
import { squadsCardOf, type SquadsCard } from "./member-squads";

const DAY_MS = 86_400_000;

export type MeView =
  | { left: true; name: string }
  | {
      left: false;
      name: string;
      /** The page's head (issue 914): the link's own uid (for its photo), and the facts of their newest roster
       * row that lists them, compact; a fact not known is null. */
      head: {
        uid: number;
        might: string | null;
        kills: string | null;
        quests: string | null;
        /** "As of Nov 28, 14:01 ST": that row's tracker time. */
        asOf: string | null;
      };
      progress: {
        might: Series | null;
        kills: Series | null;
        kvk: string | null;
        /** Their own last KvK (issues 793, 1035): a thanks for kills gained, their figures and the tracker
         * times; null with no KvK. */
        last: { thanks: string | null; line: string; tracker: string | null } | null;
      };
      week: DaysCard | null;
      squads: SquadsCard;
      needed: NeededLine[];
    };

/** The member's own last KvK: D173's kills gained for their uid alone, from the Start to the End itself
 * (none for an event of several windows, D173 point 6, or while paused), and their might change. */
async function ownKvk(
  db: Db,
  uid: number,
  event: { eventId: number; at: Date; reads: readonly OwnEventRead[] },
  { zone, paused }: { zone: string; paused: boolean },
): Promise<{ kvk: OwnKvk; tracker: ReturnType<typeof trackerOf> }> {
  const edge = (phase: OwnEventRead["phase"]) =>
    event.reads.find((r) => r.phase === phase && !r.between && r.isFresh);
  const [start, end] = [edge("before"), edge("after")];
  const range = { from: "start", to: "end" };
  const read = paused ? null : await playerEventKills(db, event.eventId, uid, range);
  return {
    kvk: {
      day: dayIn(zone, event.at.getTime()),
      kills: read?.to === "end" ? (read.member?.gain ?? null) : null,
      might: mightOf(start, end),
    },
    tracker: trackerOf(start?.trackerAt ?? null, end?.trackerAt ?? null),
  };
}

/** End − Start might; null when either is unknown (D15). */
function mightOf(start: OwnEventRead | undefined, end: OwnEventRead | undefined): number | null {
  const [was, now] = [start?.totalPower, end?.totalPower];
  return was == null || now == null ? null : now - was;
}

/** The head's facts from the newest roster row that lists the member, and that row's tracker time. */
function headOf(
  me: MeAccess,
  row: OwnDay | undefined,
  compact: (n: number) => string,
  at: { language: WorkspaceLanguage; zone: string; t: WorkspaceDictionary },
): Extract<MeView, { left: false }>["head"] {
  const known = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? compact(n) : null);
  const words = deskTimeWords(at.language, at.zone);
  return {
    // INVARIANT me.link-approved: the link's uid, never a request's or a roster's.
    uid: me.uid,
    might: known(row?.power),
    kills: known(row?.kills),
    quests: known(row?.daily?.active),
    asOf: row?.at ? asOfText({ at: row.at }, words, deskAsOf(at.t)) : null,
  };
}

/** The member's own page in `language`; `today` is the server day. */
export async function meView(
  db: Db,
  me: MeAccess,
  at: {
    now: Date;
    zone: string;
    /** The KvK's End read, "16:15" (SNAPSHOT_AFTER), when its Raid prep line is "Ended". */
    endRead: string;
    language: WorkspaceLanguage;
    t: WorkspaceDictionary;
    /** D173's kills gains are paused (point 8): their kills gained is not known. */
    paused: boolean;
    /** The chart's days (the public growth card's 7, 30 or 90). */
    range: GrowthRange;
  },
): Promise<MeView> {
  const { now, zone, t } = at;
  const today = dayIn(zone, now.getTime());
  const week = mondayOf(today);
  const days = await ownDays(db, me.unionId, me.uid, addDays(week, -7));
  const newest = days.at(-1);
  const name = days.findLast((d) => d.name !== null)?.name ?? "";
  // INVARIANT me.left-closes: a member the newest roster does not list sees nothing more.
  if (newest && !newest.listed) return { left: true, name };
  const since = new Date(now.getTime() - PROGRESS_DAYS * DAY_MS);
  // KvKs only: never an Origin of the Curse (#806).
  const isKvk = (at: Date) => isKvkDay(dayIn(zone, at.getTime()));
  const [starts, event, pairs, heroes, team, seats, marks] = await Promise.all([
    mightBeforeEvents(db, me.unionId, me.uid, since, now),
    ownEventReads(db, me.unionId, me.uid, since, now, isKvk),
    squadPairs(db, me.unionId, me.uid),
    heroNames(db),
    ownTeam(db, me.workspaceId, me.uid, week),
    ownSeats(db, me.workspaceId, me.uid, week),
    ownMarks(db, me.workspaceId, me.uid, { from: today }),
  ]);
  const f = cardFormats(at.language, zone, now);
  const d = daysFormats(t, f);
  // "Before KvK": the newest KvK's Start.
  const start = starts.find((s) => isKvk(s.at));
  const kvk = start ? { day: dayIn(zone, start.at.getTime()), power: start.power } : null;
  const own = event && (await ownKvk(db, me.uid, event, { zone, paused: at.paused }));
  const last = own && {
    ...lastKvkLine(own.kvk, t, {
      date: d.date,
      compact: f.compact,
      signed: (n) => signed(n, at.language),
    }),
    tracker: trackerLine(own.tracker, t, at.language, zone),
  };
  return {
    left: false,
    name,
    head: headOf(
      me,
      days.findLast((r) => r.listed),
      f.compact,
      at,
    ),
    progress: {
      might: seriesOf(days, "power", t, d, at.range),
      kills: seriesOf(days, "kills", t, d, at.range),
      kvk: recoveryLine(days, kvk, t, d.date),
      last,
    },
    week: weekCard(days, today, t, d),
    squads: { ...squadsCardOf(pairs, heroes, t, f), none: t["me.squads.none"] },
    // An event with no time of its own starts and ends with its day, so it is only ever "Ended"; a Raid
    // prep starts with its KvK instead (`neededLines`).
    needed: neededLines(
      { team, seats, marks },
      week,
      t,
      d.date,
      (kind, day, minute) => {
        const end = endOf(kind, day, minute, zone, at.endRead);
        return { at: minute === null ? end : zonedInstant(day, minute, zone), end };
      },
      { now: now.getTime(), zone },
    ),
  };
}

const NO_PHOTO: Photo = { hasAvatar: false, frameId: null };

/** The member's own photo and frame as the public pages show them (/img/avatar/[uid], D22): booleans and a
 * frame id for the link's uid only, never a URL. Apart from `meView`, whose answer names no avatar. */
export async function ownPhoto(db: Db, me: MeAccess): Promise<Photo> {
  return (await photosOf(db, [me.uid])).get(me.uid) ?? NO_PHOTO;
}
