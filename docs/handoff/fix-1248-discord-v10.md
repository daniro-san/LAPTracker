# fix/1248-discord-v10 — every Discord request on API v10, with Discord's User-Agent

Issue 1248 (dependency review of 2026-12-05).

## Built

- `lib/http-discord.ts`: the one module that makes Discord HTTP requests.
  - `discordApi(fetch, base, path, init)`: `{base without a version}/v10{path}`. `DISCORD_API_BASE_URL` stays overridable and may end with `/`, `/v6`, `/v9/`, `/v10` or nothing.
  - `discordWebhook(fetch, savedUrl, rest, init)`: a saved webhook (`discord.com` or `discordapp.com`, with or without a version) is called at `https://discord.com/api/v10/webhooks/…`. The stored URL is not changed.
  - `discordAuthorizeUrl(base, query)`: the authorize page, without a version (it is a page, not the API).
  - Every request gets `User-Agent: DiscordBot (https://github.com/daniro-san/LAPTracker, <BUILD_VERSION>)`.
- Call sites moved to the helper (22 request kinds in 10 modules). None builds its own base URL or headers now:
  - `lib/private/discord.ts`: `POST /oauth2/token`, `GET /users/@me`, `GET /users/@me/guilds`, `GET /users/@me/guilds/{id}/member`, and the sign-in authorize link.
  - `lib/private/invite-discord.ts`: `GET` and `POST /guilds/{id}/roles`, `PUT /guilds/{id}/members/{user}/roles/{role}`.
  - `lib/private/discord-member-role.ts`: `GET /guilds/{id}/roles`, `GET /guilds/{id}/members/{bot}`, `PUT …/roles/{role}`. Its own `/v10` base is gone.
  - `lib/private/discord-setup.ts`: `GET /guilds/{id}` and the bot's install link.
  - `lib/private/discord-webhooks.ts`: `GET /webhooks/{id}/{token}`.
  - `lib/private/discord-api.ts`: `PATCH /webhooks/{app}/{token}/messages/@original` and `POST /webhooks/{app}/{token}`, now through one private `toWebhook`.
  - `lib/private/discord-translate-run.ts`: `POST /channels/{id}/messages/{id}/threads`, `POST /channels/{id}/messages`, the follow-up.
  - `lib/app-commands.ts`: `POST /oauth2/token` (client credentials), `PUT /applications/{id}/guilds/{guild}/commands`.
  - `lib/discord-send.ts`: the owner's notification webhooks, POST `?wait=true` and PATCH `/messages/{id}` (D31, D137).
  - `lib/private/notice-publish.ts`: every saved-channel post (notices, thanks, catalog posts, join requests, garrison, the webhook test).
- v10 differences adapted:
  - Permissions are text only (v8 and later). `lib/private/invite-discord.ts` no longer reads a number or `permissions_new` in the server list. `lib/private/discord-member-role.ts` no longer reads `permissions_new`; a number was already refused.
  - v10 is not served on `discordapp.com`, so saved `discordapp.com` webhooks are called on `discord.com`.
- e2e: `e2e/stub-server.mjs` answers Discord's API only on `/discord/v10/…`, and only with a `DiscordBot (` User-Agent. `e2e/no-network.mjs` sends `https://discord.com/api/v10/webhooks/` to the stub. The two specs that read the stub's webhook path use `/discord/v10/webhooks/`.
- Tests:
  - `lib/http-discord.test.ts`: the helper's rules, plus a read of the server code. No module builds an address from `DISCORD_API_BASE_URL`, `discordBase` or `config.baseUrl`. No module that mentions Discord or a webhook calls fetch itself, except four listed with their reason (PostHog, the injected fetch, the admin card's own routes, the CDN picture).
  - `testContext`'s Discord stand-in (`lib/app-context.test-helpers.ts`) refuses a webhook request that is not on v10 or has no User-Agent. So every test that posts through it now checks both.
  - The server list's v6-shape test is replaced by a v10 test: a number is skipped and counted.
  - The member role's `permissions_new` test (issue 989) is removed. v10 never sends that field. The existing test that a number is never read covers this endpoint.
  - Other tests now expect the v10 address. `asked(url)` in `lib/shield-post.test-helpers.ts` gives a saved webhook's v10 address.

## Decisions

- **The User-Agent's URL is the repository** (`REPO_URL`, `lib/patch-notes.ts`), not a site URL. The code has no fixed site URL, since the origin comes from each request. Discord's docs ask for "the URL of your library". The repository is public.
- **The User-Agent's version is `BUILD_VERSION`** (D59: the release, the branch or `local`), not `package.json`'s version. `package.json` says `0.1.0` and is never raised: release-prepare.yml versions from tags.
- **The helper is `lib/http-discord.ts`, not `lib/discord-*.ts`.** The D71 ESLint zone keeps `lib/private` from importing `lib/discord-*`, and `lib/private` needs the helper.
- **Saved webhooks are rewritten when they are called, not when they are stored.** Stored URLs and their hashes (`lib/shield-post.ts` keys a message to its webhook's sha256) do not change.
- **Unchanged:** interaction signature verification, OAuth scopes, the bot's permissions. v10 needs no change to any of them.

## Deviations

- The task asked for `DiscordBot (<site url>, <package version>)`. The repository URL and `BUILD_VERSION` are used instead, for the reasons above.
- The CDN picture download in `lib/private/import-discord.ts` does not go through the helper. It reads `cdn.discordapp.com`, which is not the HTTP API the User-Agent rule covers.

## Verified

- Research: Discord's docs at `discord/discord-api-docs` commit `bb648495` (2026-12-04):
  - `developers/reference.mdx`, "API Versioning": v10 and v9 are available. v8, v7 and v6 are deprecated. v6 is the default for an address with no version. v3 to v5 answer 400.
  - `developers/reference.mdx`, "User Agent": `User-Agent: DiscordBot ($url, $versionNumber)`. "Client requests that do not have a valid User Agent specified may be blocked".
  - `developers/change-log.mdx`, "API and Gateway V8" (2020-09-24): permissions become strings, `permissions_new` is removed, and `Retry-After` is in seconds. `lib/private/discord.ts` already read it as seconds, which is now right.
  - `developers/change-log.mdx`, "API v9" (2021-04-28): threads.
  - `developers/change-log.mdx`, "API v10" (2022-02-14):
    - `embeds`, not `embed` (we send `embeds`);
    - `X-Audit-Log-Reason`, not a `reason` body (we send none);
    - a PATCH that adds attachments must list them all (`lib/notify.ts` already sends `attachments`);
    - v10 is not served on `discordapp.com`.
  - `developers/topics/oauth2.mdx`: the token URL; its examples use `https://discord.com/api/v10`.
  - `developers/topics/permissions.mdx`, role object: `permissions` is a string. `color` is deprecated but still returned.
  - `developers/resources/user.mdx`: Get Current User Guilds (`permissions` as a string), Get Current User Guild Member.
  - `developers/resources/guild.mdx`: Get Guild, Get Guild Roles, Get Guild Member, Create Guild Role (`permissions` as a string), Add Guild Member Role.
  - `developers/resources/webhook.mdx`: Get Webhook with Token (`guild_id`), Execute Webhook (`wait`, `thread_id`, `thread_name`), Edit Webhook Message (the v10 `attachments` rule).
  - `developers/interactions/receiving-and-responding.mdx`: Edit Original Interaction Response, Create Followup Message.
  - `developers/resources/channel.mdx`: Start Thread from Message.
  - `developers/resources/message.mdx`: Create Message.
  - `developers/interactions/application-commands.mdx`: Bulk Overwrite Guild Application Commands.
- `pnpm typecheck`: clean.
- `pnpm vitest related --run <changed files>`: 4 failed and 1736 passed in 212 files. The 4 failures are the known real-clock tests in `lib/late-run-limit.test.ts`, which fail on dev too.
- Deliberate breaks. Each was restored with `git checkout`, and `git hash-object` matched before and after:
  - no User-Agent: 9 tests fail;
  - `v9` instead of `v10`: 10 fail;
  - a direct fetch to the base in `discord-setup.ts`: both scan tests fail;
  - a numeric guild `permissions` accepted: 1 fails;
  - a numeric role `permissions` accepted: 1 fails;
  - `discordapp.com` left out of the webhook rewrite: 1 fails.
- e2e, `phone` project, own Postgres with password auth: `invite.spec.ts`, `isolation.spec.ts`, `desk-notice.spec.ts`, `desk-callout.spec.ts` and `desk-posts.spec.ts`. 42 passed. Sign-in now reaches the stub only on `/discord/v10/…` with the User-Agent, and notices and callouts only on `/discord/v10/webhooks/`.
- `pnpm check`: see the report. It is run once on the final commit.

## Open issues

- Not checked against live Discord, as tests must never call it. The issue asks the owner for one manual check on a test server: sign-in, the invite's server list and roles, Check, a webhook save and test, `/join` with Approve giving the role, and Translate for everyone.
- e2e ran on the `phone` width only. The `wide` project was not run.

## Next

- Owner: the manual check above on a test server after deploy.
- Follow-up: `lib/private/invite-discord.ts` requires a role's `color`, which v10 marks deprecated in favour of `colors`. It is still returned today.
- Follow-up: the sign-in and install links use `{base}/oauth2/authorize` (`https://discord.com/api/oauth2/authorize`). Discord's docs now give `https://discord.com/oauth2/authorize`. The issue said to keep the current one.
- Follow-up: `package.json`'s `version` (`0.1.0`) is never raised. Drop it or keep it in step with the tags.

Docs corrected under "Docs stay true":
- D129, D73, D180 and D150: dated amendments.
- `docs/ARCHITECTURE.md`: the Discord row names `http-discord.ts`.
- `.env.example`: the `DISCORD_API_BASE_URL` comment.

What was missing from the task prompt? Which URL and version to put in the User-Agent: the code has no fixed site URL, and `package.json`'s version is never raised.

PR: (added by the orchestrator)
