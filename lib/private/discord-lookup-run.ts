// What `/kills` and `/player` do with the public reads (issue 922): the answer after Discord was answered, as
// an edit of the private reply or, for "Post to channel", a message in the channel that says who asked; and
// the completion's choices. One private answer is posted once at most: the claim (lib/repo/post-claims.ts) is
// taken right before the post and given back only when Discord clearly refused it. Nothing sent can ping
// anyone. The log holds codes and numbers only: an error's
// own message, which may quote what was asked, is dropped.
import type { Db } from "../db";
import { claimPost, releasePost } from "../repo/post-claims";
import { fill } from "../words";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import type { WorkspaceLanguage } from "./dictionary";
import { editOriginal, EPHEMERAL, followUp } from "./discord-api";
import { postId, type LookupJob } from "./discord-lookup";
import { privateLog } from "./log";
import { choicesFor, type Choice, type Completion } from "./lookup-choices";
import { killsAnswer } from "./lookup-kills";
import { endBeingRead, findEvent } from "./lookup-options";
import { playerAnswer } from "./lookup-player";
import { postClaimKey } from "./lookup-post";
import type { LookupReads } from "./lookup-reads";
import { endBeingReadAnswer, leftToRight, lookupWords, type LookupAnswer } from "./lookup-words";

export interface LookupDeps {
  source: LookupReads;
  openDb: () => { db: Db; close: () => Promise<void> };
  /** CRON_SECRET: keys the hash of the message an answer is posted from. */
  secret: string;
  fetch: typeof fetch;
  /** DISCORD_API_BASE_URL. */
  discordBase: string;
  origin: string;
  serverTz: string;
  now: () => Date;
}

/** Discord's component types and button style used here. */
const ROW = 1;
const BUTTON = 2;
const SECONDARY = 2;

/** The answer; null when the reads failed. */
async function answerOf(deps: LookupDeps, job: LookupJob): Promise<LookupAnswer | null> {
  const w = lookupWords(job.language, deps.serverTz, deps.now());
  try {
    if (job.postFrom !== null) {
      const event = findEvent(await deps.source.events(), job.ask.event);
      if (event && endBeingRead(event, w.now)) return endBeingReadAnswer(w);
    }
    return job.ask.kind === "kills"
      ? await killsAnswer(deps.source, job.ask, w, deps.origin)
      : await playerAnswer(deps.source, job.ask, w, deps.origin);
  } catch {
    privateLog(`discord.lookup.failed.${job.ask.kind}`);
    return null;
  }
}

/** "Post to channel", under an answer with figures when the asker may write in the channel. */
function postRow(job: LookupJob, answer: LookupAnswer): unknown[] {
  const id = job.canPost && answer.ask ? postId(answer.ask) : null;
  if (!id) return [];
  const label = WORKSPACE_DICTIONARIES[job.language]["lookup.post"];
  return [{ type: ROW, components: [{ type: BUTTON, custom_id: id, label, style: SECONDARY }] }];
}

const embedsOf = (answer: LookupAnswer) => [{ description: leftToRight(answer.text) }];

/** `work` on a connection of its own: this runs after the response, when the request's is closed. */
async function withDb<T>(deps: LookupDeps, work: (db: Db) => Promise<T>): Promise<T> {
  const { db, close } = deps.openDb();
  try {
    return await work(db);
  } finally {
    await close();
  }
}

/** Discord read the post and refused it. A timeout, a 408 or a 5xx may have posted it. */
const refused = (res: Response | null) =>
  res !== null && res.status >= 400 && res.status < 500 && res.status !== 408;

/** Posts the answer in the channel, once: what the private message becomes, or null to leave it as it is. */
async function post(
  deps: LookupDeps,
  job: LookupJob,
  answer: LookupAnswer,
  messageId: string,
): Promise<object | null> {
  const t = WORKSPACE_DICTIONARIES[job.language];
  const embeds = embedsOf(answer);
  // Since the private answer, the event may have been hidden: its figures leave the private message too.
  if (!answer.ask) return { content: "", embeds, components: [] };
  const claim = {
    workspaceId: job.workspaceId,
    key: postClaimKey(messageId, deps.secret),
  };
  if (!(await withDb(deps, (db) => claimPost(db, claim, deps.now())))) {
    privateLog("discord.lookup.post_repeat");
    const content = t["lookup.post.taken"];
    await followUp(deps.fetch, deps.discordBase, job.webhook, { content, flags: EPHEMERAL });
    return null;
  }
  const res = await followUp(deps.fetch, deps.discordBase, job.webhook, {
    content: `-# ${fill(t["translate.discord.askedBy"], { user: `<@${job.userId}>` })}`,
    embeds,
  });
  if (res?.ok) {
    privateLog("discord.lookup.posted");
    return { content: t["lookup.posted"], embeds, components: [] };
  }
  privateLog("discord.lookup.post_failed", { status: res?.status ?? 0 });
  if (!refused(res)) return { content: t["lookup.post.unsure"], embeds, components: [] };
  // A claim that cannot be given back would only answer "check the channel": no button then.
  const free = await withDb(deps, (db) => releasePost(db, claim)).then(
    () => true,
    () => false,
  );
  return { content: t["lookup.postFailed"], embeds, components: free ? postRow(job, answer) : [] };
}

/** What the private message becomes; null to leave it as it is. */
async function outcome(deps: LookupDeps, job: LookupJob): Promise<object | null> {
  const { postFrom } = job;
  const failed = { content: WORKSPACE_DICTIONARIES[job.language]["lookup.failed"] };
  const answer = await answerOf(deps, job);
  // On a press, a line above the answer: its text and its button stay, so the person can press again.
  if (!answer) return postFrom === null ? { ...failed, components: [] } : failed;
  if (postFrom === null)
    return { content: "", embeds: embedsOf(answer), components: postRow(job, answer) };
  if (answer.later) return { content: answer.text };
  return post(deps, job, answer, postFrom).catch(() => {
    // Only the claim can throw, before anything is posted.
    privateLog("discord.lookup.claim_failed");
    return failed;
  });
}

export async function runLookup(deps: LookupDeps, job: LookupJob): Promise<void> {
  const started = deps.now().getTime();
  const message = await outcome(deps, job);
  if (message) {
    const res = await editOriginal(deps.fetch, deps.discordBase, job.webhook, message);
    if (!res?.ok) privateLog("discord.lookup.reply_failed", { status: res?.status ?? 0 });
  }
  privateLog(`discord.lookup.done.${job.ask.kind}`, { ms: deps.now().getTime() - started });
}

/** The choices for a completion; none when the reads failed. */
export async function completeLookup(
  deps: Pick<LookupDeps, "source" | "serverTz" | "now">,
  completion: Completion & { language: WorkspaceLanguage },
): Promise<Choice[]> {
  try {
    const words = lookupWords(completion.language, deps.serverTz, deps.now());
    return await choicesFor(deps.source, completion, words);
  } catch {
    privateLog(`discord.lookup.complete_failed.${completion.kind}`);
    return [];
  }
}
