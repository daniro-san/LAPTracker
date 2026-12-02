// The Discord sign-in round trip (D71, D73, D99). Login: a random `state` (it carries the slug and the page
// to return to) in a 10-minute __Host- cookie, then Discord's authorize page. Callback, one fixed path for
// every workspace: the state compared in constant time (a mismatch counts in auth_attempts), the code
// exchanged, the member's roles read, and the session renewed or made when a role is a leadership role or
// the account is on the allowlist. Someone in the workspace's Discord server who holds one of its member
// roles gets a member's session, which opens only the members' board (D105, amended 2026-11-17); anyone
// else is refused. Any other ending drops the browser's session of that workspace.
import { randomBytes } from "node:crypto";

import { analyticsKey, SIGNED_IN_HASH } from "../analytics/events";
import {
  captureServer,
  sendLater,
  type ServerEvent,
  type SignInFailure,
  type SignInVia,
} from "../analytics/server";
import { IP_LIMIT, IP_WINDOW_MS, secretEquals } from "../auth";
import type { Db } from "../db";
import type { Env } from "../env";
import { currentCount, recordFailure } from "../repo/auth-attempts";
import { deletePersonDevices } from "../repo/push";
import {
  findWorkspaceBySlug,
  findWorkspaceUser,
  recordSignIn,
  WORKSPACE_SLUG,
  type SessionTier,
  type WorkspaceRow,
  type WorkspaceUserRow,
} from "../repo/workspaces";
import type { CookieReader } from "./access";
import { authorizeUrl, discordConfig, readMember, type DiscordMember } from "./discord";
import { privateLog } from "./log";
import { cookieAttributes, renewOrCreate, revokeSession, sessionToken } from "./session";

export const STATE_COOKIE = "__Host-lap_ws_state";
export const STATE_MS = 10 * 60_000;
export const CALLBACK_PATH = "/api/w/auth/callback";
export const SLUG = WORKSPACE_SLUG;
/** A return path longer than this is dropped (Home is used). */
const MAX_RETURN = 512;
/** Only for parsing: a path that leaves this origin is refused. */
const PROBE = "https://return.invalid";

export interface SignInDeps {
  env: Env;
  fetch: typeof fetch;
  now: Date;
}

/**
 * Where the browser goes next and the cookies set on the way; or a refusal with no redirect. For PostHog
 * (issue 781), a redirect says when it ends the sign-in without a session (`failure`) and when it goes to
 * Discord's authorize page (`authorize`), never read back from the URL, which may hold a user's return path.
 */
export type Step =
  | {
      kind: "redirect";
      location: string;
      cookies: string[];
      failure?: SignInFailure;
      authorize?: true;
    }
  | { kind: "refused"; status: 400 | 429; code: "bad_state" | "rate_limited" };

/** A redirect's PostHog marks (issue 781). */
export type StepMarks = { failure?: SignInFailure; authorize?: true };

const clearState = `${STATE_COOKIE}=; ${cookieAttributes(0)}`;
const go = (location: string, cookies: string[] = [clearState], marks: StepMarks = {}): Step => ({
  kind: "redirect",
  location,
  cookies,
  ...marks,
});
/** A redirect that ends the sign-in without a session, for `reason` (issue 781). */
const fail = (location: string, failure: SignInFailure): Step =>
  go(location, undefined, { failure });

/**
 * The page to return to after sign-in (ADV-7), or null: only a path of this same workspace, `/w/<slug>`
 * or below it, with its query and without its fragment. A scheme, another host (`//x`, `/\x`), a path
 * that `..` takes out of the workspace, or another slug is refused.
 */
export function returnPath(slug: string, raw: string | null | undefined): string | null {
  if (!raw || raw.length > MAX_RETURN || !raw.startsWith("/") || /[\\\s]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw, PROBE);
  } catch {
    return null;
  }
  const home = `/w/${slug}`;
  if (url.origin !== PROBE) return null;
  if (url.pathname !== home && !url.pathname.startsWith(`${home}/`)) return null;
  return `${url.pathname}${url.search}`;
}

export async function startSignIn(
  db: Db,
  deps: SignInDeps,
  slug: string,
  origin: string,
  silent: boolean,
  next?: string | null,
): Promise<Step> {
  const config = discordConfig(deps.env);
  if (!config) return fail(`/w/${slug}?e=not_configured`, "not_configured");
  if (!(await findWorkspaceBySlug(db, slug))) return go(`/w/${slug}`);
  const back = returnPath(slug, next);
  const random = randomBytes(32).toString("base64url");
  const state = `${slug}.${random}${back ? `.${Buffer.from(back).toString("base64url")}` : ""}`;
  const location = authorizeUrl(config, `${origin}${CALLBACK_PATH}`, state, silent);
  return go(location, [`${STATE_COOKIE}=${state}; ${cookieAttributes(STATE_MS)}`], {
    authorize: true,
  });
}

export interface CallbackInput {
  query: URLSearchParams;
  stateCookie: string | undefined;
  /** The browser's cookies: its session of the workspace, if any, is renewed in place when the role holds. */
  cookies: CookieReader;
  ip: string;
  origin: string;
}

/** D73: at the IP's limit the callback answers 429 before it reads the state. */
export async function overLimit(db: Db, ip: string, now: Date): Promise<Step | null> {
  // INVARIANT workspace.state-rate-limit: bad states share the PIN limits (5 per IP per 15 min).
  const over = (await currentCount(db, `w:ip:${ip}`, IP_WINDOW_MS, now)) >= IP_LIMIT;
  return over ? { kind: "refused", status: 429, code: "rate_limited" } : null;
}

/** D73: a state that does not hold is counted under the IP and refused. */
export async function badState(db: Db, ip: string, now: Date): Promise<Step> {
  const count = await recordFailure(db, `w:ip:${ip}`, IP_WINDOW_MS, now);
  privateLog("w.state_bad", { count });
  return { kind: "refused", status: 400, code: "bad_state" };
}

/**
 * D73's state rule for the workspace's and the chooser's sign-in (D131): past the IP's limit, or a state that
 * is not the cookie's (counted), is refused. A state with no cookie at all came back in another browser
 * (issue 1063: a phone app's own browser hands Discord to its app, whose answer opens in the phone's
 * browser) or after the cookie's 10 minutes: it guesses nothing, so it is not counted, and `retry`, the
 * sign-in page, says so and starts again in this browser.
 */
export async function stateRefusal(
  db: Db,
  input: Pick<CallbackInput, "query" | "stateCookie" | "ip">,
  now: Date,
  retry: string,
): Promise<Step | null> {
  const limited = await overLimit(db, input.ip, now);
  if (limited) return limited;
  const given = input.query.get("state");
  if (input.stateCookie && given && secretEquals(given, input.stateCookie)) return null;
  if (!input.stateCookie && given) return fail(`${retry}?e=browser`, "browser");
  return badState(db, input.ip, now);
}

/** The slug and the return path a state carries; null for a slug that cannot be one. */
function stateParts(given: string): { slug: string; back: string | null } | null {
  const [slug = "", , packed] = given.split(".");
  if (!SLUG.test(slug)) return null;
  const back = packed ? returnPath(slug, Buffer.from(packed, "base64url").toString()) : null;
  return { slug, back };
}

/**
 * The sign-in page to start again on: the state's workspace, or the chooser at /w. The slug is used here
 * before the state is checked, only to name that page.
 */
function retryPage(given: string): string {
  const slug = stateParts(given)?.slug;
  return slug ? `/w/${slug}` : "/w";
}

export async function finishSignIn(db: Db, deps: SignInDeps, input: CallbackInput): Promise<Step> {
  const given = input.query.get("state") ?? "";
  const refused = await stateRefusal(db, input, deps.now, retryPage(given));
  if (refused) return refused;
  const state = stateParts(given);
  if (!state) return badState(db, input.ip, deps.now);
  const { slug } = state;
  const config = discordConfig(deps.env);
  if (!config) return fail(`/w/${slug}?e=not_configured`, "not_configured");
  const workspace = await findWorkspaceBySlug(db, slug);
  if (!workspace) return go(`/w/${slug}`);
  const token = sessionToken(input.cookies, slug)?.value;
  // INVARIANT workspace.renewal-or-out: a trip through Discord that does not end in admit() ends the
  // browser's session here, so a page whose session waits for its check shows the sign-in, not a loop.
  const out = async (location: string, failure: SignInFailure) => {
    if (token) await revokeSession(db, workspace.id, token);
    return fail(location, failure);
  };
  const code = input.query.get("code");
  if (input.query.has("error") || !code) return out(`/w/${slug}?e=denied`, "denied");

  const member = await readMember(
    deps.fetch,
    config,
    code,
    `${input.origin}${CALLBACK_PATH}`,
    workspace.discordGuildId,
  );
  if (!member.ok) {
    privateLog(`w.${member.code}`, { workspace: workspace.id });
    return out(`/w/${slug}?e=discord`, "discord");
  }
  const refusal = await refusalFor(db, workspace, member, deps.now);
  if (refusal.why) {
    // D148: whoever left the server, lost the role or was blocked gets no more notifications from here.
    await deletePersonDevices(db, workspace.id, member.userId);
    privateLog("w.no_access", { workspace: workspace.id });
    // Issue 781: every no-access reason is a sign-in failure code; tsc fails if the lists drift.
    return out(
      `/w/${workspace.slug}/no-access?why=${refusal.why}`,
      refusal.why satisfies SignInFailure,
    );
  }
  const made = await admit(db, workspace, member, refusal, {
    now: deps.now,
    token,
    back: state.back,
  });
  return landing(deps.env, made.home, [made.cookie]);
}

/**
 * The redirect after a sign-in, with the session cookies it made. With analytics on and a session made, a
 * fragment that never reaches a server: the page counts the sign-in and removes it (D77). A renewal is not
 * a sign-in.
 */
export function landing(env: Env, to: string, cookies: (string | null)[]): Step {
  const made = cookies.filter((c): c is string => c !== null);
  const hash = made.length > 0 && analyticsKey(env) !== undefined ? SIGNED_IN_HASH : "";
  return go(`${to}${hash}`, [clearState, ...made]);
}

/** Why a step ends the sign-in without a session (issue 781): a refusal's code or the redirect's mark. */
export function signInFailure(step: Step): SignInFailure | null {
  return step.kind === "refused" ? step.code : (step.failure ?? null);
}

/**
 * The sign-in's PostHog events (issue 781), after the response: `ws_sign_in_started` when `start` is given
 * (the login routes) and the step goes to Discord, `ws_sign_in_failed` when the step ends without a session.
 * Codes only: no slug, no id.
 */
export function countSignIn(
  ctx: Pick<SignInDeps, "env" | "fetch">,
  via: SignInVia,
  step: Step,
  start?: { silent: boolean },
): void {
  if (!analyticsKey(ctx.env)) return;
  const reason = signInFailure(step);
  const events: ServerEvent[] = [
    ...(start && step.kind === "redirect" && step.authorize
      ? [{ event: "ws_sign_in_started" as const, properties: { via, ...start } }]
      : []),
    ...(reason ? [{ event: "ws_sign_in_failed" as const, properties: { via, reason } }] : []),
  ];
  if (events.length > 0) sendLater(() => captureServer(ctx.env, ctx.fetch, events));
}

/**
 * Why an account gets no access, in the words the no-access page explains. no_role: in the server with
 * neither a leadership role nor a member role. board_closed: the same, while the workspace has no member
 * role set, so nobody gets the members' board (D105, amended 2026-11-17).
 */
export type NoAccess = "not_member" | "no_role" | "board_closed" | "allowlist_expired" | "blocked";

/** null: let in, through a leadership role or an allowlist entry that has not expired. */
export function refusalOf(
  known: WorkspaceUserRow | null,
  viaRole: boolean,
  notMember: boolean,
  now: Date,
): NoAccess | null {
  if (known?.blocked) return "blocked";
  if (viaRole) return null;
  if (known?.allowlisted) {
    const expires = known.allowlistExpiresAt;
    return expires === null || expires.getTime() > now.getTime() ? null : "allowlist_expired";
  }
  return notMember ? "not_member" : "no_role";
}

export type Admission = { why: null; endsBy: Date | null; viaRole: boolean; tier: SessionTier };

/**
 * D180: the desk a person who passed gets. A leadership role gives the officer's, whatever the allowlist
 * says; an allowlist entry gives its seat: the officer's desk, or the read-only seat.
 */
export function deskTier(
  known: WorkspaceUserRow | null,
  viaRole: boolean,
): "officer" | "read_only" {
  return !viaRole && known?.allowlistSeat === "read_only" ? "read_only" : "officer";
}

/** Whether the member's roles (null: not in the server) include one of `ids`. */
const holdsAny = (roles: string[] | null, ids: string[]) =>
  roles?.some((r) => ids.includes(r)) ?? false;

/** The refusal, or the session's tier and the end the allowlist puts on it (null otherwise). */
export async function refusalFor(
  db: Db,
  workspace: WorkspaceRow,
  member: Extract<DiscordMember, { ok: true }>,
  now: Date,
): Promise<{ why: NoAccess } | Admission> {
  const known = await findWorkspaceUser(db, workspace.id, member.userId);
  const viaRole = holdsAny(member.roles, workspace.leaderRoleIds);
  const why = refusalOf(known, viaRole, member.roles === null, now);
  // INVARIANT workspace.member-tier: in the server, not blocked, not an officer (no leadership role, no
  // allowlist entry that still runs), and holding one of the workspace's member roles: the members' board
  // only (D105, amended 2026-11-17). With no member role set, nobody gets it.
  if (why && why !== "blocked" && holdsAny(member.roles, workspace.memberRoleIds)) {
    return { why: null, endsBy: null, viaRole: false, tier: "member" };
  }
  if (why === "no_role" && workspace.memberRoleIds.length === 0) return { why: "board_closed" };
  if (why) return { why };
  // INVARIANT workspace.allowlist-cap: let in only by the allowlist, the session ends with the entry.
  const endsBy = viaRole ? null : (known?.allowlistExpiresAt ?? null);
  return { why: null, endsBy, viaRole, tier: deskTier(known, viaRole) };
}

/**
 * The person passed: stored, and the browser's session of this workspace renewed or made. Returns the cookie
 * to set (null when the browser's stays) and where to land: `back` (the page asked for) or the desk for an
 * officer, always the board for a member (D105).
 */
export async function admit(
  db: Db,
  workspace: WorkspaceRow,
  member: Extract<DiscordMember, { ok: true }>,
  { endsBy, viaRole, tier }: Admission,
  o: { now: Date; token: string | undefined; back: string | null },
): Promise<{ cookie: string | null; home: string }> {
  // Only people who get in are stored: a refused account leaves no row.
  const userId = await recordSignIn(db, workspace.id, member.userId, member.displayName, o.now);
  // D148: notifications are for officers; one who is a member now has none left here.
  if (tier === "member") await deletePersonDevices(db, workspace.id, member.userId);
  const ids = { slug: workspace.slug, workspaceId: workspace.id, workspaceUserId: userId, tier };
  const cookie = await renewOrCreate(db, o.token, ids, o.now, endsBy);
  privateLog(cookie ? "w.sign_in" : "w.renewed", {
    workspace: workspace.id,
    via_role: viaRole ? 1 : 0,
    member: tier === "member" ? 1 : 0,
  });
  const home =
    tier === "member" ? `/w/${workspace.slug}/board` : (o.back ?? `/w/${workspace.slug}`);
  return { cookie, home };
}
