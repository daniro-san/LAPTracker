# chore/remove-webhook-fallback — remove the WORKSPACE_DISCORD_WEBHOOKS fallback and the expired API probe (issue 1224)

Follow-ups C and D of the #464 audit (`docs/handoff/chore-464-env-audit.md`).

## Built

- **`WORKSPACE_DISCORD_WEBHOOKS` removed.** Each workspace's saved channels (D129) are the only source.
  - `lib/env.ts`: the variable, its zod schema (`workspaceWebhooks`, `noticeChannel`) and its URLs in `secretsOf` are removed. `.env.example`: its line is removed.
  - `lib/private/discord-webhooks.ts`: the `site` webhook state and `siteHook` are removed. A channel with no saved webhook is `none`, and nothing is posted to it.
  - The `site` state is also removed from its readers: `lib/private/post-settings.ts`, `app/(private)/_ui/settings-index.ts` and `app/(private)/_ui/DiscordChannels.tsx`. The copy that only that state used is removed too: `discord.row.site`, `discord.hook.site` and `discord.hook.add`, in the EN/PT-BR, FR and RU dictionaries and their stamps.
  - /admin Workspaces: the `env` value of the Discord line is removed (`app/_ui/admin/Workspaces.tsx`, `lib/copy-admin-workspaces.ts`).
  - Env types: the variable is removed from `lib/private/catalog-posts.ts`, `lib/private/join-requests.ts` and `lib/shield-tick.ts`. Comments are updated in `lib/private/notice-publish.ts` and the thanks route.
  - Tests that relied on the variable now save a sealed webhook with the existing `saveHook` (`lib/shield-post.test-helpers.ts`). It now takes any channel and an optional name.
  - e2e: `e2e/env.ts` no longer sets the variable. `e2e/fixtures/seed.ts` saves each filler workspace's leaders' webhook, sealed with `sealKey` under the suite's `WORKSPACE_KEYS_SECRET`, in the same way Alliance settings saves it.
- **Issue 789 probe removed**, following `feat-789-api-probe.md` "Removal follow-up":
  - deleted `lib/api-probe.ts` and `lib/api-probe.test.ts`;
  - removed its call in `lib/squads-tick.ts` and its gate line in `lib/tick-gate.ts`;
  - removed `probePath` (and `asJson`) from `lib/sources/v1.ts`, `probePath` and `ProbeAnswer` from `lib/sources/types.ts`, the `probePath` stub from `lib/collector.test-helpers.ts`, and the `probePath` tests from `lib/sources/v1.test.ts`.
- **New test** in `app/(private)/api/w/[slug]/discord/route.test.ts`: "posts only to a saved webhook, never to an environment value, before a save or after Remove". The old variable is still set in `process.env` and in the env object passed in. Before a save and after Remove, `noticeChannels` returns no channel, every channel's view is `none`, "Send a test message" answers 409, and no webhook is called. It replaces the test that checked the fallback.

## Decisions

- I removed the `site` state completely, not only its env read. Without the variable that state can never occur, so its UI branch and copy were dead code.
- In the cross-workspace helper, the saved hooks are written after `seedEverything`, which already inserts a sealed marker row for `members` that can't be opened. `storeWebhook` upserts over it.
- The notices route test's "not set up" case now deletes the saved webhooks. Before, it removed the variable from the env.

## Deviations

- Docs stay true: I added dated amendments to D129 (the main one), D102, D105, D114, D137, D145, D147, D150 and D159 for the variable, and to D05 for the probe. I did not touch handoff files. They are dated records.
- `.env.example`: the "Notices" header now says "a secret", because only `GROQ_API_KEY` is left under it.

## Verified

- `pnpm typecheck`: exit 0.
- `pnpm vitest related --run <34 changed files>` (heavy.sh, before rebase): exit 0. 414 files passed and 4 skipped; 3015 tests passed and 24 skipped.
- Deliberate break: I put a fallback back in `opened()` (`lib/private/discord-webhooks.ts`) that reads `process.env.WORKSPACE_DISCORD_WEBHOOKS`. The new test failed (exit 1, 1 failed). I restored the file and its shasum matched (`96ab64be…`). The route test then passed 14/14.
- e2e seed: `seedSql()` loads under tsx and writes three `workspace_webhooks` rows. The e2e specs were not run.
- After the rebase onto origin/dev (3116d478, #1227), `pnpm vitest related --run <32 changed files>`: exit 1. 412 files passed; 3 tests timed out at 10 s, in `lib/kills-check-proves.test.ts`, `lib/kills-check.test.ts` and `lib/kills-proof.test.ts`. This PR does not touch those files, and the machine was loaded (457 s against 198 s before). Run alone, the three files passed 56/56.
- `pnpm check` (heavy.sh, after the rebase): exit 0. 589 test files passed and 5 skipped; 4048 tests passed and 27 skipped.

## Open issues

- The production database may still hold `run_logs` and `app_alerts` row 5 from the 789 probe. I did not touch the database.
- e2e `desk-notice.spec.ts` and `desk-callout.spec.ts` now depend on the seeded sealed webhook. Their CI run is their first real check.

## Next

- Owner: nothing to do in Vercel. The variable is already absent.
- Optional: `delete from app_alerts where id = 5` (the 789 probe's claim).

What was missing from the task prompt? Whether the `site` state's UI and copy should go too, since only the env read was named. I removed them because they could never show.

PR: (added by the orchestrator)
