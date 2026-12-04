// kvk_claims (issue 831, D161 amended): the members' "I'm in" for a KvK plan's roles, not yet answered.
// Plain reads and writes inside one workspace; the rules are in lib/private/kvk-claims.ts. A Decline is the
// shared soft delete (D123, issue 427): every read but the Decline's own leaves a declined ask out.
import { and, eq, isNotNull } from "drizzle-orm";

import type { Db } from "../db";
import { kvkClaims } from "../schema";
import { live, softDeleteWhere, undoDeleteWhere, type TrashBy } from "./trash";

export type KvkClaimRow = typeof kvkClaims.$inferSelect;

type Key = { workspaceId: number; entryId: number; role: string; uid: number };

const at = (k: Key) =>
  and(
    eq(kvkClaims.workspaceId, k.workspaceId),
    eq(kvkClaims.entryId, k.entryId),
    eq(kvkClaims.role, k.role),
    eq(kvkClaims.uid, k.uid),
  );

/** The entry's open asks, oldest first. */
export async function claimsOf(
  db: Db,
  workspaceId: number,
  entryId: number,
): Promise<KvkClaimRow[]> {
  return db
    .select()
    .from(kvkClaims)
    .where(
      and(eq(kvkClaims.workspaceId, workspaceId), eq(kvkClaims.entryId, entryId), live(kvkClaims)),
    )
    .orderBy(kvkClaims.askedAt);
}

/**
 * Adds the ask; asking twice keeps the first. Asking after a Decline brings the row back as a new ask; it
 * keeps the Decline's request id, so a late replay of that Decline never declines it again.
 */
export async function addClaim(db: Db, key: Key, now: Date): Promise<void> {
  await db
    .insert(kvkClaims)
    .values({ ...key, askedAt: now })
    .onConflictDoUpdate({
      target: [kvkClaims.entryId, kvkClaims.role, kvkClaims.uid],
      set: { askedAt: now, deletedAt: null },
      setWhere: isNotNull(kvkClaims.deletedAt),
    });
}

/** An officer's Decline of the ask (D123), or with `undo` their own Decline taken back; true when done. */
export async function declineClaim(db: Db, key: Key, by: TrashBy, undo: boolean): Promise<boolean> {
  return undo
    ? undoDeleteWhere(db, kvkClaims, at(key), by)
    : softDeleteWhere(db, kvkClaims, at(key), by);
}

/** Deletes the ask; true when there was one. */
export async function removeClaim(db: Db, key: Key): Promise<boolean> {
  return (await db.delete(kvkClaims).where(at(key)).returning()).length > 0;
}
