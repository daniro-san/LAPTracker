// Discord's interaction numbers, the permission bits read here, and the calls that edit an interaction's own
// message and post one after it: shared by the screenshot import (D96), the Translate commands (D101) and
// `/kills` and `/player` (D169), on API v10 through lib/http-discord (issue 1248).
import { discordApi } from "../http-discord";

/** Interaction types. */
export const PING = 1;
export const APPLICATION_COMMAND = 2;
export const MESSAGE_COMPONENT = 3;
export const AUTOCOMPLETE = 4;
/** Response types. */
export const PONG = 1;
export const REPLY = 4;
export const DEFERRED_REPLY = 5;
/** Received; the message a press came from stays as it is until it is edited. */
export const DEFERRED_UPDATE = 6;
export const UPDATE = 7;
export const CHOICES = 8;
/** A message only the person who used the command sees. */
export const EPHEMERAL = 64;

/** Permission bits, as Discord resolves them for the channel in `member.permissions`. */
export const SEND_MESSAGES = 1n << 11n;
export const CREATE_PUBLIC_THREADS = 1n << 35n;
export const SEND_MESSAGES_IN_THREADS = 1n << 38n;

/** The interaction's webhook: application id and token. */
export interface Webhook {
  applicationId: string;
  token: string;
}

const TIMEOUT_MS = 10_000;

/** The interaction's webhook, `rest` after it, with `message` as JSON and mentions off; null on a network error or timeout. */
function toWebhook(
  fetcher: typeof fetch,
  discordBase: string,
  { applicationId, token }: Webhook,
  rest: string,
  method: "PATCH" | "POST",
  message: object,
): Promise<Response | null> {
  return discordApi(fetcher, discordBase, `/webhooks/${applicationId}/${token}${rest}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...message, allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
}

/** Edits the interaction's first answer with `message`, mentions off; null on a network error or timeout. */
export function editOriginal(
  fetcher: typeof fetch,
  discordBase: string,
  webhook: Webhook,
  message: object,
): Promise<Response | null> {
  return toWebhook(fetcher, discordBase, webhook, "/messages/@original", "PATCH", message);
}

/** Posts a message (everyone in the channel sees it, unless its `flags` are EPHEMERAL), mentions off; null on a network error or timeout. */
export function followUp(
  fetcher: typeof fetch,
  discordBase: string,
  webhook: Webhook,
  message: object,
): Promise<Response | null> {
  return toWebhook(fetcher, discordBase, webhook, "", "POST", message);
}
