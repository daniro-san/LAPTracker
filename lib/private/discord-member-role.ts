// Alliance settings → Discord → Member role (issue 868): the role the bot gives a member when an officer approves
// their `/join` request. Discord lets a bot give only roles below its own highest role, and only with Manage
// Roles, so the list officers pick from, and the save, are both checked with Discord with the bot token: the
// server's roles below the bot's highest, never @everyone or a role an integration manages. Every function
// takes a WorkspaceAccess, so the server is always the workspace's own. The bot token goes only to Discord.
import { z } from "zod";

import type { Db } from "../db";
import type { Env } from "../env";
import { recordFailure } from "../repo/auth-attempts";
import { discordState, saveMemberRole } from "../repo/workspace-discord";
import { findWorkspaceBySlug } from "../repo/workspaces";
import type { WorkspaceAccess } from "./access";

type RoleEnv = Pick<Env, "DISCORD_API_BASE_URL" | "DISCORD_BOT_TOKEN" | "DISCORD_CLIENT_ID">;
export interface RoleDeps {
  env: RoleEnv;
  fetch: typeof fetch;
  now: Date;
}

/** At most 10 role reads or saves every 15 minutes per workspace: each is two Discord calls. */
export const ROLE_TRIES = 10;
const WINDOW_MS = 15 * 60_000;
const TIMEOUT_MS = 10_000;

/** A role id as officers send it back: a Discord id. */
export const roleId = z.string().regex(/^\d{17,20}$/);

/** A permission bit set as Discord's exact text. */
const bits = z
  .string()
  .regex(/^\d+$/)
  .transform((text) => BigInt(text));
const roleFields = {
  id: z.string(),
  name: z.string(),
  position: z.number(),
  managed: z.boolean().optional(),
};
/**
 * All the role's permission bits, as text: `permissions_new` when Discord sends it (API v6 and v7, whose
 * `permissions` is a number that stops at bit 30), else `permissions` as text (v8 and above). A number alone is
 * never read: it leaves out the newer permissions, and JSON rounds one past 2^53, so either could make a
 * powerful role look safe (issues 976, 989).
 */
const roleSchema = z.union([
  z
    .object({ ...roleFields, permissions_new: bits })
    .transform(({ permissions_new, ...role }) => ({ ...role, permissions: permissions_new })),
  z.object({ ...roleFields, permissions: bits }),
]);
type DiscordRole = z.infer<typeof roleSchema>;

const ADMINISTRATOR = 1n << 3n;
const MANAGE_ROLES = 1n << 28n;

/**
 * The only permissions a role handed to anyone approved may carry (D180): an ordinary member's, to read, write,
 * react, talk, stream, start threads, events and expressions of their own, and use apps. Any other bit, a
 * moderation or management one or one Discord adds later, keeps the role from being offered, saved or given.
 * Bits from Discord's permissions table (discord-api-docs, developers/topics/permissions.mdx at commit
 * 639452bd, 2026-11-30).
 */
const MEMBER_PERMISSIONS = [
  0, // Create Instant Invite
  6, // Add Reactions
  9, // Stream
  10, // View Channel
  11, // Send Messages
  12, // Send TTS Messages
  14, // Embed Links
  15, // Attach Files
  16, // Read Message History
  18, // Use External Emojis
  20, // Connect
  21, // Speak
  25, // Use Voice Activity
  26, // Change Nickname (own)
  31, // Use Application Commands
  32, // Request to Speak
  35, // Create Public Threads
  36, // Create Private Threads
  37, // Use External Stickers
  38, // Send Messages in Threads
  39, // Use Embedded Activities
  42, // Use Soundboard
  43, // Create Expressions (own)
  44, // Create Events (own)
  45, // Use External Sounds
  46, // Send Voice Messages
  48, // Set Voice Channel Status
  49, // Send Polls
  50, // Use External Apps
].reduce((all, bit) => all | (1n << BigInt(bit)), 0n);
const memberSchema = z.object({
  roles: z.array(z.string()),
  communication_disabled_until: z.string().nullish(),
});
type DiscordMember = z.infer<typeof memberSchema>;

export interface Role {
  id: string;
  name: string;
}

/**
 * Why roles are not offered, for the page's explanation. `above`: some are at or above the bot's highest
 * role. Of the ones below it: `powerful`, the names of those with a permission beyond MEMBER_PERMISSIONS, the
 * only ones an officer could change; and whether some are `leadership` roles or `managed` by an integration.
 */
export interface HiddenRoles {
  above: boolean;
  powerful: string[];
  leadership: boolean;
  managed: boolean;
}

/**
 * bot_missing: Discord says the server is unknown to the bot, or closed to it. token_refused: Discord did not
 * accept the bot token. busy: Discord's own limit or an error there. unreachable: no answer. unexpected: an
 * answer that proves none of these. no_manage_roles and timed_out: the bot can't give any role now.
 */
export type RolesRefusal =
  | "bot_off"
  | "rate_limited"
  | "bot_missing"
  | "token_refused"
  | "busy"
  | "unreachable"
  | "unexpected"
  | "no_manage_roles"
  | "timed_out";

export type RolesResult =
  { ok: true; roles: Role[]; hidden: HiddenRoles } | { ok: false; code: RolesRefusal };

/**
 * These calls' address, always on API v10, instead of any version the configured base ends with. Discord
 * answers an address with no version as v6, which sends permissions as numbers (issue 976).
 */
const base = (env: RoleEnv) => `${env.DISCORD_API_BASE_URL.replace(/(\/v\d+)?\/?$/, "")}/v10`;

/** Discord's "Unknown guild" and "Missing access": the only refusals that are about the server. */
const NO_SERVER: unknown[] = [10004, 50001];

/** Why Discord did not answer a read with its data; null when it did. */
async function refusalOf(res: Response | null): Promise<RolesRefusal | null> {
  if (!res) return "unreachable";
  if (res.ok) return null;
  if (res.status === 401) return "token_refused";
  if (res.status === 429 || res.status >= 500) return "busy";
  const body = (await res.json().catch(() => null)) as { code?: unknown } | null;
  return NO_SERVER.includes(body?.code) ? "bot_missing" : "unexpected";
}

/**
 * Why the bot can't give roles, worked out as Discord does: @everyone's permissions (its id is the server's)
 * and those of every role the bot has; Administrator allows everything; a timeout takes Manage Roles away
 * from anyone else. An app can't own a server. "unexpected" when a role that counts could not be read, so
 * nothing is proven. Not known from these answers: in a server that requires 2FA, Discord also wants it on
 * the account that owns the app.
 */
function cannotGive(
  roles: DiscordRole[],
  bot: DiscordMember,
  guildId: string,
  now: Date,
): RolesRefusal | null {
  const ids = [...new Set([guildId, ...bot.roles])];
  const held = roles.filter((r) => ids.includes(r.id));
  const can = held.reduce((bits, r) => bits | r.permissions, 0n);
  if ((can & ADMINISTRATOR) !== 0n) return null;
  const timedOut = Date.parse(bot.communication_disabled_until ?? "") > now.getTime();
  if (!timedOut && (can & MANAGE_ROLES) !== 0n) return null;
  if (held.length < ids.length) return "unexpected";
  return timedOut ? "timed_out" : "no_manage_roles";
}

/** The roles the bot may give (`givableRoles`' rule), highest first, and why the others are not offered. */
function sortRoles(
  all: DiscordRole[],
  bot: DiscordMember,
  workspace: { discordGuildId: string; leaderRoleIds: readonly string[] },
): { roles: Role[]; hidden: HiddenRoles } {
  const top = Math.max(0, ...all.filter((r) => bot.roles.includes(r.id)).map((r) => r.position));
  const leads = (r: DiscordRole) => workspace.leaderRoleIds.includes(r.id);
  const powerful = (r: DiscordRole) => (r.permissions & ~MEMBER_PERMISSIONS) !== 0n;
  const others = all.filter((r) => r.id !== workspace.discordGuildId);
  const below = others.filter((r) => r.position < top);
  const plain = below.filter((r) => !r.managed && !leads(r));
  return {
    roles: plain
      .filter((r) => !powerful(r))
      .sort((a, b) => b.position - a.position)
      .map((r) => ({ id: r.id, name: r.name })),
    hidden: {
      above: others.some((r) => r.position >= top && !r.managed && !leads(r)),
      powerful: plain.filter(powerful).map((r) => r.name),
      leadership: below.some((r) => !r.managed && leads(r)),
      managed: below.some((r) => r.managed),
    },
  };
}

function botGet(deps: RoleDeps, path: string) {
  return deps
    .fetch(`${base(deps.env)}${path}`, {
      headers: { authorization: `Bot ${deps.env.DISCORD_BOT_TOKEN}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    .catch(() => null);
}

/**
 * The server's roles the bot may give, highest first: below the bot's own highest role (the bot's user id is
 * the app's id), less @everyone (its id is the server's), roles an integration manages, the workspace's
 * leadership roles (holding one makes a person an officer on the desk, D71) and roles with a permission
 * beyond MEMBER_PERMISSIONS. A role that can't be read is never offered, and none is when the bot can't give roles
 * (`cannotGive`). Read again before every give, since the role or its permissions may have changed since saved.
 */
export async function givableRoles(
  deps: RoleDeps,
  workspace: { discordGuildId: string; leaderRoleIds: readonly string[] },
): Promise<RolesResult> {
  const guildId = workspace.discordGuildId;
  const [rolesRes, botRes] = await Promise.all([
    botGet(deps, `/guilds/${guildId}/roles`),
    botGet(deps, `/guilds/${guildId}/members/${deps.env.DISCORD_CLIENT_ID}`),
  ]);
  const refused = (await refusalOf(rolesRes)) ?? (await refusalOf(botRes));
  if (refused) return { ok: false, code: refused };
  const list = z.array(z.unknown()).safeParse(await rolesRes?.json().catch(() => null));
  const bot = memberSchema.safeParse(await botRes?.json().catch(() => null));
  if (!list.success || !bot.success) return { ok: false, code: "unexpected" };
  const roles = list.data.flatMap((r) => roleSchema.safeParse(r).data ?? []);
  const cannot = cannotGive(roles, bot.data, guildId, deps.now);
  if (cannot) return { ok: false, code: cannot };
  const offer = sortRoles(roles, bot.data, workspace);
  // Nothing to offer, and a role that could not be read may be the reason.
  if (offer.roles.length === 0 && roles.length < list.data.length)
    return { ok: false, code: "unexpected" };
  return { ok: true, ...offer };
}

/** The workspace's server, after the per-workspace limit; or why not. */
async function guildOf(
  db: Db,
  access: WorkspaceAccess,
  deps: RoleDeps,
): Promise<
  | { workspace: { discordGuildId: string; leaderRoleIds: string[] } }
  | { code: "bot_off" | "rate_limited" | "unreachable" }
> {
  if (!deps.env.DISCORD_BOT_TOKEN || !deps.env.DISCORD_CLIENT_ID) return { code: "bot_off" };
  const tries = await recordFailure(db, `memberrole:ws:${access.workspaceId}`, WINDOW_MS, deps.now);
  if (tries > ROLE_TRIES) return { code: "rate_limited" };
  const workspace = await findWorkspaceBySlug(db, access.slug);
  return workspace ? { workspace } : { code: "unreachable" };
}

/** "Choose a role": the roles the bot may give in the workspace's server. */
export async function memberRoleChoices(
  db: Db,
  access: WorkspaceAccess,
  deps: RoleDeps,
): Promise<RolesResult> {
  const found = await guildOf(db, access, deps);
  if ("code" in found) return { ok: false, code: found.code };
  return givableRoles(deps, found.workspace);
}

export type SaveRoleResult =
  | { ok: true; role: Role }
  | { ok: false; code: Extract<RolesResult, { ok: false }>["code"] | "not_below" };

/**
 * INVARIANT discord.role-below-bot: a role is saved only when Discord says, at save time, that it is one the
 * bot may give in the workspace's own server and it is neither a leadership role nor one with a permission
 * beyond MEMBER_PERMISSIONS (`givableRoles`). Any other id ("not_below") is never stored.
 */
export async function chooseMemberRole(
  db: Db,
  access: WorkspaceAccess,
  deps: RoleDeps,
  id: string,
): Promise<SaveRoleResult> {
  const choices = await memberRoleChoices(db, access, deps);
  if (!choices.ok) return choices;
  const role = choices.roles.find((r) => r.id === id);
  if (!role) return { ok: false, code: "not_below" };
  await saveMemberRole(db, access.workspaceId, role);
  return { ok: true, role };
}

/** "Remove": approved members get no role. */
export async function removeMemberRole(db: Db, access: WorkspaceAccess): Promise<void> {
  await saveMemberRole(db, access.workspaceId, null);
}

/** The role chosen for the workspace, for the settings card; null when none. */
export async function memberRoleOf(db: Db, access: WorkspaceAccess): Promise<Role | null> {
  const state = await discordState(db, access.workspaceId);
  return state.memberRoleId ? { id: state.memberRoleId, name: state.memberRoleName ?? "" } : null;
}

/**
 * Gives `roleId` to the Discord user in the server (an officer's Approve, issue 868). "given" on Discord's
 * 204; "failed" on any refusal or no answer (the role moved above the bot, Manage Roles was taken away, the
 * person left the server). The answer carries only that.
 */
export async function giveMemberRole(
  deps: Omit<RoleDeps, "now">,
  guildId: string,
  userId: string,
  role: string,
): Promise<"given" | "failed"> {
  const res = await deps
    .fetch(`${base(deps.env)}/guilds/${guildId}/members/${userId}/roles/${role}`, {
      method: "PUT",
      headers: { authorization: `Bot ${deps.env.DISCORD_BOT_TOKEN}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    .catch(() => null);
  return res?.ok ? "given" : "failed";
}
