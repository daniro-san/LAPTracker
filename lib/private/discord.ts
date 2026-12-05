// Discord OAuth for the workspace (D71): two fetch calls after the code exchange, no bot, no dependency.
// The API base comes from DISCORD_API_BASE_URL (default https://discord.com/api), so tests and the local
// e2e point it at a stub (D73); lib/http-discord puts every call on API v10 (issue 1248). Discord's answers
// are parsed at this boundary; tokens are never stored.
import { z } from "zod";

import type { Env } from "../env";
import { discordApi, discordAuthorizeUrl, type DiscordInit } from "../http-discord";
import { logCode, privateLog } from "./log";

export const SCOPES = "identify guilds.members.read";
const TIMEOUT_MS = 10_000;

export interface DiscordConfig {
  clientId: string;
  clientSecret: string;
  /** DISCORD_API_BASE_URL, as configured. */
  baseUrl: string;
}

/** null while DISCORD_CLIENT_ID or DISCORD_CLIENT_SECRET is unset: the app runs, sign-in is off. */
export function discordConfig(env: Env): DiscordConfig | null {
  if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET) return null;
  return {
    clientId: env.DISCORD_CLIENT_ID,
    clientSecret: env.DISCORD_CLIENT_SECRET,
    baseUrl: env.DISCORD_API_BASE_URL,
  };
}

/** `silent`: prompt=none, the re-authorisation after 24 hours that asks the officer nothing. */
export function authorizeUrl(
  config: DiscordConfig,
  redirectUri: string,
  state: string,
  silent: boolean,
  scope: string = SCOPES,
): string {
  const query = new URLSearchParams({
    client_id: config.clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    scope,
    state,
    prompt: silent ? "none" : "consent",
  });
  return discordAuthorizeUrl(config.baseUrl, query);
}

const tokenSchema = z.object({ access_token: z.string().min(1) });
/** Who the account is: its id and the name to show (Discord's display name, else its username). */
export const userSchema = z
  .object({
    id: z.string().regex(/^\d{1,20}$/),
    username: z.string(),
    global_name: z.string().nullish(),
  })
  .transform((u) => ({ id: u.id, name: u.global_name ?? u.username }));
const memberSchema = z.object({ nick: z.string().nullish(), roles: z.array(z.string()) });

export type DiscordMember =
  | {
      ok: true;
      userId: string;
      displayName: string;
      /** null: the account is not in the workspace's Discord server. */
      roles: string[] | null;
    }
  | { ok: false; code: "discord_token" | "discord_user" | "discord_member" };

const NOT_FOUND = Symbol("404");
/** The longest wait a 429's `retry-after` gets before the one retry; without one, half a second. */
const RETRY_MAX_MS = 2_000;
const RETRY_DEFAULT_MS = 500;

export type DiscordStep = "token" | "user" | "guilds" | "member";

/** A Discord read that failed: which step and its HTTP status (0: no answer). Never the body. */
export class DiscordFailure {
  constructor(
    readonly step: DiscordStep,
    readonly status: number,
  ) {}
}

const stepOf = (path: string): DiscordStep =>
  path.endsWith("/oauth2/token")
    ? "token"
    : path.endsWith("/member")
      ? "member"
      : path.endsWith("/guilds")
        ? "guilds"
        : "user";

/** Discord's `error` (OAuth) or `code` (API) from a JSON error; null for anything else. */
function errorCode(body: unknown): string | null {
  const said = (body && typeof body === "object" ? body : {}) as {
    error?: unknown;
    code?: unknown;
  };
  if (typeof said.error === "string") return said.error;
  return typeof said.code === "number" ? `${said.code}` : null;
}

/**
 * One log line for a failed step: its status, the answer's content type and, from a JSON error, Discord's
 * `error` or `code` only. Never the body's text, a token or the code.
 */
function discordFailed(step: DiscordStep, res: Response | null, body?: unknown): DiscordFailure {
  const error = errorCode(body);
  const type = res?.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "none";
  const status = res?.status ?? 0;
  privateLog("w.discord.failed", {
    step: logCode(step),
    status,
    type: logCode(type),
    ...(error !== null && { error: logCode(error) }),
  });
  return new DiscordFailure(step, status);
}

/** A 2xx answer whose JSON is not what the step expects: logged as status 200, error `shape`. */
export function misshapen(step: DiscordStep): DiscordFailure {
  privateLog("w.discord.failed", { step: logCode(step), status: 200, error: logCode("shape") });
  return new DiscordFailure(step, 200);
}

const call = (fetcher: typeof fetch, base: string, path: string, init: DiscordInit) =>
  discordApi(fetcher, base, path, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(
    () => null,
  );

/** A 429's `retry-after` (seconds), at most RETRY_MAX_MS; a 5xx waits RETRY_DEFAULT_MS. */
function retryDelay(res: Response): number {
  const seconds = Number(res.headers.get("retry-after") ?? Number.NaN);
  if (!Number.isFinite(seconds) || seconds < 0) return RETRY_DEFAULT_MS;
  return Math.min(seconds * 1000, RETRY_MAX_MS);
}

/**
 * A 2xx answer's JSON; NOT_FOUND for a 404; a logged DiscordFailure for any other status, a body that is
 * not JSON, a timeout or a network error. `retry`: one more try after a 429 or a 5xx (never for the code
 * exchange: a code works once).
 */
export async function readJson(
  fetcher: typeof fetch,
  base: string,
  path: string,
  init: DiscordInit,
  retry = false,
): Promise<unknown> {
  let res = await call(fetcher, base, path, init);
  if (retry && res && (res.status === 429 || res.status >= 500)) {
    const wait = retryDelay(res);
    await new Promise((done) => setTimeout(done, wait));
    res = await call(fetcher, base, path, init);
  }
  if (res?.status === 404) return NOT_FOUND;
  const body: unknown = await res?.json().catch(() => undefined);
  if (res?.ok && body !== undefined) return body;
  return discordFailed(stepOf(path), res, body);
}

/** The code exchange, then who the account is and its roles in `guildId`. Each step has its own code. */
export async function readMember(
  fetcher: typeof fetch,
  config: DiscordConfig,
  code: string,
  redirectUri: string,
  guildId: string,
): Promise<DiscordMember> {
  const get = await exchangeCode(fetcher, config, code, redirectUri);
  if (get instanceof DiscordFailure) return { ok: false, code: "discord_token" };
  const user = userSchema.safeParse(await get("/users/@me"));
  if (!user.success) return { ok: false, code: "discord_user" };
  return memberIn(get, guildId, user.data);
}

/** The account's roles and name in `guildId`, read with its token (`get`, from exchangeCode). */
export async function memberIn(
  get: (path: string) => Promise<unknown>,
  guildId: string,
  user: { id: string; name: string },
): Promise<DiscordMember> {
  const body = await get(`/users/@me/guilds/${encodeURIComponent(guildId)}/member`);
  // Discord answers 404 (Unknown Guild) when the account is not in the server.
  if (body === NOT_FOUND) return { ok: true, userId: user.id, displayName: user.name, roles: null };
  const member = memberSchema.safeParse(body);
  if (!member.success) return { ok: false, code: "discord_member" };
  return {
    ok: true,
    userId: user.id,
    displayName: member.data.nick ?? user.name,
    roles: member.data.roles,
  };
}

/**
 * The code exchange: a reader of Discord paths with the account's token (each read retried once after a 429
 * or a 5xx), or the failure when Discord refused the code. The token serves this request only and is never
 * stored.
 */
export async function exchangeCode(
  fetcher: typeof fetch,
  config: DiscordConfig,
  code: string,
  redirectUri: string,
): Promise<((path: string) => Promise<unknown>) | DiscordFailure> {
  const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
  const answer = await readJson(fetcher, config.baseUrl, "/oauth2/token", {
    method: "POST",
    headers: {
      authorization: `Basic ${basic}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    }),
  });
  if (answer instanceof DiscordFailure) return answer;
  const token = tokenSchema.safeParse(answer);
  if (!token.success) return misshapen("token");
  const authorization = `Bearer ${token.data.access_token}`;
  return (path: string) =>
    readJson(fetcher, config.baseUrl, path, { headers: { authorization } }, true);
}
