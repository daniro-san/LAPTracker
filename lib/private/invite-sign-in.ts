// Signing in through an invite (D130, issue 453): Discord with the scopes `identify guilds`, through D73's one
// callback, the state starting `invite.` so the callback sends it here. Discord's server list is read once,
// on the server, and kept with the invite only as the servers she owns or may manage (dropped when the link
// is used). Once a server is picked, that account keeps the invite; the browser gets a claim cookie for the
// steps after.
// The state names the invite and is kept on it as a hash for 10 minutes, used once (issue 1063, D73
// amendment of 2026-11-30): Discord's answer may open in another browser than the one that started (a phone
// app's own browser hands off to the Discord app, which answers in the phone's browser), and it still signs
// in there.
import { randomBytes } from "node:crypto";

import { analyticsKey } from "../analytics/events";
import { captureServer, sendLater, type InviteFailure } from "../analytics/server";
import { secretEquals } from "../auth";
import type { Db } from "../db";
import {
  claimInvite,
  findInvite,
  setSignInState,
  sha256,
  takeSignInState,
  type InviteRow,
} from "../repo/alliance-invites";
import {
  authorizeUrl,
  discordConfig,
  DiscordFailure,
  exchangeCode,
  misshapen,
  userSchema,
  type DiscordStep,
} from "./discord";
import {
  CLAIM_COOKIE,
  closedWhy,
  INVITE_COOKIE,
  INVITE_COOKIE_MS,
  inviteCookie,
  inviteFrom,
  type CookieJar,
} from "./invite";
import { manageable } from "./invite-discord";
import { logCode, privateLog } from "./log";
import { cookieAttributes } from "./session";
import {
  badState,
  CALLBACK_PATH,
  overLimit,
  STATE_COOKIE,
  STATE_MS,
  type SignInDeps,
  type Step,
} from "./sign-in";

export const INVITE_SCOPES = "identify guilds";
export const INVITE_STATE_PREFIX = "invite.";
const PAGE = "/w/invite";

const clearState = `${STATE_COOKIE}=; ${cookieAttributes(0)}`;
const go = (location: string, cookies: string[] = [clearState]): Step => ({
  kind: "redirect",
  location,
  cookies,
});

/**
 * GET /api/w/invite/login: Discord's page asking for `identify guilds`, with a state that names the invite:
 * `invite.<id>.<32 random bytes>`, its sha256 kept on the invite for 10 minutes (a new sign-in replaces it).
 */
export async function startInviteSignIn(
  db: Db,
  deps: SignInDeps,
  jar: CookieJar,
  origin: string,
): Promise<Step> {
  const config = discordConfig(deps.env);
  if (!config) return go(`${PAGE}?e=not_configured`);
  const row = await inviteFrom(db, jar.get(INVITE_COOKIE)?.value);
  if (!row || closedWhy(row, deps.now)) return go(PAGE);
  const nonce = randomBytes(32).toString("base64url");
  await setSignInState(db, row.id, sha256(nonce), new Date(deps.now.getTime() + STATE_MS));
  const state = `${INVITE_STATE_PREFIX}${row.id}.${nonce}`;
  return go(authorizeUrl(config, `${origin}${CALLBACK_PATH}`, state, false, INVITE_SCOPES));
}

export interface InviteCallback {
  query: URLSearchParams;
  jar: CookieJar;
  ip: string;
  origin: string;
}

const STATE = /^invite\.(\d{1,9})\.([A-Za-z0-9_-]{43})$/;

/**
 * The invite the state names, once its hash matches the stored one in constant time before it expires; the
 * match also clears it, so a state works once. Null otherwise.
 */
async function stateInvite(db: Db, given: string | null, now: Date): Promise<InviteRow | null> {
  const [, id, nonce = ""] = STATE.exec(given ?? "") ?? [];
  if (!id) return null;
  const row = await findInvite(db, Number(id));
  const hash = sha256(nonce);
  if (!row?.signInHash || !row.signInExpiresAt || row.signInExpiresAt <= now) return null;
  if (!secretEquals(hash, row.signInHash)) return null;
  return (await takeSignInState(db, row.id, hash, now)) ? row : null;
}

/** The step that failed and its HTTP status (0: no answer; 200: an answer of the wrong shape). */
type Failed = { failed: DiscordFailure };

/** The failure itself when Discord answered with one, else a 2xx answer of the wrong shape. */
const failedAt = (step: DiscordStep, body: unknown): Failed => ({
  failed: body instanceof DiscordFailure ? body : misshapen(step),
});

/**
 * The account and the servers it may pick, read once with its token; else the step that failed. The user
 * and server reads are retried once after a 429 or a 5xx (lib/private/discord.ts); the code exchange never.
 */
async function readAccount(
  doFetch: typeof fetch,
  config: NonNullable<ReturnType<typeof discordConfig>>,
  code: string,
  redirectUri: string,
) {
  const get = await exchangeCode(doFetch, config, code, redirectUri);
  if (get instanceof DiscordFailure) return { failed: get };
  const me = await get("/users/@me");
  const user = userSchema.safeParse(me);
  if (!user.success) return failedAt("user", me);
  const list = await get("/users/@me/guilds");
  const guilds = manageable(list);
  return guilds ? { ...user.data, guilds } : failedAt("guilds", list);
}

const REASON: Record<DiscordStep, InviteFailure> = {
  token: "discord_token",
  user: "discord_user",
  guilds: "discord_guilds",
  member: "discord_user",
};

/** `ws_invite_failed` after the response (issue 1063): the reason, and a Discord step's status only. */
function countFailure(deps: SignInDeps, reason: InviteFailure, status?: number): void {
  if (!analyticsKey(deps.env)) return;
  const properties = { reason, ...(status !== undefined && { status }) };
  sendLater(() => captureServer(deps.env, deps.fetch, [{ event: "ws_invite_failed", properties }]));
}

/** A state that names no invite's current sign-in: counted as D73's bad state, and in analytics. */
function refusedState(db: Db, deps: SignInDeps, ip: string): Promise<Step> {
  countFailure(deps, "bad_state");
  return badState(db, ip, deps.now);
}

/** A used, cancelled or expired invite goes back to its page; an expired one is counted in analytics. */
function closedStep(row: InviteRow, deps: SignInDeps): Step | null {
  const closed = closedWhy(row, deps.now);
  if (closed === "expired") countFailure(deps, "expired");
  return closed ? go(PAGE) : null;
}

/** A Discord step failed: the code is spent either way, so the page asks for a fresh sign-in. */
function discordFailedFor(row: InviteRow, deps: SignInDeps, failed: DiscordFailure): Step {
  const { step, status } = failed;
  privateLog("w.invite.discord", {
    invite: row.id,
    step: logCode(step),
    status,
    region: logCode(deps.env.VERCEL_REGION ?? "none"),
  });
  countFailure(deps, REASON[step], status);
  return go(`${PAGE}?e=discord`);
}

/**
 * The callback's invite branch: a state that does not name an invite's current sign-in counts like a bad
 * sign-in state (D73); else back to /w/invite. A browser without the link's cookie gets the claim as its
 * invite cookie (`c.`), so the steps after go on there.
 */
export async function finishInviteSignIn(
  db: Db,
  deps: SignInDeps,
  input: InviteCallback,
): Promise<Step> {
  const limited = await overLimit(db, input.ip, deps.now);
  if (limited) return limited;
  const row = await stateInvite(db, input.query.get("state"), deps.now);
  if (!row) return refusedState(db, deps, input.ip);
  const config = discordConfig(deps.env);
  if (!config) return go(`${PAGE}?e=not_configured`);
  const closed = closedStep(row, deps);
  if (closed) return closed;
  const code = input.query.get("code");
  if (input.query.has("error") || !code) return go(`${PAGE}?e=denied`);
  const account = await readAccount(deps.fetch, config, code, `${input.origin}${CALLBACK_PATH}`);
  if ("failed" in account) return discordFailedFor(row, deps, account.failed);
  const { guilds } = account;
  const claim = randomBytes(32).toString("base64url");
  const who = { discordId: account.id, name: account.name, claimHash: sha256(claim), guilds };
  // INVARIANT invite.one-account: once a server is picked, only the account that picked it goes on.
  if (!(await claimInvite(db, row.id, who, deps.now))) {
    privateLog("w.invite.other_account", { invite: row.id });
    return go(`${PAGE}?e=claimed`);
  }
  privateLog("w.invite.signed_in", { invite: row.id, servers: guilds.length });
  const cookies = [clearState, `${CLAIM_COOKIE}=${claim}; ${cookieAttributes(INVITE_COOKIE_MS)}`];
  const own = await inviteFrom(db, input.jar.get(INVITE_COOKIE)?.value);
  if (own?.id !== row.id) cookies.push(inviteCookie(`c.${row.id}.${claim}`));
  return go(PAGE, cookies);
}
