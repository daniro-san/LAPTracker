// A KvK plan's teams (issue 1053), pure: each lead gets a small team that reinforces them and moves with
// them. The desk suggests 2 to 4 people per lead whose top squads (`mainSquad`, issue 1032) are close to each
// other, whose usual hours hold the KvK's hour (`usualOf`, issue 873) and who are in no other team; officers
// accept, swap or clear. Leads are the officers' picks, or the people of the plan's rally role. People first
// (D75): close weight is how the desk groups people, never a label on them, and nothing here leaves the desk
// as a figure; a member with no squad reading is listed under "not grouped yet", and usual hours not known
// never keep anyone out. Desk only, own alliance (D163).
import type { KvkTeam } from "../schema";

export const TEAM_MIN = 2;
export const TEAM_MAX = 4;
/** In one suggested team, the weakest top squad is at least this share of the strongest. */
export const BAND = 0.8;
/** Teams in one plan. */
export const TEAMS_MAX = 20;

export interface TeamMember {
  uid: number;
  name: string;
  /** Away on the KvK's day (D103). */
  away: boolean;
  /** The top squad's power; null: no squad reading. */
  squad: number | null;
  /** Whether the KvK's hour is in their usual hours; null: not enough readings. */
  usual: boolean | null;
}

/** Whether every person is in one team at most, as a lead or a reinforcer. */
export function oneTeamEach(teams: readonly KvkTeam[]): boolean {
  const all = teams.flatMap((t) => [t.lead, ...t.uids]);
  return new Set(all).size === all.length;
}

/** The people in a team already, leads included. */
const inTeams = (teams: readonly KvkTeam[]) => new Set(teams.flatMap((t) => [t.lead, ...t.uids]));

/** The leads the desk proposes: the people of the roles named as the rally role is in any desk language. */
export function proposedLeads(
  roles: readonly { name: string; uids: readonly number[] }[],
  rallyNames: readonly string[],
): number[] {
  const rally = new Set(rallyNames.map((n) => n.trim().toLowerCase()));
  const uids = roles.filter((r) => rally.has(r.name.trim().toLowerCase())).flatMap((r) => r.uids);
  return [...new Set(uids)];
}

const heavierFirst = (a: TeamMember, b: TeamMember) =>
  (b.squad ?? -1) - (a.squad ?? -1) || a.name.localeCompare(b.name, "en") || a.uid - b.uid;

/**
 * The suggested reinforcers of each team that has none yet, by lead: neighbours in top squad power, so the
 * weakest of a team is at least BAND of its strongest; a lead with no suggestion is left out of the map.
 * Not suggested: members away, in a team already, with no squad reading, or whose usual hours do not hold
 * the KvK's hour.
 */
export function suggestTeams(
  members: readonly TeamMember[],
  teams: readonly KvkTeam[],
): Map<number, number[]> {
  const taken = inTeams(teams);
  const pool = members
    .filter((m) => !m.away && !taken.has(m.uid) && m.squad !== null && m.usual !== false)
    .sort(heavierFirst);
  const byUid = new Map(members.map((m) => [m.uid, m]));
  const open = teams
    .filter((t) => t.uids.length === 0)
    .map(
      (t) => byUid.get(t.lead) ?? { uid: t.lead, name: "", away: false, squad: null, usual: null },
    )
    .sort(heavierFirst);
  const size = Math.min(
    TEAM_MAX,
    Math.max(TEAM_MIN, Math.floor(pool.length / Math.max(1, open.length))),
  );
  const out = new Map<number, number[]>();
  let at = 0;
  for (const lead of open) {
    while (at < pool.length) {
      const top = (pool[at] as TeamMember).squad as number;
      const team = pool.slice(at, at + size).filter((m) => (m.squad as number) >= top * BAND);
      if (team.length >= TEAM_MIN) {
        out.set(
          lead.uid,
          team.map((m) => m.uid),
        );
        at += team.length;
        break;
      }
      at++;
    }
  }
  return out;
}

/** The members in no team and not away who have no squad reading: "not grouped yet", in name order. */
export function notGrouped(
  members: readonly TeamMember[],
  teams: readonly KvkTeam[],
): TeamMember[] {
  const taken = inTeams(teams);
  return members
    .filter((m) => !m.away && !taken.has(m.uid) && m.squad === null)
    .sort((a, b) => a.name.localeCompare(b.name, "en") || a.uid - b.uid);
}
