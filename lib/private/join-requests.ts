// Members → Requests (issue 868): the `/join` requests of the workspace's own Discord server, each with the
// players of the alliance's newest roster its typed name or ID matches (D74's matcher; an ID only when the
// roster lists it). An officer's Approve, of one of those players, links the Discord user to the player as an
// approved "This is me" (D142), so their board page opens at once; then the bot gives the member role officers
// chose, and the welcome post is made for them when that post is on (D159). Decline deletes the request and
// posts nothing. Nothing happens without an officer's tap (D75). Every function takes a WorkspaceAccess, so
// another workspace's request is never read or answered. Nothing here is logged but codes.
import type { AppContext } from "../app-context";
import type { Db } from "../db";
import { deskLanguageOr } from "../desk-languages";
import type { Env } from "../env";
import { discordCallout } from "../post-callout";
import {
  deleteJoinRequest,
  findJoinRequest,
  joinSince,
  joinUser,
  markWelcomed,
  openJoinRequests,
  recordJoinRequest,
  welcomedByDailyPost,
} from "../repo/join-requests";
import { setLink } from "../repo/player-links";
import { liveCallout } from "../repo/post-touches";
import { discordState } from "../repo/workspace-discord";
import { postsOf } from "../repo/workspace-posts";
import { findWorkspaceBySlug, findWorkspaceUser } from "../repo/workspaces";
import { matchName } from "../screenshot/match-name";
import type { WorkspaceAccess } from "./access";
import { postTitle, welcomeText } from "./catalog-posts";
import { WORKSPACE_DICTIONARIES } from "./dictionary";
import { givableRoles, giveMemberRole } from "./discord-member-role";
import { noticeChannels } from "./discord-webhooks";
import { featureOn } from "./features";
import { privateLog } from "./log";
import { approvesOwn, playersOf } from "./me-link";
import { discordMessages } from "./notice-formats";
import { postMessages } from "./notice-publish";
import type { Player } from "./profile";
import { UID_TEXT } from "./recruit-check";

export interface JoinRequestView {
  id: number;
  /** The name Discord showed for the person when they sent it. */
  who: string;
  typed: string;
  at: Date;
  /** The newest roster's players the typed name or ID matches; empty: not in the roster yet. */
  candidates: Player[];
}

/** The players `typed` names: the one whose ID it is, else the matcher's match or its suggestions. */
export function candidatesOf(typed: string, roster: Player[]): Player[] {
  if (UID_TEXT.test(typed)) {
    const byId = roster.find((p) => p.uid === Number(typed));
    if (byId) return [byId];
  }
  const match = matchName(
    typed,
    roster.map((p) => ({ uid: p.uid, names: [p.name] })),
  );
  const uids =
    match.status === "matched"
      ? [match.uid]
      : match.status === "unsure"
        ? match.suggestions.map((s) => s.uid)
        : [];
  return roster.filter((p) => uids.includes(p.uid));
}

/** The workspace's open requests, the oldest first, each with its candidates. */
export async function joinRequestsView(
  db: Db,
  access: WorkspaceAccess,
  now: Date,
): Promise<JoinRequestView[]> {
  const rows = await openJoinRequests(db, access.workspaceId, joinSince(now));
  if (rows.length === 0) return [];
  const roster = await playersOf(db, access.unionId);
  return rows.map((r) => ({
    id: r.id,
    who: r.discordName,
    typed: r.typed,
    at: r.createdAt,
    candidates: candidatesOf(r.typed, roster),
  }));
}

export interface JoinDeps {
  env: Pick<
    Env,
    "DISCORD_API_BASE_URL" | "DISCORD_BOT_TOKEN" | "DISCORD_CLIENT_ID" | "WORKSPACE_KEYS_SECRET"
  >;
  fetch: typeof fetch;
  report: AppContext["report"];
}

export type JoinAnswer =
  | { ok: true; role: "given" | "failed" | "none"; welcome: "posted" | "failed" | "off" }
  | { ok: true; declined: true }
  | { ok: false; code: "gone" | "taken" | "own" };

/** The welcome post (D159) for one approved member, when the owner allows it and officers turned it on. */
async function welcome(
  db: Db,
  access: WorkspaceAccess,
  deps: JoinDeps,
  name: string,
): Promise<"posted" | "failed" | "off"> {
  const row = (await postsOf(db, access.workspaceId)).get("welcome");
  if (!row?.on || !featureOn(access, "post_welcome")) return "off";
  const channel = (await noticeChannels(db, access, deps))[row.channel];
  if (!channel) return "off";
  const language = deskLanguageOr(row.language);
  const text = welcomeText([name], language) ?? "";
  const title = postTitle("welcome", row.title, WORKSPACE_DICTIONARIES[language]);
  const lead = discordCallout(await liveCallout(db, access.workspaceId, "welcome"));
  const messages = discordMessages(title, [{ name: "", text }], !channel.forum, lead);
  const { sent, status } = await postMessages(deps.fetch, channel, title, messages);
  privateLog("join.welcome", { sent, of: messages.length, http: status ?? 0 });
  return sent === messages.length ? "posted" : "failed";
}

/**
 * The member role officers chose, given to the Discord user; "none" when no role is chosen. INVARIANT
 * discord.role-below-bot: the stored role is checked with Discord again first (`givableRoles`), so a role
 * that became a leadership role, gained a permission beyond an ordinary member's (D180) or moved above the
 * bot since it was saved is never given ("failed").
 */
async function role(
  db: Db,
  access: WorkspaceAccess,
  deps: JoinDeps & { now: Date },
  userId: string,
) {
  const [state, workspace] = await Promise.all([
    discordState(db, access.workspaceId),
    findWorkspaceBySlug(db, access.slug),
  ]);
  const id = state.memberRoleId;
  if (!id) return "none" as const;
  if (!deps.env.DISCORD_BOT_TOKEN || !workspace) return "failed" as const;
  const givable = await givableRoles(deps, workspace);
  if (!givable.ok || !givable.roles.some((r) => r.id === id)) {
    privateLog("join.role_refused");
    return "failed" as const;
  }
  const given = await giveMemberRole(deps, workspace.discordGuildId, userId, id);
  privateLog("join.role", { given: given === "given" ? 1 : 0 });
  return given;
}

/** The roster player an Approve links, or why it stops: gone, or the officer's own request (issue 621). */
async function approvable(
  db: Db,
  access: WorkspaceAccess,
  discordUserId: string,
  uid: number,
): Promise<Player | "gone" | "own"> {
  const player = (await playersOf(db, access.unionId)).find((p) => p.uid === uid);
  if (!player) return "gone";
  const asker = await findWorkspaceUser(db, access.workspaceId, discordUserId);
  return approvesOwn(access, asker?.id) ? "own" : player;
}

/**
 * An officer's answer to one open request of the workspace. Approve names the player the officer picked, who
 * must be in the newest roster; "taken" when another user holds that player with an approved link, and the
 * request stays. "gone": the request was answered, expired, or the player left the roster meanwhile.
 */
export async function answerJoinRequest(
  db: Db,
  access: WorkspaceAccess,
  deps: JoinDeps,
  input: { action: "approve"; id: number; uid: number } | { action: "decline"; id: number },
  now: Date,
): Promise<JoinAnswer> {
  const request = await findJoinRequest(db, access.workspaceId, input.id, joinSince(now));
  if (!request) return { ok: false, code: "gone" };
  if (input.action === "decline") {
    // Quiet: nothing is posted, and the person is not told.
    const gone = await deleteJoinRequest(db, access.workspaceId, request.id);
    return gone ? { ok: true, declined: true } : { ok: false, code: "gone" };
  }
  const player = await approvable(db, access, request.discordUserId, input.uid);
  if (typeof player === "string") return { ok: false, code: player };
  // The delete is the claim: of two officers answering at once, only one goes on.
  if (!(await deleteJoinRequest(db, access.workspaceId, request.id)))
    return { ok: false, code: "gone" };
  // Nothing was done when the link fails or is taken: the request comes back as it was.
  const putBack = () =>
    recordJoinRequest(db, { ...request, at: request.createdAt }, joinSince(now));
  let userId: number;
  let linked: Awaited<ReturnType<typeof setLink>>;
  try {
    userId = await joinUser(db, access.workspaceId, request.discordUserId, request.discordName);
    linked = await setLink(db, access.workspaceId, userId, {
      uid: player.uid,
      state: "approved",
      at: now,
      by: access.user.id,
    });
  } catch (error) {
    await putBack();
    throw error;
  }
  if (linked === "taken") {
    await putBack();
    return { ok: false, code: "taken" };
  }
  const given = await role(db, access, { ...deps, now }, request.discordUserId);
  // The daily welcome already named a member it saw new in a roster: no second welcome (issue 868).
  const named = await welcomedByDailyPost(db, access, player.uid);
  const welcomed = named ? "off" : await welcome(db, access, deps, player.name);
  if (named || welcomed === "posted") await markWelcomed(db, access.workspaceId, userId, now);
  return { ok: true, role: given, welcome: welcomed };
}
