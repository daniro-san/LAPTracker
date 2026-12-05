// The war room's membership (issue 1029, D187 decision 2): rooms of alliances, invites, accepting, leaving
// and removal by a majority vote. Each write runs in one transaction that locks the room's row first, so the
// cap, the vote count and the last alliance leaving are decided on rows nobody else is changing.
// - The cap: at most ROOM_CAP alliances, accepted and invited together.
// - A removal vote: only accepted alliances other than the target vote; it passes with more than half of
//   them; it ends VOTE_MS after it was opened; with fewer than three accepted alliances nobody can be
//   removed. A ballot goes when its voter or its target leaves (the foreign keys), and the count is checked
//   again after every change of the accepted alliances.
// - The room's last change (`changed_at`): an alliance accepting, leaving or being removed; an invite, a
//   decline or a vote is not one. The daily job deletes a room ROOM_KEEP_MS after it, and a room goes as soon
//   as its last accepted alliance leaves.
// Rows name alliances only, never a person, member or place.
import { and, asc, eq, gt, inArray, lte, sql } from "drizzle-orm";

import type { Db } from "../db";
import { warRoomAlliances, warRooms, warRoomVotes, type WarRoomState } from "../schema-war-room";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Q = Db | Tx;

const DAY_MS = 86_400_000;
/** D187: a room holds at most 10 alliances, accepted alliances and pending invites together. */
export const ROOM_CAP = 10;
/** D187: a removal vote ends 7 days after it was opened. */
export const VOTE_MS = 7 * DAY_MS;
/** D187 (the D163 amendment's "Kept for"): a room is deleted 30 days after its last change. */
export const ROOM_KEEP_MS = 30 * DAY_MS;

/**
 * The ballots a removal needs when `accepted` alliances have accepted (the target among them): more than
 * half of the others. Null with fewer than three: the one other voter would be a creator in all but name.
 */
export function votesNeeded(accepted: number): number | null {
  return accepted < 3 ? null : Math.floor((accepted - 1) / 2) + 1;
}

export interface RoomAlliance {
  unionId: number;
  state: WarRoomState;
  invitedBy: number | null;
  invitedAt: Date;
}

export interface RoomBallot {
  targetUnionId: number;
  unionId: number;
  openedAt: Date;
}

export interface RoomRow {
  id: number;
  alliances: RoomAlliance[];
  /** The ballots of votes still open at the read's `now`. */
  ballots: RoomBallot[];
}

const allianceColumns = {
  roomId: warRoomAlliances.roomId,
  unionId: warRoomAlliances.unionId,
  state: warRoomAlliances.state,
  invitedBy: warRoomAlliances.invitedBy,
  invitedAt: warRoomAlliances.invitedAt,
};

/** A vote still open at `now`. */
const open = (now: Date) => gt(warRoomVotes.openedAt, new Date(now.getTime() - VOTE_MS));

async function roomsByIds(db: Q, ids: number[], now: Date): Promise<RoomRow[]> {
  if (ids.length === 0) return [];
  const [alliances, ballots] = await Promise.all([
    db
      .select(allianceColumns)
      .from(warRoomAlliances)
      .where(inArray(warRoomAlliances.roomId, ids))
      .orderBy(asc(warRoomAlliances.invitedAt), asc(warRoomAlliances.unionId)),
    db
      .select({
        roomId: warRoomVotes.roomId,
        targetUnionId: warRoomVotes.targetUnionId,
        unionId: warRoomVotes.unionId,
        openedAt: warRoomVotes.openedAt,
      })
      .from(warRoomVotes)
      .where(and(inArray(warRoomVotes.roomId, ids), open(now))),
  ]);
  return ids.map((id) => ({
    id,
    alliances: alliances.filter((a) => a.roomId === id).map(({ roomId: _, ...a }) => a),
    ballots: ballots.filter((b) => b.roomId === id).map(({ roomId: _, ...b }) => b),
  }));
}

/** Every room the alliance is invited to or in, oldest first. */
export async function roomsOf(db: Db, unionId: number, now: Date): Promise<RoomRow[]> {
  const own = await db
    .select({ roomId: warRoomAlliances.roomId })
    .from(warRoomAlliances)
    .where(eq(warRoomAlliances.unionId, unionId))
    .orderBy(asc(warRoomAlliances.roomId));
  return roomsByIds(
    db,
    own.map((r) => r.roomId),
    now,
  );
}

/** One room, or null when there is none. */
export async function roomOf(db: Db, roomId: number, now: Date): Promise<RoomRow | null> {
  const [room] = await roomsByIds(db, [roomId], now);
  return room && room.alliances.length > 0 ? room : null;
}

/** Locks the room's row; false when there is no such room. */
async function lock(tx: Tx, roomId: number): Promise<boolean> {
  const [row] = await tx
    .select({ id: warRooms.id })
    .from(warRooms)
    .where(eq(warRooms.id, roomId))
    .for("update");
  return row !== undefined;
}

async function stateOf(tx: Tx, roomId: number, unionId: number): Promise<WarRoomState | null> {
  const [row] = await tx
    .select({ state: warRoomAlliances.state })
    .from(warRoomAlliances)
    .where(and(eq(warRoomAlliances.roomId, roomId), eq(warRoomAlliances.unionId, unionId)));
  return row?.state ?? null;
}

const changed = (tx: Tx, roomId: number, now: Date) =>
  tx.update(warRooms).set({ changedAt: now }).where(eq(warRooms.id, roomId));

const dropRow = (tx: Tx, roomId: number, unionId: number) =>
  tx
    .delete(warRoomAlliances)
    .where(and(eq(warRoomAlliances.roomId, roomId), eq(warRoomAlliances.unionId, unionId)));

/**
 * After the accepted alliances changed: every open vote that now has its majority removes its target, again
 * until none has; the room is deleted when no accepted alliance is left. A change (D187).
 */
async function settle(tx: Tx, roomId: number, now: Date): Promise<void> {
  await changed(tx, roomId, now);
  for (;;) {
    const [room] = await roomsByIds(tx, [roomId], now);
    const accepted = (room?.alliances ?? []).filter((a) => a.state === "accepted");
    if (accepted.length === 0) {
      await tx.delete(warRooms).where(eq(warRooms.id, roomId));
      return;
    }
    const needed = votesNeeded(accepted.length);
    if (needed === null) return;
    const out = accepted.find(
      (a) => (room?.ballots ?? []).filter((b) => b.targetUnionId === a.unionId).length >= needed,
    );
    if (!out) return;
    await dropRow(tx, roomId, out.unionId);
  }
}

export type Refusal = "not_found" | "full" | "taken" | "two";

/** Invites `target` into a locked room, as `by`; a refusal when the room is full or it is already there. */
async function addInvite(
  tx: Tx,
  roomId: number,
  by: number,
  target: number,
  now: Date,
): Promise<"ok" | "full" | "taken"> {
  const rows = await tx
    .select({ unionId: warRoomAlliances.unionId })
    .from(warRoomAlliances)
    .where(eq(warRoomAlliances.roomId, roomId));
  if (rows.some((r) => r.unionId === target)) return "taken";
  if (rows.length >= ROOM_CAP) return "full";
  await tx
    .insert(warRoomAlliances)
    .values({ roomId, unionId: target, state: "invited", invitedBy: by, invitedAt: now });
  return "ok";
}

/**
 * A new room of `unionId`, accepted, with `target` invited; the same room's id for a repeat of `requestId`
 * by the same alliance (D100). Null when the request id is another alliance's.
 */
export async function startRoom(
  db: Db,
  unionId: number,
  target: number,
  requestId: string,
  now: Date,
): Promise<number | null> {
  return db.transaction(async (tx) => {
    const [made] = await tx
      .insert(warRooms)
      .values({ requestId, createdAt: now, changedAt: now })
      .onConflictDoNothing()
      .returning({ id: warRooms.id });
    if (!made) {
      const [again] = await tx
        .select({ id: warRooms.id })
        .from(warRooms)
        .innerJoin(warRoomAlliances, eq(warRoomAlliances.roomId, warRooms.id))
        .where(and(eq(warRooms.requestId, requestId), eq(warRoomAlliances.unionId, unionId)));
      return again?.id ?? null;
    }
    await tx.insert(warRoomAlliances).values({
      roomId: made.id,
      unionId,
      state: "accepted",
      invitedBy: null,
      invitedAt: now,
      acceptedAt: now,
    });
    await addInvite(tx, made.id, unionId, target, now);
    return made.id;
  });
}

/** `by`, accepted in the room, invites `target`. */
export function invite(
  db: Db,
  roomId: number,
  by: number,
  target: number,
  now: Date,
): Promise<"ok" | Refusal> {
  return db.transaction(async (tx) => {
    if (!(await lock(tx, roomId)) || (await stateOf(tx, roomId, by)) !== "accepted")
      return "not_found";
    return addInvite(tx, roomId, by, target, now);
  });
}

/** The invited alliance accepts: it is in. A change. */
export function accept(db: Db, roomId: number, unionId: number, now: Date) {
  return db.transaction(async (tx): Promise<"ok" | Refusal> => {
    if (!(await lock(tx, roomId)) || (await stateOf(tx, roomId, unionId)) !== "invited")
      return "not_found";
    await tx
      .update(warRoomAlliances)
      .set({ state: "accepted", acceptedAt: now })
      .where(and(eq(warRoomAlliances.roomId, roomId), eq(warRoomAlliances.unionId, unionId)));
    await settle(tx, roomId, now);
    return "ok";
  });
}

/** The invited alliance declines: its invite goes. Not a change. */
export function decline(db: Db, roomId: number, unionId: number) {
  return db.transaction(async (tx): Promise<"ok" | Refusal> => {
    if (!(await lock(tx, roomId)) || (await stateOf(tx, roomId, unionId)) !== "invited")
      return "not_found";
    await dropRow(tx, roomId, unionId);
    return "ok";
  });
}

/** An accepted alliance leaves the locked room at once, with its ballots and the votes on it. */
async function leaveLocked(tx: Tx, roomId: number, unionId: number, now: Date) {
  await dropRow(tx, roomId, unionId);
  await settle(tx, roomId, now);
}

/** The alliance leaves the room at once. */
export function leave(db: Db, roomId: number, unionId: number, now: Date) {
  return db.transaction(async (tx): Promise<"ok" | Refusal> => {
    if (!(await lock(tx, roomId)) || (await stateOf(tx, roomId, unionId)) !== "accepted")
      return "not_found";
    await leaveLocked(tx, roomId, unionId, now);
    return "ok";
  });
}

/**
 * `voter` votes to remove `target`, both accepted. A vote past its 7 days is cleared first, so this ballot
 * opens a new one. Whether the target was removed by it.
 */
export function voteToRemove(db: Db, roomId: number, voter: number, target: number, now: Date) {
  return db.transaction(async (tx): Promise<{ removed: boolean } | Refusal> => {
    if (voter === target || !(await lock(tx, roomId))) return "not_found";
    const [mine, theirs] = await Promise.all([
      stateOf(tx, roomId, voter),
      stateOf(tx, roomId, target),
    ]);
    if (mine !== "accepted" || theirs !== "accepted") return "not_found";
    const [{ n } = { n: 0 }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(warRoomAlliances)
      .where(and(eq(warRoomAlliances.roomId, roomId), eq(warRoomAlliances.state, "accepted")));
    if (votesNeeded(n) === null) return "two";
    const onTarget = and(eq(warRoomVotes.roomId, roomId), eq(warRoomVotes.targetUnionId, target));
    await tx
      .delete(warRoomVotes)
      .where(and(onTarget, lte(warRoomVotes.openedAt, new Date(now.getTime() - VOTE_MS))));
    const [opened] = await tx
      .select({ at: warRoomVotes.openedAt })
      .from(warRoomVotes)
      .where(onTarget)
      .limit(1);
    await tx
      .insert(warRoomVotes)
      .values({
        roomId,
        targetUnionId: target,
        unionId: voter,
        openedAt: opened?.at ?? now,
        castAt: now,
      })
      .onConflictDoNothing();
    const [{ n: ballots } = { n: 0 }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(warRoomVotes)
      .where(onTarget);
    if (ballots < (votesNeeded(n) ?? Infinity)) return { removed: false };
    await leaveLocked(tx, roomId, target, now);
    return { removed: true };
  });
}

/**
 * D187: a workspace deleted under D125 counts as its alliance leaving every room, in the purge's own
 * transaction; an invite to it goes too. How many rooms it was in or invited to.
 */
export async function leaveEveryRoom(tx: Tx, unionId: number, now: Date): Promise<number> {
  const rows = await tx
    .select({ roomId: warRoomAlliances.roomId, state: warRoomAlliances.state })
    .from(warRoomAlliances)
    .where(eq(warRoomAlliances.unionId, unionId))
    .orderBy(asc(warRoomAlliances.roomId));
  for (const { roomId, state } of rows) {
    await lock(tx, roomId);
    if (state === "accepted") await leaveLocked(tx, roomId, unionId, now);
    else await dropRow(tx, roomId, unionId);
  }
  return rows.length;
}

/** The daily job: rooms whose last change is 30 days old, and ballots of votes that ended. Rooms deleted. */
export async function purgeOldWarRooms(db: Db, now: Date): Promise<number> {
  await db
    .delete(warRoomVotes)
    .where(lte(warRoomVotes.openedAt, new Date(now.getTime() - VOTE_MS)));
  const gone = await db
    .delete(warRooms)
    .where(lte(warRooms.changedAt, new Date(now.getTime() - ROOM_KEEP_MS)))
    .returning({ id: warRooms.id });
  return gone.length;
}
