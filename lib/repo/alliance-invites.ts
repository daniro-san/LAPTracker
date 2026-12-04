// alliance_invites and access_requests (D130, issue 453): the owner's one-time links and the "Request a Desk"
// rows, plain reads and writes. The link's secret is made here and returned once; only its sha256 is stored.
// Who may use a link (the secret, the claim cookie, the Discord account) is checked in lib/private/invite.ts.
import { createHash, randomBytes } from "node:crypto";

import { and, eq, gt, isNotNull, isNull, lt, or } from "drizzle-orm";

import type { Db } from "../db";
import { workspaces } from "../schema";
import {
  accessRequests,
  allianceInvites,
  type ClaimedRole,
  type InviteGuild,
  type RosterMatch,
} from "../schema-invites";
import { live, softDeleteWhere, undoDeleteWhere, type OwnerTrashBy } from "./trash";
import { insertFirstOfficer, insertNewWorkspace } from "./workspaces";

export type InviteRow = typeof allianceInvites.$inferSelect;
export type RequestRow = typeof accessRequests.$inferSelect;

/** An invite link works for 7 days (issue 453). */
export const INVITE_MS = 7 * 24 * 60 * 60_000;
/**
 * Decided requests, and used, cancelled or expired invites, are deleted this long after (issue 453); a request
 * never answered, this long after it was sent (issue 500).
 */
export const KEEP_MS = 30 * 24 * 60 * 60_000;

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
export const secret = () => randomBytes(32).toString("base64url");

/**
 * A new link for the alliance; earlier open links for it are cancelled, so one link at a time works.
 * Returns the credential `<id>.<secret>`, shown once.
 */
export async function createInvite(
  db: Db,
  unionId: number,
  now: Date,
): Promise<{ id: number; credential: string; expiresAt: Date }> {
  const raw = secret();
  const expiresAt = new Date(now.getTime() + INVITE_MS);
  await db
    .update(allianceInvites)
    .set({ cancelledAt: now })
    .where(and(eq(allianceInvites.unionId, unionId), openAt(now)));
  const [row] = await db
    .insert(allianceInvites)
    .values({ unionId, tokenHash: sha256(raw), createdAt: now, expiresAt })
    .returning({ id: allianceInvites.id });
  if (!row) throw new Error("invite insert returned no row");
  return { id: row.id, credential: `${row.id}.${raw}`, expiresAt };
}

/** Neither used, cancelled nor expired at `now`. */
const openAt = (now: Date) =>
  and(
    isNull(allianceInvites.usedAt),
    isNull(allianceInvites.cancelledAt),
    gt(allianceInvites.expiresAt, now),
  );

export async function findInvite(db: Db, id: number): Promise<InviteRow | null> {
  const [row] = await db.select().from(allianceInvites).where(eq(allianceInvites.id, id));
  return row ?? null;
}

/** /admin's Cancel: an open link stops working. */
export async function cancelInvite(db: Db, id: number, now: Date): Promise<boolean> {
  const rows = await db
    .update(allianceInvites)
    .set({ cancelledAt: now })
    .where(and(eq(allianceInvites.id, id), openAt(now)))
    .returning({ id: allianceInvites.id });
  return rows.length > 0;
}

/** The state of a Discord sign-in through the link, as its hash (issue 1063); it replaces any earlier one. */
export async function setSignInState(
  db: Db,
  id: number,
  hash: string,
  expiresAt: Date,
): Promise<void> {
  await db
    .update(allianceInvites)
    .set({ signInHash: hash, signInExpiresAt: expiresAt })
    .where(eq(allianceInvites.id, id));
}

/**
 * Uses the stored state once (issue 1063): true only for the one call that clears it before it expires. The
 * caller has already compared the hash in constant time; this write is what makes it single-use.
 */
export async function takeSignInState(
  db: Db,
  id: number,
  hash: string,
  now: Date,
): Promise<boolean> {
  const rows = await db
    .update(allianceInvites)
    .set({ signInHash: null, signInExpiresAt: null })
    .where(
      and(
        eq(allianceInvites.id, id),
        eq(allianceInvites.signInHash, hash),
        gt(allianceInvites.signInExpiresAt, now),
      ),
    )
    .returning({ id: allianceInvites.id });
  return rows.length > 0;
}

/**
 * Who signed in through the link, and the servers they manage. Until a server is picked, signing in with
 * another account replaces the first (a wrong account is fixed by signing in again); after it, the account
 * that picked keeps the link and another gets false. The same account again gets a new claim.
 */
export async function claimInvite(
  db: Db,
  id: number,
  who: { discordId: string; name: string; claimHash: string; guilds: InviteGuild[] },
  now: Date,
): Promise<boolean> {
  const rows = await db
    .update(allianceInvites)
    .set({
      claimedBy: who.discordId,
      claimedName: who.name,
      claimHash: who.claimHash,
      guilds: who.guilds,
    })
    .where(
      and(
        eq(allianceInvites.id, id),
        openAt(now),
        or(
          isNull(allianceInvites.claimedBy),
          eq(allianceInvites.claimedBy, who.discordId),
          isNull(allianceInvites.guildId),
        ),
      ),
    )
    .returning({ id: allianceInvites.id });
  return rows.length > 0;
}

/** The account and the claim a step was checked against: the write holds only while both still stand. */
export interface Claimant {
  discordId: string;
  claimHash: string;
}

/**
 * INVARIANT invite.claimant-bound: a step writes only while the invite is open and still claimed by the same
 * account with the same claim, so a second account that signed in meanwhile makes it change nothing.
 */
const heldBy = (id: number, who: Claimant, now: Date) =>
  and(
    eq(allianceInvites.id, id),
    openAt(now),
    eq(allianceInvites.claimedBy, who.discordId),
    eq(allianceInvites.claimHash, who.claimHash),
  );

/** The server picked; false when the invite closed or another account claimed it meanwhile. */
export async function pickGuild(
  db: Db,
  id: number,
  who: Claimant,
  guildId: string,
  now: Date,
): Promise<boolean> {
  const rows = await db
    .update(allianceInvites)
    .set({ guildId })
    .where(heldBy(id, who, now))
    .returning({ id: allianceInvites.id });
  return rows.length > 0;
}

export interface InvitedWorkspace {
  inviteId: number;
  unionId: number;
  slug: string;
  guildId: string;
  leaderRoleIds: string[];
  memberRoleIds: string[];
  /** The person who used the link: an officer through the allowlist, with no end (D130). */
  discordUserId: string;
  displayName: string;
  /** The claim the step was checked against (invite.claimant-bound). */
  claimHash: string;
}

/**
 * Uses the link and makes the workspace, in one transaction: the link only while open (so it works once),
 * the workspace only as a new row (never an edit of another alliance's), and its first officer. Returns the
 * workspace and officer ids, or why not; a server or address taken meanwhile is caught by the unique keys.
 */
export async function createInvitedWorkspace(
  db: Db,
  w: InvitedWorkspace,
  now: Date,
): Promise<
  { ok: true; workspaceId: number; userId: number } | { ok: false; code: "closed" | "taken" }
> {
  return db
    .transaction((tx) => useInvite(tx as unknown as Db, w, now))
    .catch((error: unknown) => {
      if (error instanceof Taken) return { ok: false as const, code: "taken" as const };
      throw error;
    });
}

/** Thrown inside the transaction so the link's use is undone with it. */
class Taken extends Error {}

async function useInvite(tx: Db, w: InvitedWorkspace, now: Date) {
  const used = await tx
    .update(allianceInvites)
    .set({ usedAt: now, createdSlug: w.slug, guilds: null })
    .where(heldBy(w.inviteId, { discordId: w.discordUserId, claimHash: w.claimHash }, now))
    .returning({ id: allianceInvites.id });
  if (used.length === 0) return { ok: false as const, code: "closed" as const };
  const workspaceId = await insertNewWorkspace(tx, {
    unionId: w.unionId,
    slug: w.slug,
    discordGuildId: w.guildId,
    leaderRoleIds: w.leaderRoleIds,
    memberRoleIds: w.memberRoleIds,
  });
  if (workspaceId === null) throw new Taken();
  const who = { discordUserId: w.discordUserId, displayName: w.displayName };
  const userId = await insertFirstOfficer(tx, workspaceId, who, now);
  return { ok: true as const, workspaceId, userId };
}

/** The addresses and servers already used, and the alliances that have a workspace. */
export async function takenWorkspaceKeys(db: Db) {
  return db
    .select({
      slug: workspaces.slug,
      guild: workspaces.discordGuildId,
      unionId: workspaces.unionId,
    })
    .from(workspaces);
}

export interface RequestInput {
  unionId: number;
  playerName: string;
  claimedRole: ClaimedRole;
  rosterMatch: RosterMatch;
  rosterRank: string | null;
  rosterSeenAt: Date | null;
}

/** A new request; returns its status credential `<id>.<secret>`, the requester's only way to its answer. */
export async function insertRequest(db: Db, input: RequestInput, now: Date): Promise<string> {
  const raw = secret();
  const [row] = await db
    .insert(accessRequests)
    .values({ ...input, statusHash: sha256(raw), createdAt: now })
    .returning({ id: accessRequests.id });
  if (!row) throw new Error("request insert returned no row");
  return `${row.id}.${raw}`;
}

/**
 * Whether the alliance has a request on file that blocks a new one (issue 1244): one still waiting, or one
 * declined, within KEEP_MS, the time the purge keeps it. An approved request does not block, nor one the owner
 * deleted as spam (issue 1246).
 */
export async function hasRequestOnFile(db: Db, unionId: number, now: Date): Promise<boolean> {
  const since = new Date(now.getTime() - KEEP_MS);
  const rows = await db
    .select({ id: accessRequests.id })
    .from(accessRequests)
    .where(
      and(
        eq(accessRequests.unionId, unionId),
        live(accessRequests),
        or(
          and(isNull(accessRequests.decision), gt(accessRequests.createdAt, since)),
          and(eq(accessRequests.decision, "declined"), gt(accessRequests.decidedAt, since)),
        ),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function findRequest(db: Db, id: number): Promise<RequestRow | null> {
  const [row] = await db.select().from(accessRequests).where(eq(accessRequests.id, id));
  return row ?? null;
}

/** The owner's answer, once: an undecided request only. */
export async function decideRequest(
  db: Db,
  id: number,
  answer:
    { decision: "approved"; inviteId: number } | { decision: "declined"; reason: string | null },
  now: Date,
): Promise<boolean> {
  const rows = await db
    .update(accessRequests)
    .set({
      decision: answer.decision,
      decidedAt: now,
      ...(answer.decision === "approved"
        ? { inviteId: answer.inviteId }
        : { declineReason: answer.reason }),
    })
    .where(and(eq(accessRequests.id, id), isNull(accessRequests.decision), live(accessRequests)))
    .returning({ id: accessRequests.id });
  return rows.length > 0;
}

/**
 * /admin's "Delete as spam" (issue 1246), D123's soft delete: a waiting request leaves the list and stops
 * holding its alliance (hasRequestOnFile); `undo` brings it back within UNDO_MS, under the delete's request
 * id. The requester is not told: their own page still says it is waiting.
 */
export function deleteRequest(db: Db, id: number, by: OwnerTrashBy, undo: boolean) {
  const rows = and(eq(accessRequests.id, id), isNull(accessRequests.decision));
  return undo
    ? undoDeleteWhere(db, accessRequests, rows, by)
    : softDeleteWhere(db, accessRequests, rows, by);
}

/**
 * "Approve and make the link", in one transaction: the request is marked approved only while undecided (the
 * row lock makes a second, quick approve wait and then find it decided), and only then is its link made and
 * tied to it. So a second approve makes no link and cancels none, and the request never points at a
 * cancelled invite.
 */
export async function approveRequest(
  db: Db,
  id: number,
  now: Date,
): Promise<{ ok: true; credential: string; expiresAt: Date } | { ok: false; code: "decided" }> {
  return db.transaction(async (raw) => {
    const tx = raw as unknown as Db;
    const [req] = await tx
      .update(accessRequests)
      .set({ decision: "approved", decidedAt: now })
      .where(and(eq(accessRequests.id, id), isNull(accessRequests.decision), live(accessRequests)))
      .returning({ unionId: accessRequests.unionId });
    if (!req) return { ok: false as const, code: "decided" as const };
    const made = await createInvite(tx, req.unionId, now);
    await tx.update(accessRequests).set({ inviteId: made.id }).where(eq(accessRequests.id, id));
    return { ok: true as const, credential: made.credential, expiresAt: made.expiresAt };
  });
}

/** Deletes what is older than KEEP_MS past its end: requests decided or never answered, and closed invites. */
export async function purgeOldInvites(db: Db, now: Date): Promise<void> {
  const before = new Date(now.getTime() - KEEP_MS);
  await db
    .delete(accessRequests)
    .where(
      or(
        and(isNotNull(accessRequests.decidedAt), lt(accessRequests.decidedAt, before)),
        and(isNull(accessRequests.decidedAt), lt(accessRequests.createdAt, before)),
      ),
    );
  await db
    .delete(allianceInvites)
    .where(
      or(
        lt(allianceInvites.usedAt, before),
        lt(allianceInvites.cancelledAt, before),
        lt(allianceInvites.expiresAt, before),
      ),
    );
}
