// The war room's membership rules (issue 1029, D187 decision 2) against a real Postgres (PGlite): a room is
// shown only to an alliance that accepted it, an invited one sees only its invite and who else is invited; leaving is at once and the
// last one out deletes the room; the cap of 10 counts invites; removal needs more than half of the other
// accepted alliances, an invite does not vote and the creator cannot remove alone; with two alliances nobody
// can be removed; a vote ends after 7 days; a deleted workspace leaves its rooms and the others keep them;
// the daily job deletes a room 30 days after its last change; a leave or a decline removes nobody; a
// repeated start is the same room; the members' board line follows the flag. Invented alliances only.
import { randomUUID } from "node:crypto";

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "../db";
import { openTestDb, truncateAll } from "../db.test-helpers";
import { purgeOldWarRooms } from "../repo/war-rooms";
import { askDeletion, DELETION_GRACE_MS, purgeDueWorkspaces } from "../repo/workspace-purge";
import { trackedSets } from "../schema-alliances";
import { warRoomAlliances, warRooms, warRoomVotes } from "../schema-war-room";
import { seedWorkspace } from "../workspace-data.test-helpers";
import { requireBoard, requireWorkspace, type WorkspaceAccess } from "./access";
import { createSession } from "./session";
import {
  boardWarRooms,
  warRoomList,
  warRoomView,
  warRoomWrite,
  type WarRoomInput,
} from "./war-room";

const flag = vi.hoisted(() => ({ on: true }));
vi.mock("../flags", () => ({ isOn: async () => flag.on }));

const NOW = new Date("2026-12-05T12:00:00Z");
const DAY_MS = 86_400_000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY_MS);
/** Tracked alliances with no desk, to fill a room. */
const DESKLESS = [
  71000001, 71000002, 71000003, 71000004, 71000005, 71000006, 71000007, 71000008,
] as const;
let db: Db;

beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  flag.on = true;
});

/** Desks for `slugs`, each with its officer's access, and every one of them tracked with DESKLESS. */
async function desks<const S extends readonly string[]>(
  ...slugs: S
): Promise<{ [K in keyof S]: WorkspaceAccess }> {
  const out: WorkspaceAccess[] = [];
  for (const [i, slug] of slugs.entries()) {
    const ws = await seedWorkspace(db, slug, 70000001 + i);
    const { token } = await createSession(db, ws.workspaceId, ws.officer, NOW, null, "officer");
    const access = await requireWorkspace(db, slug, { get: () => ({ value: token }) }, NOW);
    if (!access.ok) throw new Error("no access");
    out.push(access);
  }
  const ids = [...out.map((a) => a.unionId), ...DESKLESS];
  await db
    .insert(trackedSets)
    .values({ day: "2026-12-05", allianceIds: ids, source: "board", createdAt: NOW });
  return out as { [K in keyof S]: WorkspaceAccess };
}

const write = (access: WorkspaceAccess, input: WarRoomInput, now = NOW) =>
  warRoomWrite(db, access, input, now);

/** A room started by `host` with every one of `rest` invited and accepted; its id. */
async function roomOf(host: WorkspaceAccess, ...rest: WorkspaceAccess[]): Promise<number> {
  const [first, ...more] = rest;
  const made = await write(host, {
    action: "start",
    target: first?.unionId ?? DESKLESS[0],
    requestId: randomUUID(),
  });
  if (!made.ok || made.room === undefined) throw new Error("not made");
  for (const a of more) await write(host, { action: "invite", room: made.room, target: a.unionId });
  for (const a of rest) await write(a, { action: "accept", room: made.room });
  return made.room;
}

const view = (access: WorkspaceAccess, room: number, now = NOW) =>
  warRoomView(db, access, room, now);

describe("the war room (issue 1029, D187)", () => {
  it("shows a room only to an alliance that accepted it; an invited one sees only its invite", async () => {
    const [ana, bea, cid] = await desks("ana", "bea", "cid");
    const room = await roomOf(ana);
    await write(ana, { action: "invite", room, target: bea.unionId });
    await write(ana, { action: "invite", room, target: DESKLESS[1] });
    expect(await view(ana, room)).not.toBeNull();
    expect(await view(bea, room)).toBeNull();
    expect(await view(cid, room)).toBeNull();
    const asked = await warRoomList(db, bea, NOW);
    expect(asked.rooms).toEqual([]);
    expect(asked.invites.map((i) => [i.id, i.by?.unionId])).toEqual([[room, ana.unionId]]);
    // The other pending invites are on the card (D187: invites are shown to all).
    expect(asked.invites[0]?.invited.map((a) => a.unionId).sort()).toEqual(
      [DESKLESS[0], DESKLESS[1]].sort(),
    );
    expect(await warRoomList(db, cid, NOW)).toMatchObject({ rooms: [], invites: [] });
    // Not in the room: no write on it reaches it.
    expect(await write(cid, { action: "leave", room })).toEqual({ ok: false, code: "not_found" });
    expect(await write(cid, { action: "invite", room, target: DESKLESS[0] })).toEqual({
      ok: false,
      code: "not_found",
    });
  });

  it("takes an alliance out at once when it leaves, and deletes the room with the last one", async () => {
    const [ana, bea] = await desks("ana", "bea");
    const room = await roomOf(ana, bea);
    expect(await write(bea, { action: "leave", room })).toEqual({ ok: true });
    expect(await view(bea, room)).toBeNull();
    expect((await view(ana, room))?.accepted.map((a) => a.unionId)).toEqual([ana.unionId]);
    expect(await write(ana, { action: "leave", room })).toEqual({ ok: true });
    expect(await db.select().from(warRooms)).toEqual([]);
    expect(await db.select().from(warRoomAlliances)).toEqual([]);
  });

  it("refuses the 11th alliance, pending invites counted", async () => {
    const [ana, bea, cid] = await desks("ana", "bea", "cid");
    const room = await roomOf(ana, bea);
    for (const id of DESKLESS)
      expect(await write(ana, { action: "invite", room, target: id })).toEqual({ ok: true });
    expect((await view(ana, room))?.room).toBe(0);
    expect(await write(bea, { action: "invite", room, target: cid.unionId })).toEqual({
      ok: false,
      code: "full",
    });
  });

  it("removes with more than half of the other accepted alliances; an invite does not vote, the creator not alone", async () => {
    const [ana, bea, cid, dov, eli] = await desks("ana", "bea", "cid", "dov", "eli");
    const room = await roomOf(ana, bea, cid, dov);
    await write(ana, { action: "invite", room, target: eli.unionId });
    const vote = (by: WorkspaceAccess) => write(by, { action: "vote", room, target: dov.unionId });
    // Four accepted: three others vote, two are needed.
    expect(await vote(ana)).toEqual({ ok: true, removed: false });
    expect(await vote(eli)).toEqual({ ok: false, code: "not_found" });
    expect((await view(bea, room))?.votes).toMatchObject([{ ballots: 1, needed: 2 }]);
    // The target sees the vote on itself.
    expect((await view(dov, room))?.votes).toMatchObject([{ target: { own: true }, ballots: 1 }]);
    expect(await vote(bea)).toEqual({ ok: true, removed: true });
    expect(await view(dov, room)).toBeNull();
    expect((await view(ana, room))?.votes).toEqual([]);
  });

  it("removes nobody while only two alliances are in", async () => {
    const [ana, bea] = await desks("ana", "bea");
    const room = await roomOf(ana, bea);
    expect(await write(ana, { action: "vote", room, target: bea.unionId })).toEqual({
      ok: false,
      code: "two",
    });
    expect((await view(bea, room))?.canVote).toBe(false);
  });

  it("ends a vote 7 days after it was opened, with nobody removed", async () => {
    const [ana, bea, cid] = await desks("ana", "bea", "cid");
    const room = await roomOf(ana, bea, cid);
    await write(ana, { action: "vote", room, target: cid.unionId });
    expect((await view(ana, room, at(7)))?.votes).toEqual([]);
    // The second ballot after the end opens a new vote: one of two.
    const late = await write(bea, { action: "vote", room, target: cid.unionId }, at(7));
    expect(late).toEqual({ ok: true, removed: false });
    expect((await view(cid, room, at(7)))?.votes).toMatchObject([{ ballots: 1, needed: 2 }]);
  });

  it("makes a deleted workspace's alliance leave its rooms, which the others keep", async () => {
    const [ana, bea, cid] = await desks("ana", "bea", "cid");
    const room = await roomOf(ana, bea, cid);
    // A room it is alone in, with an invite waiting: it closes when the alliance goes.
    const alone = await roomOf(ana);
    await write(ana, { action: "vote", room, target: cid.unionId });
    await askDeletion(db, ana.workspaceId, ana.user.id, NOW);
    expect((await purgeDueWorkspaces(db, at(DELETION_GRACE_MS / DAY_MS))).workspaces).toBe(1);
    expect((await view(bea, room))?.accepted.map((a) => a.unionId)).toEqual([
      bea.unionId,
      cid.unionId,
    ]);
    expect(await db.select().from(warRoomVotes)).toEqual([]);
    expect(await view(bea, alone)).toBeNull();
    expect((await db.select({ id: warRooms.id }).from(warRooms)).map((r) => r.id)).toEqual([room]);
  });

  it("deletes a room 30 days after its last change; an invite is not a change", async () => {
    const [ana, bea] = await desks("ana", "bea");
    const room = await roomOf(ana, bea);
    await write(ana, { action: "invite", room, target: DESKLESS[0] }, at(20));
    expect(await purgeOldWarRooms(db, new Date(at(30).getTime() - 1))).toBe(0);
    expect(await purgeOldWarRooms(db, at(30))).toBe(1);
    expect(await db.select().from(warRoomAlliances)).toEqual([]);
  });

  it("removes nobody on a leave or a decline; the next ballot is judged against the new count", async () => {
    const [ana, bea, cid, dov, eli, fay] = await desks("ana", "bea", "cid", "dov", "eli", "fay");
    const room = await roomOf(ana, bea, cid, dov, eli);
    await write(ana, { action: "invite", room, target: fay.unionId });
    const vote = (by: WorkspaceAccess) => write(by, { action: "vote", room, target: dov.unionId });
    // Five accepted: four others vote, three are needed.
    expect(await vote(ana)).toEqual({ ok: true, removed: false });
    expect(await vote(bea)).toEqual({ ok: true, removed: false });
    // Four accepted after this: two would now be enough, and still nobody goes without a ballot.
    expect(await write(eli, { action: "leave", room })).toEqual({ ok: true });
    expect(await write(fay, { action: "decline", room })).toEqual({ ok: true });
    expect(await view(dov, room)).not.toBeNull();
    expect((await view(ana, room))?.votes).toMatchObject([{ ballots: 2, needed: 2 }]);
    expect(await vote(cid)).toEqual({ ok: true, removed: true });
  });

  it("returns the same room for a repeated start, and none for another alliance's request id", async () => {
    const [ana, bea] = await desks("ana", "bea");
    const requestId = randomUUID();
    const start = (by: WorkspaceAccess) =>
      write(by, { action: "start", target: DESKLESS[0], requestId });
    const first = await start(ana);
    expect(first).toMatchObject({ ok: true });
    expect(await start(ana)).toEqual(first);
    expect(await start(bea)).toEqual({ ok: false, code: "invalid" });
    expect(await db.select().from(warRooms)).toHaveLength(1);
    expect((await warRoomList(db, bea, NOW)).rooms).toEqual([]);
  });

  it("names on the members' board the other alliances of each room, only while the flag is on", async () => {
    const [ana, bea] = await desks("ana", "bea");
    await roomOf(ana, bea);
    await roomOf(ana); // Alone with an invite: no line.
    const { token } = await createSession(db, ana.workspaceId, ana.user.id, NOW, null, "officer");
    const board = await requireBoard(db, "ana", { get: () => ({ value: token }) }, NOW);
    if (!board.ok) throw new Error("no board");
    const tags = async () =>
      (await boardWarRooms(db, board, NOW)).map((others) => others.map((a) => a.unionId));
    expect(await tags()).toEqual([[bea.unionId]]);
    flag.on = false;
    expect(await tags()).toEqual([]);
  });
});
