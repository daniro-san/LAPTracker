// "Choose a role" (issue 976): the route answers the list, or the one reason Discord's answers prove. The
// calls ask for API v10, whose permissions are complete text: the stub knows no other address, as a call with
// no version would get API v6's numbers. Discord is a stub; invented ids and names only.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { AppContext } from "@/lib/app-context";
import { TEST_ENV, testContext } from "@/lib/app-context.test-helpers";
import { T0 } from "@/lib/collector.test-helpers";
import type { Db } from "@/lib/db";
import { openTestDb, truncateAll } from "@/lib/db.test-helpers";
import {
  ORDINARY_BITS,
  permissionsOf,
  REFUSED_BITS,
} from "@/lib/private/discord-permissions.test-helpers";
import { createSession, SESSION_COOKIE } from "@/lib/private/session";
import { workspaces, workspaceUsers } from "@/lib/schema";
import { workspaceDiscord } from "@/lib/schema-discord";

const holder = vi.hoisted(() => ({ ctx: null as AppContext | null }));
vi.mock("@/lib/app-context", async (original) => ({
  ...(await original<typeof import("@/lib/app-context")>()),
  getAppContext: () => holder.ctx,
}));

const route = await import("./route");

const ORIGIN = "https://laptracker.test";
const GUILD = "900000000000000101";
const [MEMBER, BOT, OFFICERS, HELPERS, SOME_APP, TOP] = [1, 2, 3, 4, 5, 6].map(
  (n) => `90000000000000061${n}`,
) as [string, string, string, string, string, string];
const ENV = {
  ...TEST_ENV,
  DISCORD_CLIENT_ID: "900000000000000505",
  DISCORD_BOT_TOKEN: "bot-token-for-tests-only",
  DISCORD_API_BASE_URL: "https://discord.test/api",
};
const MANAGE_ROLES = 1 << 28;
const MENTION_EVERYONE = 1 << 17;
const ADMINISTRATOR = 1 << 3;

type StubRole = Record<string, unknown> & { id: string };
const everyone = { id: GUILD, name: "@everyone", position: 0, permissions: "1024" };
const member = { id: MEMBER, name: "Member", position: 1, permissions: "3072" };
const bot = {
  id: BOT,
  name: "LAPTracker",
  position: 5,
  permissions: String(MANAGE_ROLES),
  managed: true,
};
const officers = { id: OFFICERS, name: "R4", position: 3, permissions: "1024" };
const helpers = {
  id: HELPERS,
  name: "Helpers",
  position: 2,
  permissions: String(MENTION_EVERYONE),
};
const someApp = { id: SOME_APP, name: "Some app", position: 4, permissions: "0", managed: true };
const top = { id: TOP, name: "Top", position: 8, permissions: "0" };

const NOTHING_HIDDEN = { above: false, powerful: [], leadership: false, managed: false };
const offered = { id: MEMBER, name: "Member" };

let db: Db;
let officer = "";
/** The stub's answers to the two reads; `null` is no answer. */
let rolesAnswer: () => Response | null;
let botAnswer: () => Response | null;

const answerRoles = (roles: StubRole[]) => (rolesAnswer = () => Response.json(roles));
const answerBot = (body: object) => (botAnswer = () => Response.json(body));
const refusal = (status: number, code: number) => () =>
  Response.json({ message: "refused", code }, { status });

beforeAll(async () => {
  db = await openTestDb();
});
beforeEach(async () => {
  await truncateAll(db);
  const ctx = testContext(db, ENV).ctx;
  answerRoles([everyone, member, bot]);
  answerBot({ roles: [BOT] });
  ctx.fetch = async (input) => {
    const url = String(input);
    const guild = `https://discord.test/api/v10/guilds/${GUILD}`;
    let answer: Response | null = new Response("", { status: 404 });
    if (url === `${guild}/roles`) answer = rolesAnswer();
    if (url === `${guild}/members/${ENV.DISCORD_CLIENT_ID}`) answer = botAnswer();
    if (!answer) throw new TypeError("fetch failed");
    return answer;
  };
  holder.ctx = ctx;
  const [ws] = await db
    .insert(workspaces)
    .values({ unionId: 67109944, slug: "nse", discordGuildId: GUILD, leaderRoleIds: [OFFICERS] })
    .returning({ id: workspaces.id });
  const [user] = await db
    .insert(workspaceUsers)
    .values({ workspaceId: ws?.id ?? 0, discordUserId: "u-1", displayName: "Ana" })
    .returning({ id: workspaceUsers.id });
  officer = (await createSession(db, ws?.id ?? 0, user?.id ?? 0, T0, null, "officer")).token;
});

async function post(body: unknown) {
  const res = await route.POST(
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
  return { status: res.status, body: (await res.json()) as unknown };
}
const choose = () => post({ action: "roles" });

describe("Choose a role (issue 976)", () => {
  it.each(["", "/", "/v10", "/v10/", "/v6", "/v9/"])(
    "asks API v10 when the configured base ends with api%s, and lists and saves the role",
    async (end) => {
      const ctx = holder.ctx as AppContext;
      const env = { ...ctx.env, DISCORD_API_BASE_URL: `https://discord.test/api${end}` };
      holder.ctx = { ...ctx, env };
      expect(await choose()).toEqual({
        status: 200,
        body: { roles: [offered], hidden: NOTHING_HIDDEN },
      });
      expect((await post({ action: "member_role", role: MEMBER })).body).toEqual({ role: offered });
      expect(await db.select().from(workspaceDiscord)).toMatchObject([{ memberRoleId: MEMBER }]);
    },
  );

  it("never takes a role as safe from a number, which may be incomplete or rounded", async () => {
    // As API v6 would send every role, and one number past 2^53 that JSON rounds: its Kick Members is lost.
    const kick = (1n << 60n) | (1n << 1n);
    expect(BigInt(Number(kick)) & (1n << 1n)).toBe(0n);
    for (const permissions of [1024, 2 ** 31, Number(kick)]) {
      answerRoles([everyone, member, bot, { ...helpers, permissions }]);
      expect((await choose()).body).toMatchObject({ roles: [offered] });
      const saved = await post({ action: "member_role", role: HELPERS });
      expect(saved.body).toEqual({ code: "not_below" });
    }
    answerRoles([everyone, member, bot].map((r) => ({ ...r, permissions: Number(r.permissions) })));
    expect(await choose()).toEqual({ status: 502, body: { code: "unexpected" } });
    // The same value as text is exact: the permission is seen.
    answerRoles([everyone, member, bot, { ...helpers, permissions: String(kick) }]);
    expect((await choose()).body).toEqual({
      roles: [offered],
      hidden: { ...NOTHING_HIDDEN, powerful: ["Helpers"] },
    });
    expect(await db.select().from(workspaceDiscord)).toEqual([]);
  });

  it("reads permissions_new, which API v6 and v7 send beside a number cut at bit 30 (issue 989)", async () => {
    const timeout = permissionsOf([40]);
    const v6 = { ...helpers, permissions: Number(timeout) & 0x7fffffff, permissions_new: timeout };
    answerRoles([everyone, member, bot, v6]);
    expect((await choose()).body).toEqual({
      roles: [offered],
      hidden: { ...NOTHING_HIDDEN, powerful: ["Helpers"] },
    });
    answerRoles([everyone, bot, { ...v6, permissions_new: permissionsOf(ORDINARY_BITS) }]);
    expect((await choose()).body).toMatchObject({ roles: [{ id: HELPERS, name: "Helpers" }] });
  });

  it("says why roles are not listed, with the names of only the roles to change", async () => {
    answerRoles([everyone, member, helpers, officers, someApp, bot, top]);
    const hidden = { above: true, powerful: ["Helpers"], leadership: true, managed: true };
    expect(await choose()).toEqual({ status: 200, body: { roles: [offered], hidden } });
    // No role is left: the same reasons, with an empty list.
    answerRoles([everyone, helpers, officers, someApp, bot, top]);
    expect(await choose()).toEqual({ status: 200, body: { roles: [], hidden } });
    // Only permissions: nothing claims a role is above the bot.
    answerRoles([everyone, helpers, bot]);
    expect((await choose()).body).toEqual({
      roles: [],
      hidden: { ...NOTHING_HIDDEN, powerful: ["Helpers"] },
    });
    // Only the order.
    answerRoles([everyone, top, bot]);
    expect((await choose()).body).toEqual({
      roles: [],
      hidden: { ...NOTHING_HIDDEN, above: true },
    });
  });

  it("leaves out a role it can't read, and still lists the others", async () => {
    const odd = { id: TOP, name: "Odd", position: 1, permissions: null };
    answerRoles([everyone, odd, member, bot]);
    expect((await choose()).body).toMatchObject({ roles: [offered] });
    expect((await post({ action: "member_role", role: TOP })).body).toEqual({ code: "not_below" });
    // With nothing else to offer, it can't say why the list is empty.
    answerRoles([everyone, odd, bot]);
    expect(await choose()).toEqual({ status: 502, body: { code: "unexpected" } });
  });
});

describe("a role that must never be given (INVARIANT discord.role-below-bot)", () => {
  const unsafe = { id: TOP, name: "Unsafe", position: 1, permissions: "0" };

  it.each<[string, StubRole]>([
    ["at the bot's highest role", { ...unsafe, position: bot.position }],
    ["above it", { ...unsafe, position: bot.position + 1 }],
    ["managed by an integration", { ...unsafe, managed: true }],
    ["a leadership role", { ...unsafe, id: OFFICERS }],
    ["@everyone", { ...everyone, position: 1 }],
    ...REFUSED_BITS.map((bit): [string, StubRole] => [
      `with permission bit ${bit}`,
      { ...unsafe, permissions: permissionsOf([...ORDINARY_BITS, bit]) },
    ]),
  ])("%s: is not offered, and not saved", async (_, role) => {
    answerRoles([...(role.id === GUILD ? [] : [everyone]), member, bot, role]);
    expect((await choose()).body).toMatchObject({ roles: [offered] });
    const saved = await post({ action: "member_role", role: role.id });
    expect(saved).toEqual({ status: 422, body: { code: "not_below" } });
    expect(await db.select().from(workspaceDiscord)).toEqual([]);
  });

  it("offers and saves a role with every ordinary member permission (D180)", async () => {
    answerRoles([
      everyone,
      bot,
      { ...unsafe, name: "Members", permissions: permissionsOf(ORDINARY_BITS) },
    ]);
    const role = { id: TOP, name: "Members" };
    expect((await choose()).body).toEqual({ roles: [role], hidden: NOTHING_HIDDEN });
    expect((await post({ action: "member_role", role: TOP })).body).toEqual({ role });
  });
});

describe("the bot's own permissions (issue 976)", () => {
  const plainBot = { ...bot, permissions: "1024" };
  const noManage = { status: 409, body: { code: "no_manage_roles" } };

  it("says the bot can't manage roles before anything is saved", async () => {
    answerRoles([everyone, member, plainBot]);
    expect(await choose()).toEqual(noManage);
    expect(await post({ action: "member_role", role: MEMBER })).toEqual(noManage);
    expect(await db.select().from(workspaceDiscord)).toEqual([]);
  });

  it("adds up the bot's roles and @everyone, and Administrator allows everything", async () => {
    const manageRoles = String(MANAGE_ROLES);
    answerRoles([{ ...everyone, permissions: manageRoles }, member, plainBot]);
    expect((await choose()).body).toMatchObject({ roles: [offered] });
    answerRoles([everyone, member, { ...plainBot, permissions: String(ADMINISTRATOR) }]);
    expect((await choose()).body).toMatchObject({ roles: [offered] });
    // A role the bot doesn't have gives it nothing.
    answerRoles([everyone, member, plainBot, { ...top, permissions: manageRoles }]);
    expect(await choose()).toEqual(noManage);
  });

  it("doesn't say the bot can't manage roles when one of its roles could not be read", async () => {
    answerRoles([everyone, member, { ...plainBot, permissions: null }]);
    expect(await choose()).toEqual({ status: 502, body: { code: "unexpected" } });
  });

  it("says when the bot is timed out, unless it is an administrator", async () => {
    const until = (ms: number) => new Date(T0.getTime() + ms).toISOString();
    answerBot({ roles: [BOT], communication_disabled_until: until(1) });
    expect(await choose()).toEqual({ status: 409, body: { code: "timed_out" } });
    answerBot({ roles: [BOT], communication_disabled_until: until(0) });
    expect((await choose()).body).toMatchObject({ roles: [offered] });
    answerBot({ roles: [BOT], communication_disabled_until: until(1) });
    answerRoles([everyone, member, { ...bot, permissions: String(ADMINISTRATOR) }]);
    expect((await choose()).body).toMatchObject({ roles: [offered] });
  });
});

describe("Discord's refusals (issue 976)", () => {
  const html = (status: number) => () => new Response("<html></html>", { status });

  it.each([
    ["Unknown guild", refusal(404, 10004), 409, "bot_missing"],
    ["Missing access", refusal(403, 50001), 409, "bot_missing"],
    ["a 403 that isn't about the server", html(403), 502, "unexpected"],
    ["a 404 that isn't about the server", html(404), 502, "unexpected"],
    ["a bad bot token", refusal(401, 0), 503, "token_refused"],
    ["too many requests", refusal(429, 0), 503, "busy"],
    ["an error at Discord", html(502), 503, "busy"],
    ["no answer", () => null, 503, "unreachable"],
    ["a body that isn't JSON", html(200), 502, "unexpected"],
    ["a body that isn't a list", () => Response.json({}), 502, "unexpected"],
  ])("%s: says only what it proves", async (_, answer, status, code) => {
    rolesAnswer = answer;
    expect(await choose()).toEqual({ status, body: { code } });
  });

  it("doesn't say the bot is out of a server whose roles it just read", async () => {
    botAnswer = refusal(404, 10007);
    expect(await choose()).toEqual({ status: 502, body: { code: "unexpected" } });
  });
});
