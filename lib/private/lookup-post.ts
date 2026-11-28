// What "Post to channel" needs to know before it posts (issue 922): whether the person may write where they
// are, and the claim that keeps one answer to one post. Anything that cannot be confirmed is a no. Pure.
import { createHmac } from "node:crypto";

import { POST_CLAIM_PREFIX, POST_MAX_AGE_MS } from "../repo/post-claims";
import { SEND_MESSAGES, SEND_MESSAGES_IN_THREADS } from "./discord-api";

const MANAGE_THREADS = 1n << 34n;
/** Discord's channel types: text and announcement channels, then their threads (a forum post is a public
 * thread). In any other, such as voice, stage or a forum itself, posting is refused. */
const CHANNELS: ReadonlySet<number> = new Set([0, 5]);
const THREADS: ReadonlySet<number> = new Set([10, 11, 12]);

/** The channel as the interaction carries it. */
export interface InteractionChannel {
  type: number;
  thread_metadata?: { locked?: boolean | undefined } | undefined;
}

/**
 * Whether these permissions, as Discord resolved them for this channel, let the person write there: Send
 * Messages in a channel; Send Messages in Threads in a thread, private ones too (only its members and those
 * who manage threads see one, so the person who pressed is one of them); in a locked thread, Manage Threads too.
 */
export function mayPost(
  permissions: string | undefined,
  channel: InteractionChannel | undefined,
): boolean {
  if (!channel || permissions === undefined) return false;
  const bits = BigInt(permissions);
  const has = (bit: bigint) => (bits & bit) === bit;
  if (CHANNELS.has(channel.type)) return has(SEND_MESSAGES);
  if (!THREADS.has(channel.type) || !has(SEND_MESSAGES_IN_THREADS)) return false;
  return channel.thread_metadata?.locked === false || has(MANAGE_THREADS);
}

/** Discord's epoch: an id's first bits are its time in milliseconds since then. */
const DISCORD_EPOCH = 1_420_070_400_000;
/** A clock may differ by this much. */
const SKEW_MS = 5 * 60_000;

/**
 * Whether the private message `messageId` is new enough to post: younger than its claim is kept, so a
 * deleted claim never lets it be posted twice. An id that is not one is a no.
 */
export function newEnough(messageId: string | undefined, now: Date): messageId is string {
  if (!messageId || !/^\d{15,20}$/.test(messageId)) return false;
  const age = now.getTime() - (Number(BigInt(messageId) >> 22n) + DISCORD_EPOCH);
  return age >= -SKEW_MS && age <= POST_MAX_AGE_MS;
}

/** The claim's key: an HMAC of the message's id under the server's secret, labelled for this one use. */
export const postClaimKey = (messageId: string, secret: string) =>
  POST_CLAIM_PREFIX + createHmac("sha256", secret).update(`lookup-post:${messageId}`).digest("hex");
