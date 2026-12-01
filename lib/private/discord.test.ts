import { afterEach, describe, expect, it, vi } from "vitest";

import { DiscordFailure, exchangeCode, readMember } from "./discord";
import { manageable } from "./invite-discord";

const CONFIG = { clientId: "1", clientSecret: "secret", baseUrl: "https://discord.test/api" };

/** Discord with one account: its global display name and its nickname in the server. */
const discord =
  (globalName: string | null, nick: string | null): typeof fetch =>
  async (input) => {
    const url = String(input);
    if (url.endsWith("/oauth2/token")) return Response.json({ access_token: "token" });
    if (url.endsWith("/users/@me"))
      return Response.json({
        id: "200000000000000001",
        username: "tavish_77",
        global_name: globalName,
      });
    return Response.json({ nick, roles: [] });
  };

const nameFrom = async (globalName: string | null, nick: string | null) => {
  const member = await readMember(
    discord(globalName, nick),
    CONFIG,
    "code",
    "https://x.test/cb",
    "9",
  );
  return member.ok ? member.displayName : member.code;
};

describe("the officer's name at sign-in (issue 334)", () => {
  it("is the server nickname, else the global display name, else the username", async () => {
    expect(await nameFrom("Tavish", "Tavish•Fearne")).toBe("Tavish•Fearne");
    expect(await nameFrom("Tavish", null)).toBe("Tavish");
    expect(await nameFrom(null, null)).toBe("tavish_77");
  });
});

describe("Discord's answers at an invite's sign-in (issue 1063)", () => {
  /** Discord answering each call with the next of `answers`, and the calls it got. */
  const discordSaying = (...answers: (() => Response)[]) => {
    const calls: string[] = [];
    const fetcher: typeof fetch = async (input) => {
      calls.push(String(input));
      return (answers[calls.length - 1] ?? answers.at(-1) ?? (() => Response.json({})))();
    };
    return { fetcher, calls };
  };
  const ok = () => Response.json({ access_token: "token" });
  const logged = () => vi.spyOn(console, "info").mockImplementation(() => undefined);
  const lines = (spy: ReturnType<typeof logged>) =>
    spy.mock.calls.map(([line]) => JSON.parse(String(line)) as Record<string, unknown>);
  afterEach(() => vi.restoreAllMocks());

  it("keeps the servers Discord listed well and skips, and counts, one it shaped oddly", () => {
    const spy = logged();
    const guilds = manageable([
      { id: "700000000000000101", name: "Hall", owner: true, permissions: "0" },
      { id: "not-a-snowflake", name: null, permissions: 8 },
      { id: "700000000000000103", name: "Annex", owner: false, permissions: "32" },
    ]);
    expect(guilds?.map((g) => g.name)).toEqual(["Annex", "Hall"]);
    expect(lines(spy)).toEqual([{ code: "w.invite.guilds_skipped", skipped: 1 }]);
  });

  it("reads the unversioned API's v6 shape: a numeric permissions and the string permissions_new", () => {
    const spy = logged();
    const guilds = manageable([
      {
        id: "700000000000000201",
        name: "Garrison",
        owner: false,
        permissions: 2147483647,
        permissions_new: "1099511627775",
      },
      {
        id: "700000000000000202",
        name: "Owned",
        owner: true,
        permissions: 0,
        permissions_new: "0",
      },
      {
        id: "700000000000000203",
        name: "Guest",
        owner: false,
        permissions: 1024,
        permissions_new: "1024",
      },
      { id: "700000000000000204", name: "Managers", owner: false, permissions: 32 },
    ]);
    expect(guilds?.map((g) => g.name)).toEqual(["Garrison", "Managers", "Owned"]);
    expect(lines(spy)).toEqual([]);
  });

  it("retries a read once after a 429 or a 5xx, and then gives up with its status", async () => {
    logged();
    const busy = () => new Response("", { status: 429, headers: { "retry-after": "0" } });
    const me = () => Response.json({ id: "1", username: "u" });
    const once = discordSaying(ok, busy, me);
    const get = await exchangeCode(once.fetcher, CONFIG, "code", "https://x.test/cb");
    if (get instanceof DiscordFailure) throw new Error("exchange failed");
    expect(await get("/users/@me")).toEqual({ id: "1", username: "u" });
    const down = discordSaying(ok, () => new Response("", { status: 503 }));
    const get2 = await exchangeCode(down.fetcher, CONFIG, "code", "https://x.test/cb");
    if (get2 instanceof DiscordFailure) throw new Error("exchange failed");
    expect(await get2("/users/@me/guilds")).toEqual(new DiscordFailure("guilds", 503));
    expect(down.calls.filter((url) => url.endsWith("/guilds"))).toHaveLength(2);
  });

  it("never retries the code exchange, and logs its status, content type and Discord's error code only", async () => {
    const spy = logged();
    const refused = discordSaying(() =>
      Response.json(
        { error: "invalid_grant", error_description: 'Invalid "code" in request.' },
        { status: 400 },
      ),
    );
    expect(await exchangeCode(refused.fetcher, CONFIG, "code-1", "https://x.test/cb")).toEqual(
      new DiscordFailure("token", 400),
    );
    const limited = discordSaying(
      () =>
        new Response("<html>Error 1015</html>", {
          status: 429,
          headers: { "content-type": "text/html; charset=UTF-8" },
        }),
    );
    await exchangeCode(limited.fetcher, CONFIG, "code-2", "https://x.test/cb");
    expect([refused.calls.length, limited.calls.length]).toEqual([1, 1]);
    expect(lines(spy)).toEqual([
      {
        code: "w.discord.failed",
        step: "token",
        status: 400,
        type: "application/json",
        error: "invalid_grant",
      },
      { code: "w.discord.failed", step: "token", status: 429, type: "text/html" },
    ]);
  });
});
