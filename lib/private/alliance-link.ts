// The alliance link (D177, issue 1054): one secret link per workspace that opens a read-only page of the
// members' board for members without Discord. Officers make, replace and turn it off on Alliance settings;
// only the secret's sha256 is stored, so the link is shown once, when it is made. The page's door,
// `requireLink`, compares the secret with timingSafeEqual and counts every wrong link under the IP (D73's
// limits, 5 per 15 minutes), so a secret cannot be guessed. A LinkAccess opens only `linkView` (board.ts).
import { z } from "zod";

import { IP_LIMIT, IP_WINDOW_MS, secretEquals } from "../auth";
import type { Db } from "../db";
import { sha256 } from "../repo/alliance-invites";
import { allianceLinkBySlug, allianceLinkOf, setAllianceLink } from "../repo/alliance-links";
import { allianceLabelOf, type AllianceLabel } from "../repo/alliances";
import { currentCount, recordFailure } from "../repo/auth-attempts";
import type { WorkspaceFeatures } from "../workspace-features";
import type { WorkspaceAccess } from "./access";
import { featuresBySlug } from "./features";
import { privateLog } from "./log";

/** A link's secret: 32 random bytes in base64url. */
const SECRET = /^[A-Za-z0-9_-]{43}$/;

/** At most this many changes per 15 minutes per workspace: far above officers replacing a link. */
const CHANGES = 30;
const WINDOW_MS = 15 * 60_000;

declare const linkBrand: unique symbol;

/** The alliance link's door: a workspace and its features, nobody in it. No officer or member read takes it. */
export type LinkAccess = {
  readonly ok: true;
  readonly workspaceId: number;
  readonly slug: string;
  readonly features: WorkspaceFeatures;
  /** The alliance's newest tag and name (D133), public on the site; null when nothing names it yet. */
  readonly alliance: AllianceLabel | null;
  readonly [linkBrand]: true;
};

export type LinkRefusal = { readonly ok: false; readonly code: "rate_limited" | "bad_link" };

/** The page's address for a secret, as officers copy it. */
export const linkPath = (slug: string, raw: string) => `/w/${slug}/link?k=${raw}`;

/**
 * The page's door. A refusal for an IP at its limit comes first, before any secret is compared; then an
 * unknown workspace, a turned-off link, or a wrong secret (another workspace's too) counts one failure.
 */
export async function requireLink(
  db: Db,
  slug: string,
  given: string | undefined,
  ip: string,
  now: Date,
): Promise<LinkAccess | LinkRefusal> {
  const ipKey = `w:link:${ip}`;
  if ((await currentCount(db, ipKey, IP_WINDOW_MS, now)) >= IP_LIMIT) {
    return { ok: false, code: "rate_limited" };
  }
  const [row, features] = await Promise.all([
    allianceLinkBySlug(db, slug),
    featuresBySlug(db, slug),
  ]);
  const raw = given ?? "";
  // INVARIANT alliance-link.secret: only the current hash of this workspace's own link opens its page.
  const opens = SECRET.test(raw) && !!row?.tokenHash && secretEquals(sha256(raw), row.tokenHash);
  if (!row || !features || !opens) {
    const count = await recordFailure(db, ipKey, IP_WINDOW_MS, now);
    privateLog("w.link.bad_link", { count });
    return { ok: false, code: "bad_link" };
  }
  const access: Omit<LinkAccess, typeof linkBrand> = {
    ok: true,
    workspaceId: row.workspaceId,
    slug: row.slug,
    features,
    alliance: await allianceLabelOf(db, row.unionId),
  };
  return access as LinkAccess;
}

/** What Alliance settings shows: whether a link works now, and when it was last made or turned off. */
export async function allianceLinkView(db: Db, access: WorkspaceAccess) {
  const row = await allianceLinkOf(db, access.workspaceId);
  return { on: Boolean(row?.tokenHash), rotatedAt: row?.rotatedAt ?? null };
}
export type AllianceLinkView = Awaited<ReturnType<typeof allianceLinkView>>;

/** `make`: a new link, which stops the old one; `off`: no link works. */
export const allianceLinkInput = z.object({ action: z.enum(["make", "off"]) }).strict();
export type AllianceLinkInput = z.infer<typeof allianceLinkInput>;

export type AllianceLinkResult =
  { ok: true; path: string | null; rotatedAt: Date } | { ok: false; code: "rate_limited" };

/** An officer's change: the new link's address (shown once), or null when turned off. */
export async function changeAllianceLink(
  db: Db,
  access: WorkspaceAccess,
  input: AllianceLinkInput,
  now: Date,
): Promise<AllianceLinkResult> {
  const tries = await recordFailure(db, `alliance-link:ws:${access.workspaceId}`, WINDOW_MS, now);
  if (tries > CHANGES) return { ok: false, code: "rate_limited" };
  const raw = await setAllianceLink(
    db,
    access.workspaceId,
    input.action === "make",
    access.user.id,
    now,
  );
  return { ok: true, path: raw && linkPath(access.slug, raw), rotatedAt: now };
}
