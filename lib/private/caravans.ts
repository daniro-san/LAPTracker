// The Caravans view's suggestions (issues 300, 354, 1059): the workspace's own roster (newest roster for who
// is in the alliance; the end-of-day reads of the game week for daily quest points, D127, tech donated and
// Alliance Help coins, D76), the newest KvK's might lost (the debrief's read, `kvkMightLost`), each member's
// usual hours (`presenceOf`, issue 873, D163), the away notes and statuses of member facts (D80), and every
// caravan seat taken in the calendar (standby is not a seat). The figures stay in here and in the pure
// ranking: the page gets only names and reasons (D71, D76). Issue 1130 (D179): the members who asked for a
// role, from `caravanAskList`, add a reason to their suggestion and are listed per pick when they qualify.
import type { Db } from "../db";
import { caravanSeats } from "../repo/calendar";
import { endOfDayReads } from "../repo/workspace-rosters";
import type { WorkspaceAccess } from "./access";
import { pickableMembers } from "./calendar";
import type { Placed } from "./calendar-model";
import { addDays, weekdayIndex } from "./calendar-time";
import {
  askers,
  suggest,
  type Ask,
  type CaravanPick,
  type Role,
  type Suggestion,
} from "./caravan-suggest";
import { awayOn } from "./fact-fields";
import { kvkMightLost } from "./kvk-debrief";
import { factsOf } from "./member-facts";
import { gameWeek, WEEK_READS, weekDonations, weekQuestPoints, weekTotal } from "./member-week";
import { presenceOf } from "./presence";
import { usualAt } from "./usual-hours";

export type CaravanSuggestions = Record<CaravanPick, Suggestion[]> & {
  /** Per pick, the members who asked for it and qualify, not already suggested, oldest ask first. */
  asked: Record<CaravanPick, Ask[]>;
};

/** Per caravan week (`entry:week`), its suggestions for each seat and for standby; caravans only. */
export async function caravanSuggestions(
  db: Db,
  access: WorkspaceAccess,
  caravans: readonly Placed[],
  /** The server's zone (SERVER_TZ): an away note or a break counts from the day it was saved (D103). */
  zone: string,
  now: Date,
  /** The open asks, oldest first (`caravanAskList`). */
  asks: readonly Ask[] = [],
): Promise<Map<string, CaravanSuggestions>> {
  if (caravans.length === 0) return new Map();
  const [members, reads, facts, seats, kvk, times] = await Promise.all([
    pickableMembers(db, access),
    endOfDayReads(db, access.unionId, WEEK_READS),
    factsOf(db, access),
    caravanSeats(db, access.workspaceId),
    kvkMightLost(db, access, now, zone),
    presenceOf(db, access, now),
  ]);
  const roles: Role[] = seats.flatMap((s) => {
    const day = s.movedTo ?? addDays(s.week, weekdayIndex(s.planned));
    const key = `${s.entryId}:${s.week}`;
    return [s.coachUid, s.secondUid].flatMap((uid) => (uid === null ? [] : [{ uid, day, key }]));
  });
  // The game week of the newest read; a member it lists with nothing has 0, one it never lists is unknown.
  const week = gameWeek(reads.at(-1)?.day ?? "1970-01-01");
  const weekSum = (uid: number, field: "dailyTech" | "dailyHonor") => {
    const days = weekDonations(reads, week, uid, field);
    return weekTotal(days) ?? (days.includes("none") ? 0 : null);
  };
  const listed = (uid: number) =>
    reads.some((r) => week.includes(r.day) && r.members.some((m) => m.uid === uid));
  const known = members.map((m) => ({
    ...m,
    active: weekQuestPoints(reads, m.uid) ?? (listed(m.uid) ? 0 : null),
    tech: weekSum(m.uid, "dailyTech"),
    coins: weekSum(m.uid, "dailyHonor"),
    lost: kvk?.lost.get(m.uid) ?? null,
  }));
  const asked = new Map(asks.map((a) => [a.uid, a.role]));
  return new Map(
    caravans.map((p) => {
      const key = `${p.entry.id}:${p.week}`;
      const hour = Math.floor((p.minute ?? 0) / 60);
      const candidates = known.map((m) => ({
        ...m,
        away: awayOn(facts.get(m.uid), p.day, zone) !== null,
        usual: usualAt(times.get(m.uid) ?? [], hour, now, zone),
      }));
      const caravan = {
        key,
        day: p.day,
        seated: [p.row?.coachUid, p.row?.secondUid].filter((u): u is number => u != null),
        standby: (p.row?.standby ?? []).map((s) => s.uid),
        kvk: kvk?.day ?? null,
      };
      const of = (pick: CaravanPick) => suggest(candidates, roles, caravan, pick, asked);
      const suggested = { coach: of("coach"), second: of("second"), standby: of("standby") };
      const askedOf = (pick: CaravanPick) =>
        askers(candidates, roles, caravan, pick, asks, suggested[pick]);
      const picks: CaravanSuggestions = {
        ...suggested,
        asked: { coach: askedOf("coach"), second: askedOf("second"), standby: askedOf("standby") },
      };
      return [key, picks];
    }),
  );
}
