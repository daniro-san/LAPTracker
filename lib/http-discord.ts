// The one way the app calls Discord over HTTP (issue 1248): sign-in, invites, the bot, the member role,
// interaction answers, command registration and every webhook post. Each request goes to API v10 and carries
// the User-Agent Discord's docs require of HTTP API clients ("DiscordBot ($url, $versionNumber)"; without a
// valid one a request "may be blocked"). An address with no version is answered as the deprecated v6.
// Named http-discord, not discord-*, so lib/private may use it (D71 fences lib/discord-* off from it).
import { REPO_URL } from "./patch-notes";

export const DISCORD_API_VERSION = "v10";

/** The repository's address and the live version (D59: the release, the branch or `local`). */
export const DISCORD_USER_AGENT = `DiscordBot (${REPO_URL}, ${process.env.BUILD_VERSION ?? "local"})`;

/** A request's options; headers as a plain record, so the User-Agent is added to them. */
export type DiscordInit = Omit<RequestInit, "headers"> & { headers?: Record<string, string> };

/** DISCORD_API_BASE_URL less a trailing slash and any version it ends with. */
const root = (base: string) => base.replace(/(\/v\d+)?\/?$/, "");

/** A saved webhook (`https://discord.com/api/webhooks/…`), on v10 at discord.com: v10 is not served on discordapp.com. */
const WEBHOOK = /^https:\/\/(?:discord|discordapp)\.com\/api(?:\/v\d+)?\/webhooks\//;

function send(fetcher: typeof fetch, url: string, init: DiscordInit): Promise<Response> {
  return fetcher(url, { ...init, headers: { ...init.headers, "user-agent": DISCORD_USER_AGENT } });
}

/** One call to `path` of Discord's API at DISCORD_API_BASE_URL (`base`), always on v10, whatever version `base` names. */
export function discordApi(
  fetcher: typeof fetch,
  base: string,
  path: string,
  init: DiscordInit = {},
): Promise<Response> {
  return send(fetcher, `${root(base)}/${DISCORD_API_VERSION}${path}`, init);
}

/** One call to a webhook URL saved by officers or the owner; `rest` follows it (`?wait=true`, `/messages/{id}`). */
export function discordWebhook(
  fetcher: typeof fetch,
  url: string,
  rest: string,
  init: DiscordInit = {},
): Promise<Response> {
  const versioned = url.replace(
    WEBHOOK,
    `https://discord.com/api/${DISCORD_API_VERSION}/webhooks/`,
  );
  return send(fetcher, `${versioned}${rest}`, init);
}

/** Discord's authorize page (sign-in, the bot's install link): a page people open, not the versioned API. */
export function discordAuthorizeUrl(base: string, query: URLSearchParams): string {
  return `${root(base)}/oauth2/authorize?${query}`;
}
