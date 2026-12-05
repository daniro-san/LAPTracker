// The war room (issue 1029, D187), PR 1: rooms and membership, on the desk; PR 3: the city split (each
// accepted alliance's own picks, war-room-cities.ts). The access rule: a room is shown only to officers of an
// alliance that has accepted it; an alliance invited and not yet in sees only the invite (who invited it and
// who is in). Every alliance in a room sees its pending invites, its open removal votes and every pick.
// Nothing of a member, place or centre is read here: only alliances, by their public tag and name. Rooms
// never go to logs, analytics, Discord, AI or a shared cache (D163 amendment 2026-12-05).
import { z } from "zod";

import type { Db } from "../db";
import { isOn } from "../flags";
import { allianceLabels, trackedAllianceIds, type AllianceLabel } from "../repo/alliances";
import { picksIn, setPick } from "../repo/war-room-picks";
import {
  accept,
  decline,
  invite,
  leave,
  roomOf,
  roomsOf,
  ROOM_CAP,
  startRoom,
  VOTE_MS,
  voteToRemove,
  votesNeeded,
  type Refusal,
  type RoomRow,
} from "../repo/war-rooms";
import type { BoardAccess, WorkspaceAccess } from "./access";
import { cityFlags, citySplit, isCity, type CityFlags, type PlannedCity } from "./war-room-cities";

/** A room id: `war_rooms.id` is a 4-byte serial. */
const room = z.number().int().positive().max(2_147_483_647);
const target = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
/** A city's coordinate; that it is one of the 86 cities is checked by `warRoomWrite`. */
const tile = z.number().int().min(1).max(1000);

/** The route's writes. */
export const warRoomInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), target, requestId: z.uuid() }).strict(),
  z.object({ action: z.literal("invite"), room, target }).strict(),
  z.object({ action: z.enum(["accept", "decline", "leave"]), room }).strict(),
  z.object({ action: z.literal("vote"), room, target }).strict(),
  z.object({ action: z.literal("pick"), room, x: tile, y: tile, on: z.boolean() }).strict(),
]);
export type WarRoomInput = z.infer<typeof warRoomInput>;

/** An alliance as a room shows it: its public tag and name, and whether it is the viewer's. */
export interface RoomAlliance extends AllianceLabel {
  unionId: number;
  own: boolean;
}

/** A room as the list shows it, to an alliance that has accepted it. */
export interface RoomCard {
  id: number;
  accepted: RoomAlliance[];
  /** Invited and not yet in, each with the alliance that invited it. */
  invited: (RoomAlliance & { by: RoomAlliance | null })[];
}

/** An open removal vote: its target, the ballots cast, the ballots it needs, and when it ends. */
export interface RoomVote {
  target: RoomAlliance;
  ballots: number;
  needed: number;
  mine: boolean;
  endsAt: Date;
}

export interface RoomView extends RoomCard {
  votes: RoomVote[];
  /** False with fewer than three accepted alliances: nobody can be removed (D187). */
  canVote: boolean;
  /** Places left under the cap of ROOM_CAP, accepted and invited together. */
  room: number;
  /** The tracked alliances that may still be invited. */
  choices: RoomAlliance[];
  /** The city split (D187 decision 6): every planned city, and the viewer's own alliance's flags. */
  cities: PlannedCity[];
  flags: CityFlags;
}

/** An invite to the viewer's alliance: who invited it, who is in, and who else is invited (D187: pending
 * invites are shown to all). */
export interface RoomInvite {
  id: number;
  by: RoomAlliance | null;
  accepted: RoomAlliance[];
  invited: RoomAlliance[];
}

export interface WarRoomList {
  rooms: RoomCard[];
  invites: RoomInvite[];
  /** The tracked alliances a new room may invite. */
  choices: RoomAlliance[];
}

type Labels = Map<number, AllianceLabel>;

const allianceOf = (labels: Labels, ownId: number, unionId: number): RoomAlliance => ({
  unionId,
  own: unionId === ownId,
  ...(labels.get(unionId) ?? { tag: null, name: null, badgeId: null }),
});

async function labelsOf(db: Db, rooms: RoomRow[], extra: number[] = []): Promise<Labels> {
  const ids = new Set(extra);
  // The inviter too: it may have left the room since, and is still named by its tag.
  for (const r of rooms)
    for (const a of r.alliances) {
      ids.add(a.unionId);
      if (a.invitedBy !== null) ids.add(a.invitedBy);
    }
  return allianceLabels(db, [...ids]);
}

function cardOf(r: RoomRow, labels: Labels, ownId: number): RoomCard {
  const at = (id: number) => allianceOf(labels, ownId, id);
  return {
    id: r.id,
    accepted: r.alliances.filter((a) => a.state === "accepted").map((a) => at(a.unionId)),
    invited: r.alliances
      .filter((a) => a.state === "invited")
      .map((a) => ({ ...at(a.unionId), by: a.invitedBy === null ? null : at(a.invitedBy) })),
  };
}

const stateIn = (r: RoomRow, unionId: number) =>
  r.alliances.find((a) => a.unionId === unionId)?.state ?? null;

/** The tracked alliances (D133) other than `except`, by tag. */
async function trackedChoices(db: Db, ownId: number, except: Set<number>) {
  const ids = (await trackedAllianceIds(db)).filter((id) => id !== ownId && !except.has(id));
  const labels = await allianceLabels(db, ids);
  return ids
    .map((id) => allianceOf(labels, ownId, id))
    .sort((a, b) => (a.tag ?? a.name ?? "").localeCompare(b.tag ?? b.name ?? "", "en"));
}

/** The viewer's rooms, the invites waiting for its officers, and whom a new room may invite. */
export async function warRoomList(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
): Promise<WarRoomList> {
  const own = access.unionId;
  const [rows, choices] = await Promise.all([
    roomsOf(db, own, now),
    trackedChoices(db, own, new Set()),
  ]);
  const labels = await labelsOf(db, rows);
  const isIn = rows.filter((r) => stateIn(r, own) === "accepted");
  const asked = rows.filter((r) => stateIn(r, own) === "invited");
  return {
    rooms: isIn.map((r) => cardOf(r, labels, own)),
    invites: asked.map((r) => {
      const card = cardOf(r, labels, own);
      const mine = card.invited.find((a) => a.own);
      return {
        id: r.id,
        by: mine?.by ?? null,
        accepted: card.accepted,
        invited: card.invited.filter((a) => !a.own),
      };
    }),
    choices,
  };
}

/** The room, when the viewer's alliance has accepted it; null for anyone else, as a room that does not
 * exist. Every read of one room goes through it. */
export async function acceptedRoom(
  db: Db,
  access: WorkspaceAccess,
  roomId: number,
  now: Date,
): Promise<RoomRow | null> {
  const r = await roomOf(db, roomId, now);
  // INVARIANT war-room.accepted-only: an invited, removed or never-invited alliance sees no room.
  return r && stateIn(r, access.unionId) === "accepted" ? r : null;
}

/** One room, for an alliance that has accepted it; null for anyone else, as a room that does not exist. */
export async function warRoomView(
  db: Db,
  access: WorkspaceAccess,
  roomId: number,
  now: Date,
): Promise<RoomView | null> {
  const own = access.unionId;
  const r = await acceptedRoom(db, access, roomId, now);
  if (!r) return null;
  const [labels, choices, picks] = await Promise.all([
    labelsOf(db, [r]),
    trackedChoices(db, own, new Set(r.alliances.map((a) => a.unionId))),
    picksIn(db, r.id),
  ]);
  const card = cardOf(r, labels, own);
  const needed = votesNeeded(card.accepted.length);
  const targets = [...new Set(r.ballots.map((b) => b.targetUnionId))];
  return {
    ...card,
    votes: targets.flatMap((t) => {
      const cast = r.ballots.filter((b) => b.targetUnionId === t);
      const opened = cast[0]?.openedAt;
      if (needed === null || !opened) return [];
      return [
        {
          target: allianceOf(labels, own, t),
          ballots: cast.length,
          needed,
          mine: cast.some((b) => b.unionId === own),
          endsAt: new Date(opened.getTime() + VOTE_MS),
        },
      ];
    }),
    canVote: needed !== null,
    room: Math.max(0, ROOM_CAP - r.alliances.length),
    choices: r.alliances.length >= ROOM_CAP ? [] : choices,
    cities: citySplit(picks, card.accepted),
    flags: cityFlags(picks.filter((p) => p.unionId === own)),
  };
}

export type WarRoomAnswer =
  { ok: true; room?: number; removed?: boolean } | { ok: false; code: Refusal | "invalid" };

/** Start a room with `target` invited, or invite it into a room: a tracked alliance, not the viewer's own. */
async function startOrInvite(
  db: Db,
  own: number,
  input: Extract<WarRoomInput, { action: "start" | "invite" }>,
  now: Date,
): Promise<WarRoomAnswer> {
  const tracked = await trackedAllianceIds(db);
  if (input.target === own || !tracked.includes(input.target))
    return { ok: false, code: "invalid" };
  if (input.action === "invite")
    return answerOf(await invite(db, input.room, own, input.target, now));
  const id = await startRoom(db, own, input.target, input.requestId, now);
  return id === null ? { ok: false, code: "invalid" } : { ok: true, room: id };
}

const answerOf = (r: "ok" | Refusal): WarRoomAnswer =>
  r === "ok" ? { ok: true } : { ok: false, code: r };

/** One write by the viewer's alliance. A city to plan must be one of the 86 (D187 decision 6). */
export async function warRoomWrite(
  db: Db,
  access: WorkspaceAccess,
  input: WarRoomInput,
  now: Date,
): Promise<WarRoomAnswer> {
  const own = access.unionId;
  if (input.action === "start" || input.action === "invite")
    return startOrInvite(db, own, input, now);
  if (input.action === "pick")
    return isCity(input)
      ? answerOf(await setPick(db, input.room, own, input, input.on, now))
      : { ok: false, code: "invalid" };
  if (input.action === "vote") {
    const voted = await voteToRemove(db, input.room, own, input.target, now);
    return typeof voted === "string" ? { ok: false, code: voted } : { ok: true, ...voted };
  }
  if (input.action === "accept") return answerOf(await accept(db, input.room, own, now));
  if (input.action === "decline") return answerOf(await decline(db, input.room, own));
  return answerOf(await leave(db, input.room, own, now));
}

/**
 * The members' board (D187 decision 4): for each room the alliance is in with at least one other accepted
 * alliance, those alliances' tags. Nothing else of the room. None while the `war-room` flag is off.
 */
export async function boardWarRooms(
  db: Db,
  access: BoardAccess,
  now: Date,
): Promise<RoomAlliance[][]> {
  if (!(await isOn("war-room"))) return [];
  const own = access.unionId;
  const rows = (await roomsOf(db, own, now)).filter((r) => stateIn(r, own) === "accepted");
  const labels = await labelsOf(db, rows);
  return rows
    .map((r) => cardOf(r, labels, own).accepted.filter((a) => !a.own))
    .filter((others) => others.length > 0);
}

/** An alliance in a line of text: its tag in brackets, else its name, else its id. */
export const allianceText = (a: RoomAlliance): string =>
  a.tag ? `[${a.tag}]` : (a.name ?? `#${a.unionId}`);

/** Alliances as one list in the desk's language ("[ABC], [DEF] and [GHI]"). */
export const alliancesText = (list: RoomAlliance[], language: string): string =>
  new Intl.ListFormat(language, { type: "conjunction" }).format(list.map(allianceText));

/** The cap of alliances in a room, accepted and invited together, for the pages' words. */
export const WAR_ROOM_CAP = ROOM_CAP;
