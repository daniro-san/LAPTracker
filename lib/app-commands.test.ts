import { describe, expect, it, vi } from "vitest";

import {
  APP_COMMANDS,
  commandsFor,
  IMPORT_COMMAND,
  JOIN_COMMAND,
  registerAppCommands,
} from "./app-commands";
import { FEATURES } from "./workspace-features";

const env = {
  DISCORD_CLIENT_ID: "900000000000000001",
  DISCORD_CLIENT_SECRET: "client-secret-for-tests",
  DISCORD_API_BASE_URL: "https://discord.test/api/",
};
const OGS = "1544808864262914060";
const OTHER = "1544808864262914061";
const all = (guildId: string) => ({ guildId, commands: APP_COMMANDS });

describe("registerAppCommands (D96, D101)", () => {
  it("takes a client-credentials token, then PUTs the three commands in each guild and returns each status", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      if (String(url).endsWith("/oauth2/token")) {
        return Response.json({ access_token: "bearer-for-tests", token_type: "Bearer" });
      }
      return String(url).includes(OGS)
        ? Response.json([{ id: "1", ...IMPORT_COMMAND }])
        : Response.json({ message: "Missing Access", code: 50001 }, { status: 403 });
    });

    const result = await registerAppCommands(env, fetcher as typeof fetch, [OGS, OTHER].map(all));

    expect(result).toEqual({
      ok: true,
      guilds: [
        { guildId: OGS, status: 200 },
        { guildId: OTHER, status: 403 },
      ],
    });
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(JSON.stringify(result)).not.toContain("bearer-for-tests");

    const [token, ...puts] = calls;
    expect(token?.url).toBe("https://discord.test/api/v10/oauth2/token");
    const basic = Buffer.from(`${env.DISCORD_CLIENT_ID}:${env.DISCORD_CLIENT_SECRET}`).toString(
      "base64",
    );
    expect(new Headers(token?.init.headers).get("authorization")).toBe(`Basic ${basic}`);
    const form = new URLSearchParams(String(token?.init.body));
    expect(form.get("grant_type")).toBe("client_credentials");
    expect(form.get("scope")).toBe("applications.commands.update");

    expect(puts.map((p) => [p.init.method, p.url])).toEqual([
      [
        "PUT",
        `https://discord.test/api/v10/applications/${env.DISCORD_CLIENT_ID}/guilds/${OGS}/commands`,
      ],
      [
        "PUT",
        `https://discord.test/api/v10/applications/${env.DISCORD_CLIENT_ID}/guilds/${OTHER}/commands`,
      ],
    ]);
    for (const put of puts) {
      expect(new Headers(put.init.headers).get("authorization")).toBe("Bearer bearer-for-tests");
      // One PUT replaces the guild's whole set, so all of them go together (D101), `/join` too (issue 868).
      expect(JSON.parse(String(put.init.body))).toEqual([
        { name: "Send to LAPTracker", type: 3 },
        { name: "Translate for me", type: 3 },
        { name: "Translate for everyone", type: 3 },
        JOIN_COMMAND,
      ]);
    }
  });

  it("refuses without calling Discord when a credential is missing", async () => {
    const fetcher = vi.fn();
    for (const missing of ["DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET"] as const) {
      const result = await registerAppCommands(
        { ...env, [missing]: undefined },
        fetcher as typeof fetch,
        [OGS].map(all),
      );
      expect(result).toEqual({ ok: false, code: "no_credentials" });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("answers the token's refusal or no answer as discord_token, with no PUT", async () => {
    const refused = vi.fn(async () => new Response("", { status: 401 }));
    expect(await registerAppCommands(env, refused as typeof fetch, [OGS].map(all))).toEqual({
      ok: false,
      code: "discord_token",
      status: 401,
    });
    expect(refused).toHaveBeenCalledTimes(1);
    const down = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await registerAppCommands(env, down as typeof fetch, [OGS].map(all))).toEqual({
      ok: false,
      code: "discord_token",
      status: 0,
    });
    expect(down).toHaveBeenCalledTimes(1);
  });
});

describe("commandsFor (issue 483, D129)", () => {
  it("keeps only the commands whose feature is on", () => {
    expect(commandsFor(new Set(["discord_send", "squads"])).map((c) => c.name)).toEqual([
      "Send to LAPTracker",
    ]);
    expect(commandsFor(new Set())).toEqual([]);
  });
});

describe("/kills and /player are not registered yet (issue 922)", () => {
  const LIVE = ["Send to LAPTracker", "Translate for me", "Translate for everyone", "join"];

  it("leaves both out when every feature is on", () => {
    expect(commandsFor(new Set(FEATURES)).map((c) => c.name)).toEqual(LIVE);
    expect(APP_COMMANDS.map((c) => c.name)).toEqual(LIVE);
  });

  it("leaves both out of `pnpm discord:register`, which ignores the switches", async () => {
    const puts: { name: string }[][] = [];
    vi.stubEnv("DISCORD_CLIENT_ID", env.DISCORD_CLIENT_ID);
    vi.stubEnv("DISCORD_CLIENT_SECRET", env.DISCORD_CLIENT_SECRET);
    vi.stubEnv("DISCORD_API_BASE_URL", env.DISCORD_API_BASE_URL);
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url.endsWith("/oauth2/token")) return Response.json({ access_token: "b" });
      puts.push(JSON.parse(String(init?.body)) as { name: string }[]);
      return Response.json([]);
    });
    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const argv = process.argv;
    process.argv = ["node", "discord-register-command.ts", OGS];
    try {
      await import("../scripts/discord-register-command");
      expect(exit).toHaveBeenCalledWith(0);
      expect(puts.map((put) => put.map((c) => c.name))).toEqual([LIVE]);
    } finally {
      process.argv = argv;
      exit.mockRestore();
      log.mockRestore();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});
