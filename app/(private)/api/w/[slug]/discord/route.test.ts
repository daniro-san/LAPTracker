// POST /api/w/[slug]/discord (D129, issue 451): Check finds the bot with the bot token and registers in this
// workspace's server only the commands turned on; a webhook is saved only after Discord says it belongs to
// this server, sealed, and never answered back; a repeat makes no second check; publishing uses only the saved
// webhook, never an environment value (issue 1224); the test message pings no one. Discord is
// a stub: no real call is made. Invented ids and tokens only. Issue 498: the Check/save/test limits, the install
// link's lock on this server, and a saved webhook after a master key change.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { JOIN_COMMAND } from "@/lib/app-commands";
import type { AppContext } from "@/lib/app-context";
import { TEST_ENV, testContext } from "@/lib/app-context.test-helpers";
import { T0 } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import { requireWorkspace } from "@/lib/private/access";
import { botView } from "@/lib/private/discord-setup";
import { noticeChannels, webhookViews } from "@/lib/private/discord-webhooks";
import { createSession, SESSION_COOKIE } from "@/lib/private/session";
import { workspaces, workspaceUsers } from "@/lib/schema";
import { workspaceDiscord, workspaceWebhooks } from "@/lib/schema-discord";
import { asked } from "@/lib/shield-post.test-helpers";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));

const route = await import("./route");

const ORIGIN = "https://laptracker.test";
const GUILD = "900000000000000101";
const OTHER_GUILD = "900000000000000202";
/** Built from a repeated phrase, so no scanner takes them for real webhooks. */
const hook = (token: string) =>
  `https://discord.com/api/webhooks/900000000000000303/${`${token}-test-`.repeat(4)}`;
const OURS = hook("ours");
const THEIRS = hook("theirs");
/** The retired site variable's shape (D102), for the test that it is never read again (issue 1224). */
const OLD_SITE_HOOKS = {
  nse: {
    members: {
      url: "https://discord.com/api/webhooks/900000000000000404/site-fallback-test-token",
      name: "site-members",
      forum: false,
    },
  },
};
const ENV = {
  ...TEST_ENV,
  WORKSPACE_KEYS_SECRET: Buffer.alloc(32, 9).toString("base64"),
  DISCORD_CLIENT_ID: "900000000000000505",
  DISCORD_CLIENT_SECRET: "client-secret-for-tests",
  DISCORD_BOT_TOKEN: "bot-token-for-tests-only",
  DISCORD_API_BASE_URL: "https://discord.test/api",
};

let db: Db;
let officer = "";
let workspaceId = 0;
/** Every call the stub received, and whether the bot is in the server. */
let calls: { method: string; url: string; body: string }[] = [];
let botIn = false;
/** The server's icon hash the stub answers (null: none). */
let guildIcon: string | null = null;
/** What Discord answers a PUT of commands. */
let putStatus = 200;

function stubDiscord(): typeof fetch {
  return async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push({ method, url, body: typeof init?.body === "string" ? init.body : "" });
    if (url.endsWith("/oauth2/token")) return Response.json({ access_token: "bearer-test" });
    if (method === "PUT") return new Response("", { status: putStatus });
    if (url.endsWith(`/guilds/${GUILD}`)) {
      return botIn
        ? Response.json({ id: GUILD, icon: guildIcon })
        : new Response("", { status: 403 });
    }
    // A webhook's GET answers its server; a PUT of commands or a post answers a plain ok.
    const guild = url.includes("theirs") ? OTHER_GUILD : GUILD;
    return Response.json({ id: "1", guild_id: guild });
  };
}

beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  const ctx = testContext(db, ENV).ctx;
  ctx.fetch = stubDiscord();
  holder.ctx = ctx;
  calls = [];
  botIn = false;
  guildIcon = null;
  putStatus = 200;
  const [ws] = await db
    .insert(workspaces)
    .values({ unionId: 67109944, slug: "nse", discordGuildId: GUILD, leaderRoleIds: ["2"] })
    .returning({ id: workspaces.id });
  workspaceId = ws?.id ?? 0;
  const [user] = await db
    .insert(workspaceUsers)
    .values({ workspaceId, discordUserId: "u-1", displayName: "Ana" })
    .returning({ id: workspaceUsers.id });
  officer = (await createSession(db, workspaceId, user?.id ?? 0, T0, null, "officer")).token;
});

const post = (body: unknown) =>
  route.POST(
    new Request(`${ORIGIN}/api/w/nse/discord`, {
      method: "POST",
      headers: {
        origin: ORIGIN,
        "content-type": "application/json",
        cookie: `${SESSION_COOKIE}=${officer}`,
      },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ slug: "nse" }) },
  );

const save = (url: string, requestId = crypto.randomUUID()) =>
  post({
    action: "webhook",
    channel: "members",
    url,
    name: "#town-square",
    forum: false,
    requestId,
  });

const access = async () => {
  const a = await requireWorkspace(db, "nse", { get: () => ({ value: officer }) }, T0);
  if (!a.ok) throw new Error("no access");
  return a;
};

/** What a publishing route hands noticeChannels from its AppContext. */
const opener = (env = ENV, report: AppContext["report"] = () => undefined) => ({ env, report });

describe("POST /api/w/[slug]/discord (D129)", () => {
  it("Check: says the bot is missing, then registers only the commands on, in this server only", async () => {
    const missing = await post({ action: "check" });
    expect([missing.status, await missing.json()]).toEqual([409, { code: "bot_missing" }]);
    expect(calls.filter((c) => c.method === "PUT")).toEqual([]);

    botIn = true;
    const found = await post({ action: "check" });
    // A new alliance has the paid Translate commands off (D126): only the free Send to LAPTracker and
    // `/join` (issue 868) are registered.
    expect(await found.json()).toEqual({
      firstSeen: true,
      commands: ["Send to LAPTracker", "join"],
    });
    const puts = calls.filter((c) => c.method === "PUT");
    expect(puts.map((p) => p.url)).toEqual([
      `https://discord.test/api/v10/applications/${ENV.DISCORD_CLIENT_ID}/guilds/${GUILD}/commands`,
    ]);
    expect(JSON.parse(puts[0]?.body ?? "")).toEqual([
      { name: "Send to LAPTracker", type: 3 },
      JOIN_COMMAND,
    ]);
    const [state] = await db.select().from(workspaceDiscord);
    expect(state?.commands).toEqual(["Send to LAPTracker", "join"]);
    expect(await (await post({ action: "check" })).json()).toMatchObject({ firstSeen: false });
  });

  it("Check keeps the server's icon hash for Branding, and clears it when the icon is gone", async () => {
    botIn = true;
    guildIcon = "e".repeat(32);
    await post({ action: "check" });
    expect((await db.select().from(workspaces))[0]?.discordIconHash).toBe("e".repeat(32));
    guildIcon = null;
    await post({ action: "check" });
    expect((await db.select().from(workspaces))[0]?.discordIconHash).toBeNull();
  });

  it("refuses a webhook of another server, and saves its own sealed, never answering the URL", async () => {
    const theirs = await save(THEIRS);
    expect([theirs.status, await theirs.json()]).toEqual([422, { code: "wrong_server" }]);
    expect(await db.select().from(workspaceWebhooks)).toEqual([]);

    const ours = await save(OURS);
    const text = await ours.text();
    expect(JSON.parse(text)).toEqual({
      channels: [
        { channel: "leaders", state: "none", name: null },
        { channel: "members", state: "set", name: "town-square" },
        { channel: "shield", state: "none", name: null },
      ],
    });
    expect(text).not.toContain("ours-test");
    const [row] = await db.select().from(workspaceWebhooks);
    expect(JSON.stringify(row)).not.toContain("ours-test");
    // The check went to the API base (a stub here), and posted nothing.
    const gets = calls.filter((c) => c.url.includes("/webhooks/"));
    expect(
      gets.map((c) => [c.method, c.url.startsWith("https://discord.test/api/v10/webhooks/")]),
    ).toEqual([
      ["GET", true],
      ["GET", true],
    ]);
  });

  it("makes no second check for a repeat of a save's request id (D100)", async () => {
    const id = crypto.randomUUID();
    expect((await save(OURS, id)).status).toBe(200);
    expect((await save(OURS, id)).status).toBe(200);
    expect(calls.filter((c) => c.url.includes("/webhooks/"))).toHaveLength(1);
  });

  it("posts only to a saved webhook, never to an environment value, before a save or after Remove", async () => {
    // The retired variable, still in the process environment and in the env object a stale caller passes.
    vi.stubEnv("WORKSPACE_DISCORD_WEBHOOKS", JSON.stringify(OLD_SITE_HOOKS));
    const stale = { ...ENV, WORKSPACE_DISCORD_WEBHOOKS: OLD_SITE_HOOKS } as typeof ENV;
    const nothing = async () => {
      expect(await noticeChannels(db, await access(), opener(stale))).toEqual({
        members: null,
        leaders: null,
      });
      expect((await webhookViews(db, await access(), stale)).map((v) => v.state)).toEqual([
        "none",
        "none",
        "none",
      ]);
      expect((await post({ action: "test", channel: "members" })).status).toBe(409);
    };
    await nothing();
    await save(OURS);
    // A workspace that never saved Branding posts exactly as before: no name or avatar override.
    expect((await noticeChannels(db, await access(), opener())).members).toEqual({
      url: OURS,
      name: "town-square",
      forum: false,
      look: {},
    });
    // Once an officer saved a title (issue 462), it posts as that title, with the icon from our own address.
    await db.update(workspaces).set({ brandTitle: "Night Watch" });
    const members = (await noticeChannels(db, await access(), { ...opener(), origin: ORIGIN }))
      .members;
    expect(members?.look).toEqual({
      username: "Night Watch",
      avatar_url: `${ORIGIN}/icon/512`,
    });
    await post({ action: "remove_webhook", channel: "members" });
    calls = [];
    await nothing();
    expect(calls.filter((c) => c.url.includes("/webhooks/"))).toEqual([]);
    vi.unstubAllEnvs();
  });

  it("sends one test message that pings no one, and logs no webhook", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    await save(OURS);
    calls = [];
    const res = await post({ action: "test", channel: "members" });
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url.startsWith(asked(OURS))).toBe(true);
    expect(JSON.parse(calls[0]?.body ?? "")).toMatchObject({ allowed_mentions: { parse: [] } });
    expect(JSON.stringify(log.mock.calls)).not.toContain("ours-test");
    log.mockRestore();
  });

  it("allows 5 Checks, 10 saves and 5 test messages per 15 minutes, refused ones included", async () => {
    for (let i = 0; i < 5; i++) expect((await post({ action: "check" })).status).toBe(409);
    expect((await post({ action: "check" })).status).toBe(429);
    for (let i = 0; i < 10; i++) expect((await save(THEIRS)).status).toBe(422);
    expect((await save(OURS)).status).toBe(429);
    // The leaders' channel has no webhook.
    for (let i = 0; i < 5; i++) {
      expect((await post({ action: "test", channel: "leaders" })).status).toBe(409);
    }
    expect((await post({ action: "test", channel: "leaders" })).status).toBe(429);
    expect(await db.select().from(workspaceWebhooks)).toEqual([]);
  });

  it("answers commands_failed when Discord refuses the commands, recording none", async () => {
    botIn = true;
    putStatus = 500;
    const res = await post({ action: "check" });
    expect([res.status, await res.json()]).toEqual([
      502,
      { code: "commands_failed", firstSeen: true },
    ]);
    const [state] = await db.select().from(workspaceDiscord);
    expect(state?.commands).toBeNull();
  });

  it("builds an install link for this server only, with D101's permissions", async () => {
    const link = new URL((await botView(db, await access(), ENV)).installUrl ?? "");
    expect(link.origin + link.pathname).toBe("https://discord.test/api/oauth2/authorize");
    expect(Object.fromEntries(link.searchParams)).toEqual({
      client_id: ENV.DISCORD_CLIENT_ID,
      scope: "bot applications.commands",
      permissions: "309506083840",
      guild_id: GUILD,
      disable_guild_select: "true",
    });
  });

  it("asks for a saved webhook again after the master key changes, posting nowhere", async () => {
    await save(OURS);
    const rotated = { ...ENV, WORKSPACE_KEYS_SECRET: Buffer.alloc(32, 7).toString("base64") };
    const views = await webhookViews(db, await access(), rotated);
    expect(views.find((v) => v.channel === "members")?.state).toBe("reenter");
    expect((await noticeChannels(db, await access(), opener(rotated))).members).toBeNull();
  });

  it("reports a saved webhook that no longer opens with where and its code only, and posts nowhere (D71)", async () => {
    await save(OURS);
    // The row changed under the same master key: its tag no longer authenticates.
    const [row] = await db.select().from(workspaceWebhooks);
    const flipped = Buffer.from(row?.ciphertext ?? "", "base64").map((b, i) =>
      i === 0 ? b ^ 1 : b,
    );
    await db.update(workspaceWebhooks).set({ ciphertext: Buffer.from(flipped).toString("base64") });
    const report = vi.fn<AppContext["report"]>();
    expect((await noticeChannels(db, await access(), opener(ENV, report))).members).toBeNull();
    expect(report.mock.calls).toEqual([
      [
        expect.any(Error),
        { route: "lib/private/discord-webhooks.ts", kind: "w.webhook.open_failed" },
      ],
    ]);
    expect(Object.keys(report.mock.calls[0]?.[1] ?? {}).sort()).toEqual(["kind", "route"]);
  });
});

describe("the member role a /join approval gives (issue 868)", () => {
  const role = (n: number) => `90000000000000061${n}`;
  const [member, integration, bot, top, officers, admins] = [1, 2, 3, 4, 5, 6].map(role) as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  /** The server's roles as Discord answers them, and the bot holding its own; anything else is a 404. */
  function stubRoles(extra: { id: string; name: string; position: number; permissions: string }[]) {
    const roles = [
      { id: GUILD, name: "@everyone", position: 0, permissions: "1024" },
      { id: member, name: "Member", position: 1, permissions: "3072" },
      { id: integration, name: "Some app", position: 2, permissions: "0", managed: true },
      { id: bot, name: "LAPTracker", position: 5, permissions: "268435456", managed: true },
      { id: top, name: "Top", position: 8, permissions: "0" },
      ...extra,
    ];
    const ctx = holder.ctx as AppContext;
    ctx.fetch = async (input) => {
      const url = String(input);
      if (url.endsWith(`/guilds/${GUILD}/roles`)) return Response.json(roles);
      if (url.endsWith(`/guilds/${GUILD}/members/${ENV.DISCORD_CLIENT_ID}`))
        return Response.json({ roles: [bot] });
      return new Response("", { status: 404 });
    };
  }

  /** `role` is not offered, and saving it is refused with nothing stored. */
  async function refused(role: string) {
    const listed = (await (await post({ action: "roles" })).json()) as { roles: unknown };
    expect(listed.roles).toEqual([{ id: member, name: "Member" }]);
    const saved = await post({ action: "member_role", role });
    expect([saved.status, await saved.json()]).toEqual([422, { code: "not_below" }]);
    expect((await db.select().from(workspaceDiscord))[0]?.memberRoleId ?? null).toBeNull();
  }

  it("offers and saves only a role below the bot's highest, as Discord says at save time", async () => {
    stubRoles([]);
    await refused(top);
    const below = await post({ action: "member_role", role: member });
    expect(await below.json()).toEqual({ role: { id: member, name: "Member" } });
    expect(await db.select().from(workspaceDiscord)).toMatchObject([
      { memberRoleId: member, memberRoleName: "Member" },
    ]);
  });

  it("never offers or saves a leadership role, which would make its holder an officer", async () => {
    await db.update(workspaces).set({ leaderRoleIds: ["2", officers] });
    stubRoles([{ id: officers, name: "R4", position: 3, permissions: "1024" }]);
    await refused(officers);
  });

  it("never offers or saves a role with Administrator or another powerful permission", async () => {
    stubRoles([{ id: admins, name: "Helpers", position: 3, permissions: String(1n << 3n) }]);
    await refused(admins);
  });
});
