// The workspace's doors (D71, D96, D105): `requireWorkspace` (a checked officer session) and `officerAccess`
// (the Discord command, after its signature and officer checks) are the only makers of a WorkspaceAccess,
// through `grant`. Every private query takes one, so the workspace id never comes from a request. A member's
// session never gets one: `requireBoard` gives it a BoardAccess, which opens only the members' board.
// A read-only seat (D181) passes both doors only for a page's render or one of SEAT_READS; any other request
// is refused here, before its route does anything.
import type { Db } from "../db";
import { endpointHash } from "../push";
import { allianceLabelOf, type AllianceLabel } from "../repo/alliances";
import { deleteDevice } from "../repo/push";
import {
  deleteSession,
  findSession,
  findWorkspaceBySlug,
  touchSession,
  type WorkspaceRow,
} from "../repo/workspaces";
import { Refused } from "../route";
import type { WorkspaceFeatures } from "../workspace-features";
import { featuresBySlug } from "./features";
import {
  CHECK_MS,
  hashToken,
  RENEW_MS,
  SEEN_EVERY_MS,
  revokeSession,
  sessionState,
  sessionToken,
} from "./session";

declare const accessBrand: unique symbol;

export type WorkspaceAccess = {
  readonly ok: true;
  readonly workspaceId: number;
  readonly unionId: number;
  readonly slug: string;
  /** "Delete this workspace" (D125): when the daily job deletes it, or null when no deletion is asked. */
  readonly purgeAfter: Date | null;
  /** displayName: the name the officer chose, else the one from Discord. playerUid: "This is me" (issue 334). */
  readonly user: {
    readonly id: number;
    readonly displayName: string | null;
    readonly playerUid: number | null;
  };
  /** The features the owner has on for this workspace, and its daily caps (D126). */
  readonly features: WorkspaceFeatures;
  /** The alliance's newest tag and name (D133: from the ranks board); null when nothing names it yet. */
  readonly alliance: AllianceLabel | null;
  /** D181: a read-only seat's session, on a page's render or one of SEAT_READS: the page hides its controls. */
  readonly readOnly: boolean;
  readonly [accessBrand]: true;
};

/**
 * no_workspace: no workspace has this slug. signed_out: no cookie, or no session for it.
 * other_workspace: the session belongs to another workspace. expired: past its end (seven days, or the
 * allowlist expiry), or its Discord role check is too old (D99), so a silent Discord re-authorisation
 * follows. blocked: the account is blocked in this workspace. member: a member's session, which opens
 * only the members' board (D105).
 */
export type Refusal = {
  readonly ok: false;
  readonly reason:
    "no_workspace" | "signed_out" | "other_workspace" | "expired" | "blocked" | "member";
};

declare const boardBrand: unique symbol;

/**
 * The members' board's door (D105): a member's session, or an officer's looking at what members see. It
 * carries no WorkspaceAccess, so no officer read takes it.
 */
export type BoardAccess = {
  readonly ok: true;
  readonly workspaceId: number;
  readonly unionId: number;
  readonly slug: string;
  /** The workspace's Discord server, for the link to it. */
  readonly guildId: string;
  /** "Delete this workspace" (D125): when the daily job deletes it, or null when no deletion is asked. */
  readonly purgeAfter: Date | null;
  /** True for an officer's session: the board shows the officer's way back to the desk. */
  readonly officer: boolean;
  readonly name: string | null;
  /** The workspace user: the pseudonymous analytics id (D115), and the one row a member's own link writes. */
  readonly userId: number;
  /** The name Discord gave at the last sign-in (the server nickname first), for the D74 matcher (D142). */
  readonly discordName: string | null;
  /** "This is me" (D87, D142): the player this person says they are, and whether an officer approved it. */
  readonly player: { readonly uid: number; readonly approved: boolean } | null;
  /** D126: the board itself, and its notices, can be turned off. */
  readonly features: WorkspaceFeatures;
  /** The alliance's newest tag and name (D133); null when nothing names it yet. */
  readonly alliance: AllianceLabel | null;
  readonly [boardBrand]: true;
};

/**
 * What a request asks for, for the read-only seat (D181): a page's render (`pageReader`), or an API
 * request's method and path (`requestCookies`).
 */
export type Asks = { readonly method: string; readonly path: string } | "page";

/** What Next's `cookies()` returns, reduced to the one call made here, and what the request asks for. */
export interface CookieReader {
  get(name: string): { value: string } | undefined;
  /** Unset: treated as a write, so a read-only seat is refused. */
  readonly asks?: Asks;
}

/** A page's jar (Next's `cookies()`), for the doors: a page's render only reads (the desk has no Server Actions). */
export const pageReader = (jar: CookieReader): CookieReader => ({
  get: (name) => jar.get(name),
  asks: "page",
});

/**
 * INVARIANT workspace.read-only-reads: the only API requests a read-only seat is served (D181), by method and
 * path below `/api/w/<slug>`. Each changes nothing, spends nothing and exports nothing. Every other request,
 * a route added later included, is refused until it is listed here.
 */
const SEAT_READS: readonly (readonly ["GET" | "POST", RegExp])[] = [
  ["GET", /^\/activity$/],
  ["GET", /^\/members\/-?\d+$/],
  ["GET", /^\/read-status$/],
  ["GET", /^\/profile$/],
  ["GET", /^\/thefts$/],
  ["GET", /^\/insights\/kvk-map$/],
  // One member's timeline on the KvK map: a read, sent as a POST so the uid is never in an address.
  ["POST", /^\/insights\/kvk-map$/],
];

/** Whether a read-only seat may make this request of workspace `slug` (D181): a page, or one of SEAT_READS. */
export function seatMay(asks: Asks | undefined, slug: string): boolean {
  if (asks === "page") return true;
  if (!asks) return false;
  const method = asks.method === "HEAD" ? "GET" : asks.method;
  // A notice's picture, shown on the pages the seat may open.
  if (method === "GET" && /^\/img\/notice\/\d+$/.test(asks.path)) return true;
  const base = `/api/w/${slug}/`;
  if (!asks.path.startsWith(base)) return false;
  const rest = asks.path.slice(base.length - 1);
  return SEAT_READS.some(([m, path]) => m === method && path.test(rest));
}

/** The read-only seat's refusal (D181): thrown, so no route answers it as anything else; 403 read_only. */
function seatCheck(tier: string, cookies: CookieReader, slug: string): void {
  // INVARIANT workspace.read-only-seat: a read-only seat changes nothing and exports nothing (D181).
  if (tier === "read_only" && !seatMay(cookies.asks, slug)) throw new Refused(403, "read_only");
}

type Session = NonNullable<Awaited<ReturnType<typeof findSession>>>;
type Refuse = (reason: Refusal["reason"]) => Refusal;
const refuse: Refuse = (reason) => ({ ok: false, reason });

/** The workspace and this browser's session of it, whatever the session's state and tier. */
async function openSession(
  db: Db,
  slug: string,
  cookies: CookieReader,
): Promise<
  | {
      workspace: WorkspaceRow;
      session: Session;
      features: WorkspaceFeatures;
      alliance: AllianceLabel | null;
    }
  | Refusal
> {
  const token = sessionToken(cookies, slug)?.value;
  // The reads at once; the refusals keep their order (no workspace, then no session).
  const [workspace, session, features] = await Promise.all([
    findWorkspaceBySlug(db, slug),
    token ? findSession(db, hashToken(token)) : null,
    featuresBySlug(db, slug),
  ]);
  if (!workspace || !features) return refuse("no_workspace");
  if (!session) return refuse("signed_out");
  // INVARIANT workspace.session-bound: a session of one workspace opens no other.
  if (session.workspaceId !== workspace.id) return refuse("other_workspace");
  // The label only for a session of this workspace, from the row just read (issue 509).
  const alliance = await allianceLabelOf(db, workspace.unionId);
  return { workspace, session, features, alliance };
}

/** Why a found session is not served at `now` (ended, blocked, its role check too old), or null. */
async function servedOrNot(
  db: Db,
  workspace: WorkspaceRow,
  session: Session,
  now: Date,
  checkWithin: number,
): Promise<Refusal | null> {
  const state = sessionState(session, now, checkWithin);
  if (state === "ended") {
    await deleteSession(db, workspace.id, session.tokenHash);
    return refuse("expired");
  }
  if (session.blocked) return refuse("blocked");
  // INVARIANT workspace.role-recheck: no request is served on a role check older than CHECK_MS. The row
  // stays, so the sign-in that confirms the role again renews this same session.
  return state === "stale" ? refuse("expired") : null;
}

/**
 * `checkWithin`: how old the session's Discord role check may be. The API routes keep the default, 24
 * hours; pages pass RENEW_MS (23 hours), so they renew the check before the API would refuse it (D99).
 */
export async function requireWorkspace(
  db: Db,
  slug: string,
  cookies: CookieReader,
  now: Date,
  checkWithin = CHECK_MS,
): Promise<WorkspaceAccess | Refusal> {
  const found = await openSession(db, slug, cookies);
  if ("ok" in found) return found;
  const { workspace, session, features, alliance } = found;
  // INVARIANT workspace.member-board-only: only an officer's session (or a read-only seat's, D181) opens an
  // officer page, route or API; a member's, or any other tier, does not (D105).
  if (session.tier !== "officer" && session.tier !== "read_only") return refuse("member");
  const refusal = await servedOrNot(db, workspace, session, now, checkWithin);
  if (refusal) return refusal;
  seatCheck(session.tier, cookies, slug);
  // "On the desk now" (D108): an officer's request marks the session seen, at most once a minute.
  const since = new Date(now.getTime() - SEEN_EVERY_MS);
  if (!session.seenAt || session.seenAt < since) {
    await touchSession(db, session.tokenHash, now, since);
  }
  return grant(
    workspace,
    {
      id: session.userId,
      displayName: session.chosenName ?? session.displayName,
      playerUid: session.playerUid,
    },
    features,
    alliance,
    session.tier === "read_only",
  );
}

/**
 * The members' board (D105): a member's session is served for 24 hours after its role check (CHECK_MS),
 * then the page sends it through Discord silently, which confirms the member role again or ends the
 * session (amended 2026-11-17). With no member role set, a member's session is not served at all and goes
 * the same way. An officer's keeps its page rule (RENEW_MS, D99), so the officer's trip through Discord
 * comes as on the desk.
 */
export async function requireBoard(
  db: Db,
  slug: string,
  cookies: CookieReader,
  now: Date,
): Promise<BoardAccess | Refusal> {
  const found = await openSession(db, slug, cookies);
  if ("ok" in found) return found;
  const { workspace, session, features, alliance } = found;
  // A read-only seat looks at the board as an officer does, and writes nothing there either (D181).
  const officer = session.tier !== "member";
  // INVARIANT workspace.member-recheck: a member's role is confirmed again at least once a day, and no
  // member's session is served while the workspace has no member role.
  const closed = !officer && workspace.memberRoleIds.length === 0;
  const within = officer ? RENEW_MS : closed ? 0 : CHECK_MS;
  const refusal = await servedOrNot(db, workspace, session, now, within);
  if (refusal) return refusal;
  seatCheck(session.tier, cookies, slug);
  const fields: Omit<BoardAccess, typeof boardBrand> = {
    ok: true,
    workspaceId: workspace.id,
    unionId: workspace.unionId,
    slug: workspace.slug,
    guildId: workspace.discordGuildId,
    purgeAfter: workspace.purgeAfter,
    officer,
    name: session.chosenName ?? session.displayName,
    userId: session.userId,
    discordName: session.displayName,
    player:
      session.playerUid === null
        ? null
        : { uid: session.playerUid, approved: session.playerLink === "approved" },
    features,
    alliance,
  };
  return fields as BoardAccess;
}

declare const meBrand: unique symbol;

/**
 * A member's own page (D142): the board's door and an approved link. The uid is the link's, never the
 * request's; every read behind it takes this one uid of the workspace's own alliance.
 */
export type MeAccess = {
  readonly workspaceId: number;
  readonly unionId: number;
  readonly uid: number;
  readonly [meBrand]: true;
};

/**
 * INVARIANT me.link-approved: only an approved link opens the member's own data; a pending one opens nothing.
 * A member's link is approved only by an officer (D142, amended 2026-11-21).
 */
export function meAccess(board: BoardAccess): MeAccess | null {
  if (!board.player?.approved) return null;
  const fields = { workspaceId: board.workspaceId, unionId: board.unionId, uid: board.player.uid };
  return fields as MeAccess;
}

type Granted = Omit<
  WorkspaceAccess,
  "ok" | "user" | "features" | "alliance" | "readOnly" | typeof accessBrand
>;

/** The one place the brand is set: a workspace, the person who passed its door, and its features. */
function grant(
  workspace: { id: number; unionId: number; slug: string; purgeAfter?: Date | null },
  user: WorkspaceAccess["user"],
  features: WorkspaceFeatures,
  alliance: AllianceLabel | null,
  readOnly = false,
): WorkspaceAccess {
  const fields: Granted &
    Pick<WorkspaceAccess, "ok" | "user" | "features" | "alliance" | "readOnly"> = {
    ok: true,
    workspaceId: workspace.id,
    unionId: workspace.unionId,
    slug: workspace.slug,
    purgeAfter: workspace.purgeAfter ?? null,
    user,
    features,
    alliance,
    readOnly,
  };
  return fields as WorkspaceAccess;
}

/**
 * The Discord command's door (D96): the workspace of the interaction's server and an officer who passed
 * its rule (leadership role or allowlist, D71) on a signature-checked interaction. The name is the one the
 * officer chose in the desk, else Discord's; "This is me" is their linked player (issue 334).
 */
export function officerAccess(
  workspace: { id: number; unionId: number; slug: string },
  officer: {
    id: number;
    displayName: string | null;
    chosenName: string | null;
    playerUid: number | null;
  },
  features: WorkspaceFeatures,
  alliance: AllianceLabel | null = null,
): WorkspaceAccess {
  return grant(
    workspace,
    {
      id: officer.id,
      displayName: officer.chosenName ?? officer.displayName,
      playerUid: officer.playerUid,
    },
    features,
    alliance,
  );
}

/**
 * Sign out: ends this browser's session, only when it is a valid one of this workspace. Returns the name of
 * the cookie that carried it, to clear (D131), or null. `endpoint`: this browser's push subscription, whose
 * notifications for this person go with the session (D148).
 */
export async function signOut(
  db: Db,
  slug: string,
  cookies: CookieReader,
  now: Date,
  endpoint?: string,
): Promise<string | null> {
  // A session waiting for its role check (D99) can still be ended, and so can a member's (D105).
  const found = await openSession(db, slug, cookies);
  const carried = sessionToken(cookies, slug);
  if ("ok" in found || !carried) return null;
  const { workspace, session } = found;
  if (await servedOrNot(db, workspace, session, now, Number.POSITIVE_INFINITY)) return null;
  await revokeSession(db, workspace.id, carried.value);
  if (endpoint) {
    const device = { workspaceId: workspace.id, userId: session.userId };
    await deleteDevice(db, { ...device, endpointHash: endpointHash(endpoint) });
  }
  return carried.name;
}
