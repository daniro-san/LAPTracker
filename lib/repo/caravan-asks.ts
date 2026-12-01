// caravan_asks (issue 1130, D179): members' standing asks for a caravan role. Plain reads and writes inside
// one workspace; the rules are in lib/private/caravan-asks.ts.
import { and, eq, inArray } from "drizzle-orm";

import type { Db } from "../db";
import { caravanAsks, type CaravanAskRole } from "../schema";
import type { Tx } from "./calendar";

export type CaravanAskRow = typeof caravanAsks.$inferSelect;

/** The workspace's open asks, oldest first. */
export async function asksOf(db: Db, workspaceId: number): Promise<CaravanAskRow[]> {
  return db
    .select()
    .from(caravanAsks)
    .where(eq(caravanAsks.workspaceId, workspaceId))
    .orderBy(caravanAsks.askedAt, caravanAsks.uid);
}

/** One member's ask, or null. */
export async function askOf(db: Db, workspaceId: number, uid: number) {
  const [row] = await db
    .select()
    .from(caravanAsks)
    .where(and(eq(caravanAsks.workspaceId, workspaceId), eq(caravanAsks.uid, uid)));
  return row ?? null;
}

/** Adds the ask; asking again keeps the first (its role and day). */
export async function addAsk(
  db: Db,
  key: { workspaceId: number; uid: number },
  role: CaravanAskRole,
  now: Date,
): Promise<void> {
  await db
    .insert(caravanAsks)
    .values({ ...key, role, askedAt: now })
    .onConflictDoNothing();
}

/** Deletes the asks of `uids` in the workspace: a withdraw, or a seat (D179). */
export async function removeAsks(
  db: Tx,
  workspaceId: number,
  uids: readonly number[],
): Promise<void> {
  if (uids.length === 0) return;
  await db
    .delete(caravanAsks)
    .where(and(eq(caravanAsks.workspaceId, workspaceId), inArray(caravanAsks.uid, [...uids])));
}
