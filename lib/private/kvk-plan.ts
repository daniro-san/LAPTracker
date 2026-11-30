// A KvK calendar entry's plan (issue 790, D161): the read behind its page, the officers' save and "Make the
// message". Only the workspace's own alliance (D71): its newest roster, by uid and public name, and its
// away notes to leave out the members away that day (D103). A save names the `rev` it started from; a
// newer save by another officer refuses it (409). The message is a new notice draft made from the saved
// plan, so the notice flow does the languages, the copy and Discord (D81, D102, D113). No private roster
// field, away note or uid is in it. Issue 1032: under each name, the member's top squad's power (newest
// stored squads) and whether the KvK's hour is in their usual hours (`usualOf`, issue 873), desk only; the
// list stays in name order and is never a score (D75). Issue 1030: the Opponent line (`kvkOpponent`).
// Issue 1053: the plan's teams, a lead and up to TEAM_MAX reinforcers each, one team per person at most;
// the message names them, never a figure.
import { z } from "zod";

import type { Db } from "../db";
import { findEntry } from "../repo/calendar";
import { findKvkPlan, setPlanNotice, writeKvkPlan } from "../repo/kvk-plans";
import { noticeInWorkspace } from "../repo/notices";
import { latestSquadSightings } from "../repo/squads";
import type { KvkRole, KvkTeam } from "../schema";
import { mainSquad } from "../squads";
import type { WorkspaceAccess } from "./access";
import type { Placed } from "./calendar-model";
import { isDay, mondayOf } from "./calendar-time";
import { calendarDates, stOf } from "./calendar-words";
import type { WorkspaceDictionary, WorkspaceLanguage } from "./dictionary";
import { awayOn } from "./fact-fields";
import { featureOn } from "./features";
import { asksOf, kvkAnswerInput } from "./kvk-claims";
import { kvkOpponent, type OpponentView } from "./kvk-opponent";
import { NOTE_MAX, PEOPLE_MAX, planMessage, ROLE_MAX, ROLE_NAME_MAX } from "./kvk-plan-message";
import { oneTeamEach, TEAM_MAX, TEAMS_MAX } from "./kvk-teams";
import { factsOf } from "./member-facts";
import { saveNotice } from "./notices";
import { presenceOf } from "./presence";
import { placedOf, rosterOf } from "./roll-call";
import { usualAt } from "./usual-hours";

const id = z.number().int().positive();
const MONDAY = z.string().refine((d) => isDay(d) && mondayOf(d) === d);
const role = z
  .object({
    name: z.string().trim().min(1).max(ROLE_NAME_MAX),
    uids: z
      .array(id)
      .max(PEOPLE_MAX)
      .refine((u) => new Set(u).size === u.length),
  })
  .strict();
const team = z.object({ lead: id, uids: z.array(id).max(TEAM_MAX) }).strict();

/** The page's writes: save the roles and the note over version `rev`, or make the message. */
export const kvkPlanInput = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("save"),
      entry: id,
      rev: z.number().int().min(0),
      roles: z
        .array(role)
        .max(ROLE_MAX)
        .refine((rs) => rs.reduce((n, r) => n + r.uids.length, 0) <= PEOPLE_MAX),
      note: z.string().trim().max(NOTE_MAX),
      /** Issue 1053; left out, the stored teams stay as they are. */
      teams: z.array(team).max(TEAMS_MAX).refine(oneTeamEach).optional(),
    })
    .strict(),
  z.object({ action: z.literal("message"), entry: id, week: MONDAY, requestId: z.uuid() }).strict(),
  // Issue 831: Confirm or Decline a member's "I'm in".
  kvkAnswerInput,
]);
export type KvkPlanInput = z.infer<typeof kvkPlanInput>;

export interface KvkPlanView {
  placed: Placed;
  /** The saved roles, members still on the roster only; null before the first save (the page suggests). */
  roles: KvkRole[] | null;
  note: string;
  /** The saved teams (issue 1053), members still on the roster only; a lead who left takes the team along. */
  teams: KvkTeam[];
  rev: number;
  /**
   * The newest roster in name order, public name only; `away` on the KvK's day (D103). Issue 1032: `squad`,
   * the top squad's power (null: not known); `usual`, whether the KvK's hour is in their usual hours (null:
   * not enough readings).
   */
  members: {
    uid: number;
    name: string;
    away: boolean;
    squad: number | null;
    usual: boolean | null;
  }[];
  /** Whether the Squads switch is on (D126): off, the picker shows no squad line. */
  squadsOn: boolean;
  /** The opponent saved for this KvK (issue 1030), or null. */
  opponent: OpponentView | null;
  /** The last notice made from the plan, while it is not deleted. */
  noticeId: number | null;
  /** Members' "I'm in" not answered yet (issue 831), by public name: roles still in the plan only. */
  asks: { role: string; uid: number; name: string }[];
}

/** The KvK of this entry in this week, or null. */
async function kvkOf(db: Db, access: WorkspaceAccess, entry: number, week: string) {
  const placed = await placedOf(db, access, entry, week);
  return placed?.entry.kind === "kvk" ? placed : null;
}

const names = async (db: Db, access: WorkspaceAccess) =>
  new Map((await rosterOf(db, access)).map((m) => [m.uid, m.name]));

/** The teams with only the people on the roster: a team whose lead left is gone. */
const teamsOn = (row: { teams: KvkTeam[] } | null, onRoster: ReadonlySet<number>): KvkTeam[] =>
  (row?.teams ?? [])
    .filter((t) => onRoster.has(t.lead))
    .map((t) => ({ lead: t.lead, uids: t.uids.filter((u) => onRoster.has(u)) }));

/** Each member's top squad's power from the newest stored squads of the own alliance. */
async function topSquads(db: Db, access: WorkspaceAccess): Promise<Map<number, number>> {
  const byUid = new Map<number, { squad: number; power: number }[]>();
  for (const s of await latestSquadSightings(db, access.unionId))
    byUid.set(s.uid, [...(byUid.get(s.uid) ?? []), s]);
  const top = new Map<number, number>();
  for (const [uid, squads] of byUid) {
    const main = mainSquad(squads);
    if (main) top.set(uid, main.power);
  }
  return top;
}

/** The page's view, or null when the entry is not a KvK of this workspace in that week. */
export async function kvkPlanView(
  db: Db,
  access: WorkspaceAccess,
  entry: number,
  week: string,
  zone: string,
  now: Date,
): Promise<KvkPlanView | null> {
  const placed = await kvkOf(db, access, entry, week);
  if (!placed) return null;
  const squadsOn = featureOn(access, "squads");
  const [roster, facts, row, squads, times, opponent] = await Promise.all([
    rosterOf(db, access),
    factsOf(db, access),
    findKvkPlan(db, access.workspaceId, entry),
    squadsOn ? topSquads(db, access) : new Map<number, number>(),
    presenceOf(db, access, now),
    kvkOpponent(db, access, placed.day, zone),
  ]);
  const hour = Math.floor((placed.minute ?? 0) / 60);
  const onRoster = new Set(roster.map((m) => m.uid));
  const noticeId =
    row?.noticeId != null && (await noticeInWorkspace(db, access.workspaceId, row.noticeId))
      ? row.noticeId
      : null;
  const roles =
    row && row.roles.map((r) => ({ ...r, uids: r.uids.filter((u) => onRoster.has(u)) }));
  const byUid = new Map(roster.map((m) => [m.uid, m.name]));
  return {
    placed,
    roles,
    note: row?.note ?? "",
    teams: teamsOn(row, onRoster),
    rev: row?.rev ?? 0,
    members: roster
      .map((m) => ({
        uid: m.uid,
        name: m.name,
        away: awayOn(facts.get(m.uid), placed.day, zone) !== null,
        squad: squads.get(m.uid) ?? null,
        usual: usualAt(times.get(m.uid) ?? [], hour, now, zone),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "en") || a.uid - b.uid),
    noticeId,
    asks: await asksOf(db, access, entry, roles, byUid),
    squadsOn,
    opponent,
  };
}

export type SaveResult =
  { ok: true; rev: number } | { ok: false; code: "not_found" | "invalid" | "stale" };

/** Saves the officer's roles and note over version `rev`; every uid must be on the newest roster. */
export async function saveKvkPlan(
  db: Db,
  access: WorkspaceAccess,
  input: Extract<KvkPlanInput, { action: "save" }>,
  now: Date,
): Promise<SaveResult> {
  const entry = await findEntry(db, access.workspaceId, input.entry);
  if (entry?.kind !== "kvk") return { ok: false, code: "not_found" };
  const roster = await names(db, access);
  const people = [
    ...input.roles.flatMap((r) => r.uids),
    ...(input.teams ?? []).flatMap((t) => [t.lead, ...t.uids]),
  ];
  if (people.some((u) => !roster.has(u))) return { ok: false, code: "invalid" };
  const key = { workspaceId: access.workspaceId, entryId: input.entry };
  const plan = { roles: input.roles, note: input.note, ...(input.teams && { teams: input.teams }) };
  const row = await writeKvkPlan(db, key, input.rev, plan, access.user.id, now);
  return row ? { ok: true, rev: row.rev } : { ok: false, code: "stale" };
}

export type MessageResult = { ok: true; id: number } | { ok: false; code: "not_found" };

/**
 * Makes a new notice draft from the saved plan, in the officer's language, once per request id (D100): the
 * KvK's server day and time, each role with people in it by public name, each team with people in it, and
 * the note.
 */
export async function makeKvkMessage(
  db: Db,
  access: WorkspaceAccess,
  input: Extract<KvkPlanInput, { action: "message" }>,
  now: Date,
  words: { t: WorkspaceDictionary; language: WorkspaceLanguage },
): Promise<MessageResult> {
  const placed = await kvkOf(db, access, input.entry, input.week);
  if (!placed) return { ok: false, code: "not_found" };
  const [row, roster] = await Promise.all([
    findKvkPlan(db, access.workspaceId, input.entry),
    names(db, access),
  ]);
  const { t, language } = words;
  const roles = (row?.roles ?? []).map((r) => ({
    name: r.name,
    names: r.uids.flatMap((u) => roster.get(u) ?? []),
  }));
  const when = {
    day: calendarDates(language).short(placed.day),
    time: stOf("kvk", placed.minute ?? 0, t),
  };
  const teams = teamsOn(row, new Set(roster.keys())).map((team) => ({
    lead: roster.get(team.lead) as string,
    names: team.uids.flatMap((u) => roster.get(u) ?? []),
  }));
  const message = planMessage(t, when, roles, row?.note ?? "", teams);
  const changes = [
    { field: "title" as const, value: message.title, version: 0 },
    { field: language, value: message.text, version: 0 },
  ];
  const saved = await saveNotice(db, access, null, changes, now, input.requestId);
  if (!saved.ok) throw new Error(`kvk_plan_notice_${saved.reason}`);
  if (row) await setPlanNotice(db, access.workspaceId, input.entry, saved.id);
  return { ok: true, id: saved.id };
}
