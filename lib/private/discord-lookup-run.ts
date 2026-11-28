// What `/kills` and `/player` do with the public reads (issue 922): the answer after Discord was answered, as
// an edit of the private reply or, for "Post to channel", a message in the channel that says who asked; and
// the completion's choices. Nothing sent can ping anyone. The log holds codes and numbers only: an error's
// own message, which may quote what was asked, is dropped.
import { fill } from "../words";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import type { WorkspaceLanguage } from "./dictionary";
import { editOriginal, followUp } from "./discord-api";
import { postId, type LookupJob } from "./discord-lookup";
import { privateLog } from "./log";
import { choicesFor, type Choice, type Completion } from "./lookup-choices";
import { killsAnswer } from "./lookup-kills";
import { playerAnswer } from "./lookup-player";
import type { LookupReads } from "./lookup-reads";
import { lookupWords, type LookupAnswer } from "./lookup-words";

export interface LookupDeps {
  source: LookupReads;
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
  const w = lookupWords(job.language, deps.serverTz);
  try {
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

const embedsOf = (answer: LookupAnswer) => [{ description: answer.text }];

/** Posts the answer in the channel; what the private message becomes. */
async function post(deps: LookupDeps, job: LookupJob, answer: LookupAnswer): Promise<object> {
  const t = WORKSPACE_DICTIONARIES[job.language];
  // Since the private answer, the event may have been hidden: its figures leave the private message too.
  if (!answer.ask) return { content: "", embeds: embedsOf(answer), components: [] };
  const res = await followUp(deps.fetch, deps.discordBase, job.webhook, {
    content: `-# ${fill(t["translate.discord.askedBy"], { user: `<@${job.userId}>` })}`,
    embeds: embedsOf(answer),
  });
  if (res?.ok) {
    privateLog("discord.lookup.posted");
    return { content: t["lookup.posted"], embeds: embedsOf(answer), components: [] };
  }
  privateLog("discord.lookup.post_failed", { status: res?.status ?? 0 });
  const again = { embeds: embedsOf(answer), components: postRow(job, answer) };
  return { content: t["lookup.postFailed"], ...again };
}

export async function runLookup(deps: LookupDeps, job: LookupJob): Promise<void> {
  const started = deps.now().getTime();
  const answer = await answerOf(deps, job);
  const message = !answer
    ? { content: WORKSPACE_DICTIONARIES[job.language]["lookup.failed"], components: [] }
    : job.post
      ? await post(deps, job, answer)
      : { content: "", embeds: embedsOf(answer), components: postRow(job, answer) };
  const res = await editOriginal(deps.fetch, deps.discordBase, job.webhook, message);
  if (!res?.ok) privateLog("discord.lookup.reply_failed", { status: res?.status ?? 0 });
  privateLog(`discord.lookup.done.${job.ask.kind}`, { ms: deps.now().getTime() - started });
}

/** The choices for a completion; none when the reads failed. */
export async function completeLookup(
  deps: Pick<LookupDeps, "source" | "serverTz">,
  completion: Completion & { language: WorkspaceLanguage },
): Promise<Choice[]> {
  try {
    const words = lookupWords(completion.language, deps.serverTz);
    return await choicesFor(deps.source, completion, words);
  } catch {
    privateLog(`discord.lookup.complete_failed.${completion.kind}`);
    return [];
  }
}
