// Discord's `/kills` and `/player` (issue 922, D169): lookups with no model. They answer only in a server
// with a workspace, each behind its own switch (D126), for anyone in that server. The answer is private, in
// the asker's Discord language (D101's mapping), with "Post to channel" when they may write there. Pressing
// it asks the same question again, so what is posted has passed every check at that moment, and one answer is
// posted once at most (discord-lookup-run.ts). Each command and each press counts against a limit per
// person, kept in `auth_attempts` under a hash of their Discord id, and one per server, under its workspace's id.
// Discord is answered at once; the figures are read after (discord-lookup-run.ts). The log holds codes only,
// and an error leaves here as a code: a query's message would quote the guild id (D71).
import { createHash } from "node:crypto";

import { eventWorkspace, type EventWorkspace } from "../analytics/server";
import { KILLS_COMMAND, LOOKUP_TYPED_MAX, PLAYER_COMMAND } from "../app-commands";
import type { Db } from "../db";
import { recordFailure } from "../repo/auth-attempts";
import { findWorkspaceByGuild } from "../repo/workspaces";
import { fill } from "../words";
import type { Feature } from "../workspace-features";
import {
  pickWorkspaceLanguage,
  WORKSPACE_DICTIONARIES,
  type WorkspaceLanguage,
} from "./dictionary";
import { DEFERRED_REPLY, DEFERRED_UPDATE, EPHEMERAL, REPLY, type Webhook } from "./discord-api";
import { featureOn, featuresById } from "./features";
import { privately } from "./http";
import { privateLog } from "./log";
import type { Completion } from "./lookup-choices";
import { lookupsEnabled } from "./lookup-enabled";
import { mayPost, newEnough, type InteractionChannel } from "./lookup-post";
import type { LookupAsk } from "./lookup-words";

/** Answers one person may ask for in a minute, "Post to channel" included. */
export const LOOKUPS_PER_MINUTE = 10;
/** Answers one server may ask for in a minute, everyone's together. */
export const SERVER_LOOKUPS_PER_MINUTE = 60;
const MINUTE_MS = 60_000;

type Kind = LookupAsk["kind"];
const FEATURE: Record<Kind, Feature> = { kills: "discord_kills", player: "discord_player" };

/** What the interaction carries that the commands use. */
export interface LookupInput {
  guildId: string | undefined;
  userId: string | undefined;
  locale: string | undefined;
  /** The person's permissions in this channel, as Discord resolved them (decimal). */
  permissions: string | undefined;
  channel: InteractionChannel | undefined;
  webhook: Webhook;
}

/** A slash command's option, as Discord sends it. */
export interface LookupOption {
  name: string;
  value?: string | number | boolean | undefined;
  focused?: boolean | undefined;
}

/** What the reading after the response needs. */
export interface LookupJob {
  ask: LookupAsk;
  /** "Post to channel" was pressed on the private message with this id; null for a command. */
  postFrom: string | null;
  language: WorkspaceLanguage;
  userId: string;
  /** The asker may write in this channel, so the private answer has "Post to channel". */
  canPost: boolean;
  webhook: Webhook;
  workspaceId: number;
  /** The server's workspace, for analytics (issue 452). */
  workspace: EventWorkspace;
}

export interface LookupReply {
  body: unknown;
  lookup?: LookupJob;
}

/** Which of the two commands this name is, or null. */
export function lookupKind(name: string | undefined): Kind | null {
  if (name === KILLS_COMMAND.name) return "kills";
  return name === PLAYER_COMMAND.name ? "player" : null;
}

/** The options by name, as trimmed text; anything else, or longer than Discord allows, is empty. */
function textOptions(options: readonly LookupOption[]): Record<string, string> {
  const text = (value: LookupOption["value"]) => {
    const typed = typeof value === "string" ? value.trim() : "";
    return typed.length <= LOOKUP_TYPED_MAX ? typed : "";
  };
  return Object.fromEntries(options.map((o) => [o.name, text(o.value)]));
}

function askOf(kind: Kind, options: Readonly<Record<string, string>>): LookupAsk {
  const of = (name: string) => options[name] ?? "";
  return kind === "kills"
    ? { kind, event: of("event"), from: of("from"), to: of("to"), alliance: of("alliance") }
    : { kind, name: of("name"), event: of("event") };
}

const languageOf = (input: Pick<LookupInput, "locale">) =>
  pickWorkspaceLanguage(undefined, input.locale ?? null);

const canPost = (input: LookupInput) => mayPost(input.permissions, input.channel);

/** The per-person key: a hash, so the table never keeps the Discord id. */
const personKey = (userId: string) =>
  `lookup:${createHash("sha256").update(userId).digest("hex").slice(0, 32)}`;

/** The server's workspace, and whether the owner and the alliance have this command on (D126). */
async function openWorkspace(db: Db, kind: Kind, guildId: string | undefined) {
  const workspace = guildId ? await findWorkspaceByGuild(db, guildId) : null;
  if (!workspace) return null;
  const features = await featuresById(db, workspace.id);
  return { workspace, on: featureOn({ features }, FEATURE[kind]) };
}

/** The workspace and the asker when the question may be answered; else the line that says why not. */
async function admit(db: Db, kind: Kind, input: LookupInput, now: Date) {
  const t = WORKSPACE_DICTIONARIES[languageOf(input)];
  const { guildId, userId } = input;
  const refuse = (code: string, refused: string) => {
    privateLog(`discord.lookup.${code}`);
    return { refused };
  };
  return privately("discord_lookup", async () => {
    const found = await openWorkspace(db, kind, guildId);
    if (!found || !userId) return refuse("refused", t["shots.discord.noDesk"]);
    if (!found.on) return refuse("off", t["features.off.command"]);
    if ((await recordFailure(db, personKey(userId), MINUTE_MS, now)) > LOOKUPS_PER_MINUTE)
      return refuse("limited", fill(t["lookup.limited"], { limit: LOOKUPS_PER_MINUTE }));
    const { workspace } = found;
    const server = `lookup:ws:${workspace.id}`;
    if ((await recordFailure(db, server, MINUTE_MS, now)) > SERVER_LOOKUPS_PER_MINUTE)
      return refuse("limited_server", t["lookup.limitedServer"]);
    return { userId, workspaceId: workspace.id, workspace: eventWorkspace(workspace) };
  });
}

/** Not live yet: refused before anything is read or counted, whatever Discord still has registered. */
function notLive(input: Pick<LookupInput, "locale">): LookupReply | null {
  if (lookupsEnabled()) return null;
  privateLog("discord.lookup.not_live");
  return { body: privateReply(WORKSPACE_DICTIONARIES[languageOf(input)]["features.off.command"]) };
}

const privateReply = (content: string) => ({
  type: REPLY,
  data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] } },
});

/** One of the two commands: the deferred private reply and the reading for after it, or why not. */
export async function lookupCommand(
  db: Db,
  kind: Kind,
  input: LookupInput,
  options: readonly LookupOption[],
  now: Date,
): Promise<LookupReply> {
  const refused = notLive(input);
  if (refused) return refused;
  const admitted = await admit(db, kind, input, now);
  if ("refused" in admitted) return { body: privateReply(admitted.refused) };
  return {
    body: { type: DEFERRED_REPLY, data: { flags: EPHEMERAL } },
    lookup: {
      ask: askOf(kind, textOptions(options)),
      postFrom: null,
      language: languageOf(input),
      canPost: canPost(input),
      webhook: input.webhook,
      ...admitted,
    },
  };
}

/** Discord's limit for a button's custom_id. */
const CUSTOM_ID_MAX = 100;

/** The Post button's custom_id: the resolved question, so nothing is stored. Null when it would not fit. */
export function postId(ask: LookupAsk): string | null {
  const parts =
    ask.kind === "kills"
      ? [ask.kind, ask.event, ask.from, ask.to, ask.alliance]
      : [ask.kind, ask.name.replace(/^ID /, ""), ask.event];
  const id = ["lookup", ...parts].join("|");
  return id.length <= CUSTOM_ID_MAX ? id : null;
}

/** The question in a Post button's custom_id; its parts are checked again like typed ones. */
export function parsePostId(id: string): LookupAsk | null {
  const kills = /^lookup\|kills\|(\d+)\|([^|]+)\|([^|]+)\|(\d*)$/.exec(id);
  if (kills) {
    const [event = "", from = "", to = "", alliance = ""] = kills.slice(1);
    return { kind: "kills", event, from, to, alliance };
  }
  const player = /^lookup\|player\|(\d+)\|(\d+)$/.exec(id);
  if (!player) return null;
  const [name = "", event = ""] = player.slice(1);
  return { kind: "player", name: `ID ${name}`, event };
}

/**
 * "Post to channel", null when the press is not ours. Only on the asker's own private answer (`owner`),
 * while it is new enough for its claim to be kept, and only when they may write in the channel now. Discord
 * is told the press was received and the message stays as it is: a slow second press changes nothing on it.
 */
export async function lookupPress(
  db: Db,
  input: LookupInput,
  press: { customId: string; owner: string | undefined; messageId: string | undefined },
  now: Date,
): Promise<LookupReply | null> {
  const ask = parsePostId(press.customId);
  if (!ask) return null;
  const refused = notLive(input);
  if (refused) return refused;
  const language = languageOf(input);
  const t = WORKSPACE_DICTIONARIES[language];
  if (!input.userId || press.owner !== input.userId)
    return { body: privateReply(t["translate.discord.notYours"]) };
  if (!canPost(input)) return { body: privateReply(t["translate.discord.cantPost"]) };
  const { messageId } = press;
  if (!newEnough(messageId, now)) return { body: privateReply(t["lookup.post.old"]) };
  const admitted = await admit(db, ask.kind, input, now);
  if ("refused" in admitted) return { body: privateReply(admitted.refused) };
  const { webhook } = input;
  return {
    body: { type: DEFERRED_UPDATE },
    lookup: { ask, postFrom: messageId, language, canPost: true, webhook, ...admitted },
  };
}

/**
 * Servers found open for a command, until when, in this instance's memory: a key press in the next minute
 * reads nothing from the database. It holds a guild id and a command, only for servers with a workspace. A
 * command just turned off may complete public names for that minute; its answer is refused at once.
 */
const open = new Map<string, number>();

async function isOpen(db: Db, kind: Kind, guildId: string | undefined, now: Date) {
  const key = `${kind}:${guildId}`;
  if ((open.get(key) ?? 0) > now.getTime()) return true;
  open.delete(key);
  const found = await openWorkspace(db, kind, guildId);
  if (!found?.on) return false;
  open.set(key, now.getTime() + MINUTE_MS);
  return true;
}

/** A completion's question, for the route to answer from the shared reads; null when nothing is offered. */
export async function lookupCompletion(
  db: Db,
  kind: Kind,
  input: Pick<LookupInput, "guildId" | "locale">,
  options: readonly LookupOption[],
  now: Date,
): Promise<(Completion & { language: WorkspaceLanguage }) | null> {
  const focused = options.find((o) => o.focused)?.name;
  if (!focused || !lookupsEnabled()) return null;
  const allowed = await privately("discord_lookup", () => isOpen(db, kind, input.guildId, now));
  return allowed
    ? { kind, options: textOptions(options), focused, language: languageOf(input) }
    : null;
}
