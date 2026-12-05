// Issue 1248: every Discord request goes through lib/http-discord, on API v10 with Discord's User-Agent. The
// helper's own rules, then a read of the server code: no other module builds a Discord address from the
// configured base or calls fetch where Discord is concerned, except the few listed with their reason.
import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { discordApi, discordAuthorizeUrl, discordWebhook } from "./http-discord";

/** A fetch that answers 204 and keeps each request's address and headers. */
function recorder() {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), headers: init?.headers as Record<string, string> });
    return new Response(null, { status: 204 });
  };
  return { calls, fetcher };
}

const AGENT = /^DiscordBot \(https:\/\/github\.com\/daniro-san\/LAPTracker, \S+\)$/;

describe("lib/http-discord", () => {
  it.each(["", "/", "/v6", "/v9/", "/v10"])(
    "asks API v10 when the base ends with api%s, with the User-Agent and the caller's headers",
    async (end) => {
      const { calls, fetcher } = recorder();
      await discordApi(fetcher, `https://discord.test/api${end}`, "/guilds/1/roles", {
        headers: { authorization: "Bot t" },
      });
      expect(calls[0]?.url).toBe("https://discord.test/api/v10/guilds/1/roles");
      expect(calls[0]?.headers.authorization).toBe("Bot t");
      expect(calls[0]?.headers["user-agent"]).toMatch(AGENT);
    },
  );

  it.each([
    "https://discord.com/api/webhooks/9/tok",
    "https://discordapp.com/api/webhooks/9/tok",
    "https://discord.com/api/v9/webhooks/9/tok",
  ])(
    "posts to the saved webhook %s on API v10 at discord.com, with the User-Agent",
    async (saved) => {
      const { calls, fetcher } = recorder();
      await discordWebhook(fetcher, saved, "/messages/5?thread_id=7", { method: "PATCH" });
      expect(calls[0]?.url).toBe(
        "https://discord.com/api/v10/webhooks/9/tok/messages/5?thread_id=7",
      );
      expect(calls[0]?.headers["user-agent"]).toMatch(AGENT);
    },
  );

  it("links the authorize page without a version: it is a page, not the API", () => {
    const query = new URLSearchParams({ client_id: "1" });
    expect(discordAuthorizeUrl("https://discord.com/api/v10/", query)).toBe(
      "https://discord.com/api/oauth2/authorize?client_id=1",
    );
  });
});

/** Server files that call fetch and mention Discord, and why none of those calls is to Discord's API. */
const NOT_DISCORD_API: Record<string, string> = {
  "app/_ui/admin/actions.ts": "the browser's call to the site's own /api/admin routes",
  "lib/analytics/server.ts": "PostHog's ingest",
  "lib/app-context.ts": "the fetch every module is given; it adds nothing",
  "lib/private/import-discord.ts": "a screenshot's attachment on Discord's CDN, not the API",
};

const sources = () =>
  ["lib", "app", "scripts"].flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .map((f) => `${dir}/${f}`)
      .filter((f) => f.endsWith(".ts") && !/\.test\.ts$|test-helpers\.ts$/.test(f))
      .filter((f) => f !== "lib/http-discord.ts"),
  );

describe("every Discord request goes through lib/http-discord (issue 1248)", () => {
  it("no module builds an address from DISCORD_API_BASE_URL itself", () => {
    const built = sources().filter((f) =>
      /\b(DISCORD_API_BASE_URL|discordBase|baseUrl)\s*\.replace\(|\$\{[^}]*\b(DISCORD_API_BASE_URL|discordBase|config\.baseUrl)\b[^}]*\}/.test(
        readFileSync(f, "utf8"),
      ),
    );
    expect(built).toEqual([]);
  });

  it("no module that mentions Discord or a webhook calls fetch itself, but the listed ones", () => {
    const direct = sources().filter((f) => {
      const text = readFileSync(f, "utf8");
      return (
        /discord|webhook/i.test(text) && /\b(fetch|fetcher|doFetch|fetchFn)\(|\.fetch\(/.test(text)
      );
    });
    expect(direct.sort()).toEqual(Object.keys(NOT_DISCORD_API).sort());
  });
});
