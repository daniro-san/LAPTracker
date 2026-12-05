// "This is me" links (D87, D142): which workspace user says which player of the alliance they are. One
// player per user (the row's own player_uid) and one approved link per player in a workspace (a partial
// unique index). A pending claim reserves nothing; when a link is approved, the other pending claims of
// that player go. Every function takes the workspace id; lib/private passes its
// access's own. Officers name a link by its user, so an answer never reaches a later claim of the player.
import { and, asc, eq, isNotNull, ne, sql } from "drizzle-orm";

import type { Db } from "../db";
import { workspaceUsers } from "../schema";

export type LinkState = "approved" | "pending";

/** The Postgres error code, on the error or on the driver error it wraps. */
const pgCode = (e: unknown) => {
  const err = e as { code?: unknown; cause?: { code?: unknown } } | null;
  return err?.code ?? err?.cause?.code;
};

const none = { playerUid: null, playerLink: null, playerLinkedAt: null, playerLinkBy: null };

/** The other users' pending claims of a player that has just been linked. */
async function dropOtherClaims(db: Db, workspaceId: number, uid: number, userId: number) {
  await db
    .update(workspaceUsers)
    .set(none)
    .where(
      and(
        eq(workspaceUsers.workspaceId, workspaceId),
        eq(workspaceUsers.playerUid, uid),
        eq(workspaceUsers.playerLink, "pending"),
        ne(workspaceUsers.id, userId),
      ),
    );
}

/** Runs an update that may open a link; "taken" when the unique index says another user holds it. */
async function opening(write: () => Promise<{ id: number }[]>): Promise<"ok" | "taken" | "none"> {
  try {
    return (await write()).length > 0 ? "ok" : "none";
  } catch (error) {
    if (pgCode(error) === "23505") return "taken";
    throw error;
  }
}

/**
 * Links the user to `uid` in `state`, only while no other user of the workspace holds that player with an
 * open link. "taken" when one does (also when two claims race and the unique index refuses the second).
 */
export async function setLink(
  db: Db,
  workspaceId: number,
  userId: number,
  link: { uid: number; state: LinkState; at: Date; by: number | null },
): Promise<"ok" | "taken"> {
  const done = await opening(() =>
    db
      .update(workspaceUsers)
      .set({
        playerUid: link.uid,
        playerLink: link.state,
        playerLinkedAt: link.at,
        playerLinkBy: link.state === "approved" ? link.by : null,
      })
      .where(
        and(
          eq(workspaceUsers.id, userId),
          eq(workspaceUsers.workspaceId, workspaceId),
          sql`not exists (select 1 from ${workspaceUsers} o where o.workspace_id = ${workspaceId} and o.player_uid = ${link.uid} and o.player_link = 'approved' and o.id <> ${userId})`,
        ),
      )
      .returning({ id: workspaceUsers.id }),
  );
  if (done !== "ok") return "taken";
  if (link.state !== "pending") await dropOtherClaims(db, workspaceId, link.uid, userId);
  return "ok";
}

/**
 * Removes one user's link: the member's own, or an officer's Reject or Remove, which names the player the
 * officer saw (`uid`) and so finds nothing once the user has claimed another. False when there is none.
 */
export async function clearLink(
  db: Db,
  workspaceId: number,
  userId: number,
  uid?: number,
): Promise<boolean> {
  const done = await db
    .update(workspaceUsers)
    .set(none)
    .where(
      and(
        eq(workspaceUsers.workspaceId, workspaceId),
        eq(workspaceUsers.id, userId),
        uid === undefined ? isNotNull(workspaceUsers.playerUid) : eq(workspaceUsers.playerUid, uid),
      ),
    )
    .returning({ id: workspaceUsers.id });
  return done.length > 0;
}

/**
 * An officer's Approve of the claim they saw: the user's pending link to `uid` becomes approved. "taken" when
 * another user holds the player meanwhile; "none" when the user has no pending link to that player (they
 * dropped it, or claimed another since).
 */
export async function approveLink(
  db: Db,
  workspaceId: number,
  userId: number,
  uid: number,
  by: number,
): Promise<"ok" | "taken" | "none"> {
  const rows: { id: number }[] = [];
  const done = await opening(async () => {
    const r = await db
      .update(workspaceUsers)
      .set({ playerLink: "approved", playerLinkBy: by })
      .where(
        and(
          eq(workspaceUsers.workspaceId, workspaceId),
          eq(workspaceUsers.id, userId),
          eq(workspaceUsers.playerUid, uid),
          eq(workspaceUsers.playerLink, "pending"),
        ),
      )
      .returning({ id: workspaceUsers.id });
    rows.push(...r);
    return r;
  });
  if (done === "ok" && rows.length > 0) await dropOtherClaims(db, workspaceId, uid, userId);
  return done;
}

/** The user's own link: the player, its state and who approved it (issue 621); null when none. */
export async function ownLink(
  db: Db,
  workspaceId: number,
  userId: number,
): Promise<{ uid: number; state: LinkState; by: number | null } | null> {
  const [row] = await db
    .select({
      uid: workspaceUsers.playerUid,
      state: workspaceUsers.playerLink,
      by: workspaceUsers.playerLinkBy,
    })
    .from(workspaceUsers)
    .where(and(eq(workspaceUsers.workspaceId, workspaceId), eq(workspaceUsers.id, userId)));
  return row?.uid != null && row.state ? { uid: row.uid, state: row.state, by: row.by } : null;
}

export interface LinkRow {
  /** The workspace user who holds the link: what an officer's answer names. */
  userId: number;
  uid: number;
  state: LinkState;
  /** The name Discord gave at the user's last sign-in (the server nickname first). */
  discordName: string | null;
  at: Date | null;
}

const linkColumns = {
  userId: workspaceUsers.id,
  uid: sql<number>`${workspaceUsers.playerUid}`.mapWith(Number),
  state: sql<LinkState>`${workspaceUsers.playerLink}`,
  discordName: workspaceUsers.displayName,
  at: workspaceUsers.playerLinkedAt,
};

/** The links to one player of the workspace: the open one first, then the claims, the oldest first. */
export async function linksOfPlayer(db: Db, workspaceId: number, uid: number): Promise<LinkRow[]> {
  return db
    .select(linkColumns)
    .from(workspaceUsers)
    .where(and(eq(workspaceUsers.workspaceId, workspaceId), eq(workspaceUsers.playerUid, uid)))
    .orderBy(
      sql`${workspaceUsers.playerLink} = 'pending'`,
      asc(workspaceUsers.playerLinkedAt),
      asc(workspaceUsers.id),
    );
}

/** Pending links of the workspace; without `viewer`'s own, which another officer approves (issue 621). */
const waiting = (workspaceId: number, viewer?: number) =>
  and(
    eq(workspaceUsers.workspaceId, workspaceId),
    eq(workspaceUsers.playerLink, "pending"),
    viewer === undefined ? undefined : ne(workspaceUsers.id, viewer),
  );

/** The links waiting for an officer, the oldest first; without `viewer`'s own when given. */
export async function linksToReview(
  db: Db,
  workspaceId: number,
  viewer?: number,
): Promise<LinkRow[]> {
  return db
    .select(linkColumns)
    .from(workspaceUsers)
    .where(waiting(workspaceId, viewer))
    .orderBy(asc(workspaceUsers.playerLinkedAt), asc(workspaceUsers.id));
}

/** How many links wait for an officer: the number `linksToReview` lists for `viewer`. */
export async function countLinksToReview(
  db: Db,
  workspaceId: number,
  viewer?: number,
): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(workspaceUsers)
    .where(waiting(workspaceId, viewer));
  return row?.n ?? 0;
}
