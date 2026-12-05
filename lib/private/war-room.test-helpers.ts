// The war room's tests' fixtures (issue 1029, D187), shared by war-room.test.ts and war-room-cities.test.ts:
// desks with their officers' access, every one of them tracked with alliances that have no desk, and a room
// started by one alliance with the others invited and accepted. Invented alliances only.
import { randomUUID } from "node:crypto";

import type { Db } from "../db";
import { trackedSets } from "../schema-alliances";
import { seedWorkspace } from "../workspace-data.test-helpers";
import { requireWorkspace, type WorkspaceAccess } from "./access";
import { createSession } from "./session";
import { warRoomWrite, type WarRoomInput } from "./war-room";

export const NOW = new Date("2026-12-05T12:00:00Z");
export const DAY_MS = 86_400_000;
export const at = (days: number) => new Date(NOW.getTime() + days * DAY_MS);
/** Tracked alliances with no desk, to fill a room. */
export const DESKLESS = [
  71000001, 71000002, 71000003, 71000004, 71000005, 71000006, 71000007, 71000008,
] as const;

/** Desks for `slugs`, each with its officer's access, and every one of them tracked with DESKLESS. */
export async function desksIn<const S extends readonly string[]>(
  db: Db,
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

export const writeIn = (db: Db, access: WorkspaceAccess, input: WarRoomInput, now = NOW) =>
  warRoomWrite(db, access, input, now);

/** A room started by `host` with every one of `rest` invited and accepted; its id. */
export async function roomIn(
  db: Db,
  host: WorkspaceAccess,
  ...rest: WorkspaceAccess[]
): Promise<number> {
  const [first, ...more] = rest;
  const made = await writeIn(db, host, {
    action: "start",
    target: first?.unionId ?? DESKLESS[0],
    requestId: randomUUID(),
  });
  if (!made.ok || made.room === undefined) throw new Error("not made");
  for (const a of more)
    await writeIn(db, host, { action: "invite", room: made.room, target: a.unionId });
  for (const a of rest) await writeIn(db, a, { action: "accept", room: made.room });
  return made.room;
}
