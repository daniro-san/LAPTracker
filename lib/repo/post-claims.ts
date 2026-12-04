// Which Discord answers were already posted in a channel (issue 922): a row in `push_marks` (D148), the table
// for what must be sent once, under its own key prefix. The key is a keyed hash of the message's id
// (lib/private/lookup-post.ts), never the id. Rows go with the workspace (D125) and are purged by the daily
// tick.
import { and, eq, like, lte } from "drizzle-orm";

import type { Db } from "../db";
import { pushMarks } from "../schema-push";
import { claimPushMark } from "./push";

export const POST_CLAIM_PREFIX = "lookup-post:";
const DAY_MS = 24 * 60 * 60_000;
/** How old an answer may be when it is posted. */
export const POST_MAX_AGE_MS = DAY_MS;
/** A claim outlives every press it must stop, by a day. */
const KEEP_MS = 2 * DAY_MS;

export interface PostClaim {
  workspaceId: number;
  /** Starts with POST_CLAIM_PREFIX. */
  key: string;
}

/**
 * INVARIANT lookup.one-post: true for the one caller that may post this answer. One statement, so of two
 * presses at once, only one wins.
 */
export const claimPost = (db: Db, claim: PostClaim, now: Date): Promise<boolean> =>
  claimPushMark(db, { ...claim, value: "claimed" }, now);

/** Only when Discord clearly refused the post: the next press may try again. */
export async function releasePost(db: Db, claim: PostClaim): Promise<void> {
  await db
    .delete(pushMarks)
    .where(and(eq(pushMarks.workspaceId, claim.workspaceId), eq(pushMarks.key, claim.key)));
}

/** Claims no press can need any more; how many were deleted. */
export async function purgeOldPostClaims(db: Db, now: Date): Promise<number> {
  const gone = await db
    .delete(pushMarks)
    .where(
      and(
        like(pushMarks.key, `${POST_CLAIM_PREFIX}%`),
        lte(pushMarks.sentAt, new Date(now.getTime() - KEEP_MS)),
      ),
    )
    .returning({ key: pushMarks.key });
  return gone.length;
}
