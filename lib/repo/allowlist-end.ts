// Ending an allowlist entry (D181), the one implementation behind /admin's Remove and Block (issue 1004) and
// the R5's Remove with its Undo on "Who can open the desk" (issue 621): the entry's fields cleared, the
// person's sessions and notifications here ended.
import { and, eq, gt, isNull, ne, or, sql } from "drizzle-orm";

import type { Db } from "../db";
import { workspaceUsers } from "../schema";
import { deletePersonDevices } from "./push";
import { UNDO_MS, type TrashBy } from "./trash";
import { signOutWorkspace } from "./workspaces";

/** What ending an allowlist entry clears (D181); the R5's Remove keeps it first, for its Undo (issue 621). */
const NO_ENTRY = {
  allowlisted: false,
  allowlistAddedBy: null,
  allowlistExpiresAt: null,
  allowlistSeat: "officer",
} as const;

/** Ends a person's desk here: their sessions now, and their notifications (D148). */
async function endDesk(db: Db, workspaceId: number, row: { id: number; discordUserId: string }) {
  await signOutWorkspace(db, workspaceId, { scope: "user", userId: row.id });
  await deletePersonDevices(db, workspaceId, row.discordUserId);
}

/**
 * /admin's Remove and Block on an allowlist entry (issue 1004): the entry goes, and so do the person's
 * sessions and notifications here. Block also marks the account blocked, which refuses it even with a
 * leadership role (`refusalOf`); Remove on a blocked account lifts the block. The row stays: it is the
 * person's history.
 */
export async function endAllowlistEntry(
  db: Db,
  workspaceId: number,
  discordUserId: string,
  block: boolean,
): Promise<"ok" | "not_found"> {
  const [row] = await db
    .update(workspaceUsers)
    // The owner's latest word: an R5's Undo pending on this person no longer applies.
    .set({ ...NO_ENTRY, blocked: block, accessRemovedAt: null })
    .where(
      and(
        eq(workspaceUsers.workspaceId, workspaceId),
        eq(workspaceUsers.discordUserId, discordUserId),
        or(eq(workspaceUsers.allowlisted, true), eq(workspaceUsers.blocked, true)),
      ),
    )
    .returning({ id: workspaceUsers.id, discordUserId: workspaceUsers.discordUserId });
  if (!row) return "not_found";
  await endDesk(db, workspaceId, row);
  return "ok";
}

/**
 * Whether this removal's own Undo already worked: the row keeps its request id and the Undo cleared both the
 * time and the kept entry. /admin's add, Remove and Block clear only the time, so they never read as one.
 */
async function undoSeen(db: Db, workspaceId: number, userId: number, requestId: string) {
  const [again] = await db
    .select({ id: workspaceUsers.id })
    .from(workspaceUsers)
    .where(
      and(
        eq(workspaceUsers.workspaceId, workspaceId),
        eq(workspaceUsers.id, userId),
        eq(workspaceUsers.accessRemoveRequestId, requestId),
        isNull(workspaceUsers.accessRemovedAt),
        isNull(workspaceUsers.accessRemovedEntry),
      ),
    );
  return again !== undefined;
}

/**
 * The R5's Remove on "Who can open the desk" (issue 621): /admin's Remove of a running entry (never a block,
 * never the R5's own), which first keeps the entry with who, when and the request id (D100) for the Undo.
 * A replay under the same request id is true without writing, also after its Undo (D123). False when the
 * workspace has no such entry.
 */
export async function removeDeskEntry(
  db: Db,
  workspaceId: number,
  userId: number,
  by: TrashBy,
): Promise<boolean> {
  const [row] = await db
    .update(workspaceUsers)
    .set({
      ...NO_ENTRY,
      accessRemovedAt: by.now,
      accessRemovedBy: by.userId,
      accessRemoveRequestId: by.requestId,
      // Postgres reads the row as it was before this update.
      accessRemovedEntry: sql`jsonb_build_object('seat', ${workspaceUsers.allowlistSeat}, 'until', ${workspaceUsers.allowlistExpiresAt}, 'addedBy', ${workspaceUsers.allowlistAddedBy})`,
    })
    .where(
      and(
        eq(workspaceUsers.workspaceId, workspaceId),
        eq(workspaceUsers.id, userId),
        ne(workspaceUsers.id, by.userId),
        eq(workspaceUsers.allowlisted, true),
        eq(workspaceUsers.blocked, false),
        sql`${workspaceUsers.accessRemoveRequestId} is distinct from ${by.requestId}`,
      ),
    )
    .returning({ id: workspaceUsers.id, discordUserId: workspaceUsers.discordUserId });
  if (row) {
    await endDesk(db, workspaceId, row);
    return true;
  }
  const [held] = await db
    .select({
      id: workspaceUsers.id,
      discordUserId: workspaceUsers.discordUserId,
      inForce: sql<boolean>`${workspaceUsers.accessRemovedAt} is not null and not ${workspaceUsers.allowlisted}`,
    })
    .from(workspaceUsers)
    .where(
      and(
        eq(workspaceUsers.workspaceId, workspaceId),
        eq(workspaceUsers.id, userId),
        eq(workspaceUsers.accessRemoveRequestId, by.requestId),
      ),
    );
  if (!held) return false;
  // A replay of a Remove that stopped before the sign-out ends the desk now; after its Undo it changes nothing.
  if (held.inForce) await endDesk(db, workspaceId, held);
  return true;
}

/**
 * The R5's Undo (D123): puts back the entry their own removal under `requestId` took, within UNDO_MS, while
 * no newer entry or block took its place. The person signs in again to open the desk. A repeat of an Undo
 * that worked is true again.
 */
export async function undoDeskEntryRemoval(
  db: Db,
  workspaceId: number,
  userId: number,
  by: TrashBy,
): Promise<boolean> {
  const entry = workspaceUsers.accessRemovedEntry;
  const [row] = await db
    .update(workspaceUsers)
    .set({
      allowlisted: true,
      allowlistSeat: sql`${entry}->>'seat'`,
      allowlistExpiresAt: sql`(${entry}->>'until')::timestamptz`,
      allowlistAddedBy: sql`${entry}->>'addedBy'`,
      accessRemovedAt: null,
      accessRemovedEntry: null,
    })
    .where(
      and(
        eq(workspaceUsers.workspaceId, workspaceId),
        eq(workspaceUsers.id, userId),
        eq(workspaceUsers.accessRemoveRequestId, by.requestId),
        eq(workspaceUsers.accessRemovedBy, by.userId),
        gt(workspaceUsers.accessRemovedAt, new Date(by.now.getTime() - UNDO_MS)),
        eq(workspaceUsers.allowlisted, false),
        eq(workspaceUsers.blocked, false),
      ),
    )
    .returning({ id: workspaceUsers.id });
  if (row) return true;
  return undoSeen(db, workspaceId, userId, by.requestId);
}
