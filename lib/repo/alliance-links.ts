// alliance_links (D177, issue 1054): the alliance link's one row per workspace, plain reads and writes. The
// link's secret is made here and returned once; only its sha256 is stored.
import { eq } from "drizzle-orm";

import type { Db } from "../db";
import { workspaces } from "../schema";
import { allianceLinks } from "../schema-board";
import { secret, sha256 } from "./alliance-invites";

/** The workspace's link row: its hash (null while off) and when it was last made or turned off. */
export async function allianceLinkOf(db: Db, workspaceId: number) {
  const [row] = await db
    .select({ tokenHash: allianceLinks.tokenHash, rotatedAt: allianceLinks.rotatedAt })
    .from(allianceLinks)
    .where(eq(allianceLinks.workspaceId, workspaceId));
  return row ?? null;
}

/** The workspace with this address and its link's hash; null when no workspace has it. */
export async function allianceLinkBySlug(db: Db, slug: string) {
  const [row] = await db
    .select({
      workspaceId: workspaces.id,
      unionId: workspaces.unionId,
      slug: workspaces.slug,
      tokenHash: allianceLinks.tokenHash,
    })
    .from(workspaces)
    .leftJoin(allianceLinks, eq(allianceLinks.workspaceId, workspaces.id))
    .where(eq(workspaces.slug, slug));
  return row ?? null;
}

/**
 * A new secret for the workspace (`on`), or none (`off`): one upsert, so the old hash is gone in the same
 * write. Returns the new secret, which is never stored, or null when turned off.
 */
export async function setAllianceLink(
  db: Db,
  workspaceId: number,
  on: boolean,
  by: number,
  now: Date,
): Promise<string | null> {
  const raw = on ? secret() : null;
  const set = { tokenHash: raw && sha256(raw), rotatedAt: now, rotatedBy: by };
  await db
    .insert(allianceLinks)
    .values({ workspaceId, ...set })
    .onConflictDoUpdate({ target: allianceLinks.workspaceId, set });
  return raw;
}
