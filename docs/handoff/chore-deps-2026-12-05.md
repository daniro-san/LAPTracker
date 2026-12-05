# chore/deps-2026-12-05: dependency updates past the D151 cooldown, PostHog SDKs, Discord API review

## Built

- Bumped every outdated minor or patch version that was at least 7 days old on 2026-12-05 03:03 UTC (D151). The lockfile was resolved with `pnpm install --config.minimum-release-age=10080`. All 48 package versions it added were published on or before 2026-11-27 18:19 UTC.

| Package | From | To | Released (UTC) |
| --- | --- | --- | --- |
| posthog-js | 1.454.5 | 1.455.4 | 2026-11-26 |
| typescript-eslint (folds in PR 1158) | 8.73.0 | 8.74.0 | 2026-11-23 |
| eslint | 10.15.0 | 10.16.0 | 2026-11-27 |
| vitest | 5.1.1 | 5.1.2 | 2026-11-25 |
| @neondatabase/serverless | 1.2.1 | 1.2.2 | 2026-11-27 |
| @vercel/speed-insights | 2.1.0 | 2.1.1 | 2026-11-26 |
| @electric-sql/pglite | 0.6.0 | 0.6.1 | 2026-11-27 |
| lefthook | 2.2.2 | 2.2.4 | 2026-11-26 |
| postcss | 8.5.33 | 8.5.34 | 2026-11-27 |
| ws | 8.23.0 | 8.23.1 | 2026-11-27 |
| @types/node | 26.6.7 | 26.6.11 | 2026-11-26 |
| @types/react | 19.3.1 | 19.3.3 | 2026-11-25 |

posthog-js also brings `@posthog/browser-common` 0.14.2 and `@posthog/types` 1.427.2. `dompurify` stays at 3.4.18.

- (Reached dev first with PR 1249, so this PR no longer changes `pnpm-workspace.yaml`.) A dated audit exception for GHSA-w3gc-668g-rf8f. It is a third high cross-spawn advisory, published 2026-12-04 19:52 UTC. It is Windows-only and reached only through eslint, with the same fix (7.1.1+) as the two entries before it. Remove it with the bump in issue 1103, on or after 2026-12-12. Without it, `pnpm audit --audit-level high` fails on dev and on every PR.

## Decisions

- **Not bumped, too young for D151:** `@posthog/cli` 0.20.2 (2026-11-30), `@playwright/test` 1.65.2 (2026-12-01), `next` 16.5.0 (2026-12-02), `prettier` 3.10.2 (2026-12-03), `lefthook` 2.3.1 (2026-12-04). posthog-js 1.456.0 and later (from 2026-11-30) are also too young. Dependabot proposes each one when its cooldown ends.
- **Major not bumped:** `typescript` 6.0.3 → 7.0.2 (released 2026-07-08, past the 14-day cooldown). TypeScript 7 is the native (Go) compiler. Its fit with typescript-eslint, `tsc --noEmit` in `pnpm check` and Next's type check needs its own migration, so it is out of scope for a cooldown bump. No other major is outstanding.
- **`@posthog/cli` stays at 0.20.1.** The 0.20.2 change only touches AI-consent messages in its API discovery command, which we don't use. We use the CLI only for `sourcemap process` in `scripts/sourcemaps.ts`.
- **posthog-js changelog, 1.454.6 → 1.455.4 (what matters to us):**
  - 1.455.4: session replay no longer records when `blockSelector` or `maskTextSelector` is not a valid selector, and it stops recording an iframe once that iframe is blocked. Before, an invalid selector recorded content unmasked. Ours (`.ph-mask`, `.ph-mask img, .ph-mask input, …`) are valid, so this is a safety net, not a behaviour change.
  - 1.455.1: stopping exception autocapture no longer removes handlers that other code put on top of PostHog's.
  - 1.455.0: feature flags request `/flags/?v=4`. We set `advanced_disable_feature_flags: true`, and the `/ingest` proxy does not forward `/flags`, so nothing changes for us.
  - 1.454.8: the replay recorder restarts when it stops taking full snapshots. XHR tracing no longer crashes on a faulty `send`.
  - 1.454.7: adds a private `__preview_replay_early_fetch_response` option. It only matters with network body capture, which we keep off.
  - 1.454.6: request URLs keep query values that contain `=`. `/ingest` forwards PostHog's query string as it is, so this passes through.
  - No default changed in this range for replay network capture, `person_profiles`, autocapture or exception capture. `lib/analytics/posthog.ts` sets each one explicitly anyway: `recordHeaders: false`, `recordBody: false`, `person_profiles: "identified_only"`, autocapture off on `/w` and `/admin`, `capture_console_errors: false`. D77 and D115 still hold, and no code change was needed.
  - The not-yet-eligible 1.456.0 to 1.457.11 entries were read too. None changes a default we rely on. 1.456.5 buffers startup errors until remote exception capture is on, and 1.457.6 masks percent-encoded personal query keys, which helps our `PERSONAL_QUERY_KEYS`.
- **dompurify (issue 1199):** the browser runs a copy of DOMPurify **3.4.18 bundled inside** `posthog-js/dist/module.no-external.js` (`version="3.4.18"`), not the npm `dompurify` package. That holds for 1.454.5, 1.455.4 and the newest 1.457.11. Every posthog-js release still declares `dompurify: ^3.4.18`. So no posthog-js release fixes the advisory. An override to 3.5.x would clear `pnpm audit`, but would not change the code the browser runs. The bundled copy reads `SAFE_FOR_TEMPLATES` from its config, defaulting to off, and posthog-js never turns it on. The exception stays until 2026-12-06, as issue 1199 says.
- **Other changelogs checked:**
  - `@neondatabase/serverless` 1.2.2 changes only `Pool.query()` over HTTP (`poolQueryViaFetch`, startup keys such as `statement_timeout`). `lib/db.ts` uses neither: it sets `statement_timeout` with `set local` inside transactions.
  - `vitest` 5.1.2 refuses `--changed` with `vitest related`. We never pass it.
  - `lefthook` 2.2.3 and 2.2.4 are published with SLSA provenance again, which D151 said `trustPolicy: no-downgrade` was waiting for (see Next).
  - `eslint` 10.16.0 and typescript-eslint 8.74.0 flag nothing new in the repo: `eslint .` passed in `pnpm check`.

## Discord API

- **No SDK or types package.** `package.json` and the lockfile have no `discord.js`, `discord-api-types` or similar. Every call is `fetch`, and zod parses the answers.
- **Version.** `DISCORD_API_BASE_URL` defaults to `https://discord.com/api`, with no version. Only the member role's three calls force `/v10` (issue 976, D129). Every other call uses the address without a version, which Discord answers as its deprecated default, v6. Discord's API Versioning table (read 2026-12-05) lists v10 and v9 as available and v6 to v8 as deprecated, with no date for turning them off. The v3 to v5 versions now answer `400 Bad Request`.
- **Change log** (2025-08 to 2026-12): no entry deprecates or changes the endpoints we call. Related entries:
  - `/users/@me/guilds` needs a `shard` parameter only for large-bot sharding. We don't use that.
  - OAuth2 redirects now carry an `iss` parameter. The sign-in steps read only `code` and `state` from the callback's query (`lib/private/sign-in.ts`, `invite-sign-in.ts`, `chooser.ts`), so the extra key is ignored.
  - Uploads are limited to 20 MiB.
- **User-Agent.** Discord's docs ask every HTTP client to send `User-Agent: DiscordBot ($url, $version)`, and a request without a valid one may be blocked. None of our calls set it.
- **Signature verification** (`lib/private/discord-interaction.ts`) matches the current Interactions docs:
  - Ed25519 over `timestamp + body`, from `X-Signature-Ed25519` and `X-Signature-Timestamp`;
  - 401 on failure;
  - a timestamp more than 5 minutes from now is refused.
- **Not changed here.** Moving about 15 call sites in 7 modules to v10 changes response shapes in sign-in, invites, the bot's checks, interaction answers, Translate's threads and command registration. That is a migration with e2e and a manual test on a real server, so it is written up as issue 1248.

## Deviations

- PR 1158 is not closed: closing it needs this branch's PR link, and the branch is not pushed (see Next for the comment).

## Verified

- `pnpm install --config.minimum-release-age=10080`: resolved, lockfile updated. All 48 added versions are dated 2026-11-23 to 2026-11-27 18:19 UTC. `pnpm ignored-builds`: only the five packages `allowBuilds` already denies. No new install script.
- `pnpm audit --audit-level high`: exit 1 before the new exception (GHSA-w3gc-668g-rf8f; cross-spawn is unchanged in this lockfile, so dev fails the same way), then exit 0 (1 low, 1 moderate; 4 ignored).
- PR 1158 on GitHub: `check`, `e2e` and `automerge` passed. typescript-eslint 8.74.0's own changelog says "a version bump only … no code changes". The plugin and parser changes are fixes and new options.
- `heavy.sh pnpm vitest related --run lib/analytics/posthog.ts lib/analytics/ingest.ts lib/db.ts lib/private/discord-interaction.ts`: exit 1. 227 files passed, 1 failed (`lib/late-run-limit.test.ts`, 3 tests; see Open issues).
- `heavy.sh pnpm check`: exit 1, only on the same 3 tests. Before them, `prettier --check`, `eslint .` (10.16.0 with typescript-eslint 8.74.0) and `tsc --noEmit` passed: 593 test files passed, 4073 tests passed. The two steps after vitest were run by hand: `check-drift` exit 0 and `i18n-check` exit 0.
- The 3 failures were reproduced with origin/dev's `package.json` and lockfile restored (3 failed, 54 passed), then the bump was put back.
- `heavy.sh pnpm exec playwright test e2e/public.spec.ts`: production build (`next build` + `next start`), local Postgres 18.7 with `--auth=password`, ports 3805/3806/54805/54806. **56 passed**, phone and wide, exit 0.
- posthog-js loading: the e2e server sets `POSTHOG_KEY` and `VERCEL_ENV` empty, so the suite never loads the SDK. A separate Playwright check, outside the repo, used the same build with `VERCEL_ENV=production`, an invented key and the e2e no-network preload, and opened `/` at 360 px. The SDK chunk loaded after `load` and started cookieless (`GET /ingest/c/array/<key>/config` on our own origin). The proxy tried `us-assets.i.posthog.com` and `us.i.posthog.com`, and the preload refused both, so nothing left the machine. The browser made 0 off-site requests, had 0 CSP violations and 0 page errors, and set no cookie and no local or session storage. Exit 0.
- Not checked: a session replay recording, or events reaching PostHog. Both need the real project.

## Open issues

- `lib/late-run-limit.test.ts`: 3 tests fail in the "a retry or a forced run in an event with several windows" block (409 where `ok: true` is expected). They fail the same way with origin/dev's own dependencies (checked by restoring the old `package.json` and lockfile), so it is not caused by this change. `pnpm check` exits 1 on them. The test file was last changed in #970.

## Next

- Close PR 1158 with: "Folded into <this PR>: typescript-eslint 8.74.0 (released 2026-11-23), CI green there and here."
- Issue 1199: the bundled-DOMPurify finding is posted there. On or after 2026-12-06 the override clears the audit, but the browser keeps posthog-js's bundled 3.4.18 until PostHog rebuilds with 3.5.x.
- Discord v10 migration and User-Agent: issue 1248.
- `lib/late-run-limit.test.ts` failures: a separate fix issue.
- `trustPolicy: no-downgrade` (D151) can be retried now that lefthook 2.2.4 has provenance again. Run `pnpm install --frozen-lockfile` with it set and see what else it rejects.
- TypeScript 7: a spike when typescript-eslint and Next declare support.

What was missing from the task prompt? That the e2e suite runs with `POSTHOG_KEY` and `VERCEL_ENV` empty, so it builds posthog-js but never loads it in the browser. A separate check was needed for that.

PR: (added by the orchestrator)
