// A webhook a workspace saved in Alliance settings → Discord, sealed as D129 stores it, for the tests that post
// to Discord: a saved channel is the only one anything posts to (D147, issue 1224).
import type { Db } from "./db";
import { storeWebhook } from "./repo/workspace-discord";
import type { WebhookChannel } from "./schema-discord";
import { sealKey } from "./workspace-keys";

/** Where Discord is asked for a saved webhook: the same webhook on API v10 (issue 1248). */
export const asked = (url: string) => url.replace("/api/webhooks/", "/api/v10/webhooks/");

/** The master key the tests seal and open webhooks with; invented. */
export const HOOK_SECRET = Buffer.alloc(32, 5).toString("base64");

export async function saveHook(
  db: Db,
  ws: number,
  hook: { channel: WebhookChannel; url: string; name?: string; forum?: boolean; secret?: string },
) {
  const { channel, url, name = channel, forum = false, secret = HOOK_SECRET } = hook;
  const { ciphertext, nonce, masterFp } = sealKey(secret, ws, url, `webhook-${channel}`);
  await storeWebhook(db, {
    ...{ workspaceId: ws, channel, ciphertext, nonce, masterFp, name, forum },
    ...{ savedBy: null, savedAt: new Date("2026-11-20T12:00:00Z"), requestId: `${channel}-save` },
  });
}
