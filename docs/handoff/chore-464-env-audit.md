# chore/464-env-audit — environment variable audit (issue 464)

## Built

- Audit of every variable in `lib/env.ts` and `.env.example` (table below), checked against the names set in Vercel. Names were listed with `vercel env ls`. No values were read or decrypted.
- Removed `PROBE_PLAYER_UID`. Its only reader was the issue 857 language probe, whose window ended on 2026-11-29 16:45 UTC. The probe's own handoff (`feat-857-language-probe.md`, "Removal follow-up") listed these steps:
  - deleted `lib/language-probe.ts` and `lib/language-probe.test.ts`;
  - removed the probe's call in `lib/squads-tick.ts` and its gate line in `lib/tick-gate.ts`;
  - removed the variable from `lib/env.ts` and `.env.example`.
- New test in `lib/env.test.ts`: `.env.example` assigns exactly the variables `lib/env.ts` reads. The only exceptions are two named lists: variables read outside `lib/env.ts`, and variables Vercel sets or a test opts into. A variable that stays in the template after its reader is gone now fails the test, and so does a new schema key with no template line.

## Audit

Readers are non-test code. "Owned by a setting" means a workspace setting or an /admin setting now controls the behaviour.

| Variable | Read in | Owned by a setting? | In Vercel | Verdict |
|---|---|---|---|---|
| LAP_API_KEY | lib/sources/v1.ts, lib/workspace-keys.ts, lib/squads-read.ts, raid/daily reads | No. A workspace's own key (D124) adds to it, it doesn't replace it | yes | keep (secret) |
| LAP_API_BASE_URL | lib/sources/v1.ts, lib/api-probe.ts, settings page | No | no | keep (default; test hook) |
| LAP_SITE_BASE_URL | lib/sources/internal.ts, lib/images.ts, lib/heroes.ts, app/img/* | No | no | keep (default; test hook) |
| DATABASE_URL | lib/db.ts, scripts/migrate.ts | No | yes | keep (secret) |
| CRON_SECRET | lib/auth.ts, app/api/snapshot, tick/uptime workflows | No | yes | keep (secret) |
| EDIT_PIN | lib/auth.ts, lib/admin-session.ts | No | yes | keep (secret) |
| SERVER_TZ | lib/schedule.ts and about 80 time readers | No | yes | keep (a fixed game fact; changing it shifts every stored day) |
| EVENT_WEEKDAY, EVENT_TIME | lib/schedule.ts, lib/rehearsal.ts, lib/post-catalog.ts, insights zones | No | yes | move to /admin (follow-up A) |
| SNAPSHOT_BEFORE, SNAPSHOT_AFTER | lib/schedule.ts, lib/post-catalog.ts, lib/private/post-settings.ts, calendar/board | No. Per-workspace posts read them, they don't own them | yes | move to /admin (A) |
| SNAPSHOT_WINDOW_MIN | lib/schedule.ts, lib/tick.ts, lib/collector.ts, public pages | No | yes | move to /admin (A) |
| SAMPLE_EVERY_MIN | lib/tick.ts, lib/squads.ts, lib/live.ts, event page | No | no (default 15) | move to /admin (A) |
| QUOTA_CHECK_AT | lib/schedule.ts, /admin page | No | yes | move to /admin (A) |
| REHEARSAL_AT, REHEARSAL_KEEP | lib/schedule.ts, lib/tick-gate.ts, lib/rehearsal.ts, /admin page | No | yes | move to /admin (A) |
| DAILY_ROSTER_AT | lib/schedule.ts, lib/tick-gate.ts, lib/shield-check.ts, members/insights | No | no (default 23:30) | move to /admin (A) |
| NOTIFY_WEBHOOK_PUBLIC, NOTIFY_WEBHOOK_ADMIN | lib/notify.ts | No. They are site channels; workspace channels (D129) are separate | yes | move to /admin, sealed like D124 (follow-up B) |
| NOTIFY_ADMIN_MENTION | lib/notify.ts | No | yes | move to /admin (B) |
| PROBE_PLAYER_UID | lib/language-probe.ts (expired one-off) | n/a | no | **removed here** |
| LAP_LIVE_TEST | lib/sources/v1.live.test.ts (test opt-in) | n/a | no | keep (test hook) |
| DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET | lib/private/discord.ts, invite, app commands | No | yes | keep (secret) |
| DISCORD_API_BASE_URL | lib/private/discord*.ts, invite, interactions | No | no | keep (default; test hook) |
| DISCORD_PUBLIC_KEY | app/(private)/api/discord/interactions | No | yes | keep |
| DISCORD_BOT_TOKEN | interactions, discord-translate, invite, branding | No | yes | keep (secret) |
| VERCEL_ENV, VERCEL_GIT_COMMIT_SHA, VERCEL_REGION | analytics, lib/report-error.ts, lib/kills-check.ts, invite sign-in | n/a (Vercel sets them) | system | keep |
| POSTHOG_KEY | lib/analytics/*, lib/flags.ts | No | yes | keep |
| LOCAL_FLAGS | lib/flags.ts (dev only) | No | no | keep (dev hook) |
| POSTHOG_QUERY_API_KEY | lib/analytics/endpoints.ts | No | yes | keep (secret) |
| POSTHOG_API_BASE_URL | lib/analytics/endpoints.ts | No | no | keep (default; test hook) |
| GROQ_API_KEY | lib/ai/groq.ts, thanks draft | No | yes | keep (secret) |
| WORKSPACE_DISCORD_WEBHOOKS | lib/private/discord-webhooks.ts (fallback), admin Workspaces line | **Yes**: each workspace's sealed channels in Alliance settings (D129, #451) | **no** | remove the fallback code (follow-up C) |
| WORKSPACE_KEYS_SECRET | lib/workspace-keys.ts, push, webhooks, shield | No | yes | keep (secret) |
| VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT | lib/push.ts, lib/shield-tick.ts | No | yes | keep |
| DATABASE_URL_UNPOOLED (.env.example only) | scripts/migrate.ts | No | yes | keep |
| DB_LOCAL_BRIDGE_PORT (.env.example only) | scripts/db-local*.mjs, e2e | No | no | keep (dev) |
| POSTHOG_PERSONAL_API_KEY (.env.example only) | next.config.ts, scripts/sourcemaps.ts | No | yes | keep (secret) |
| APP_URL (.env.example only) | tick, uptime and smoke workflows (GitHub secret) | No | GitHub | keep |
| ENABLE_EXPERIMENTAL_COREPACK (.env.example only) | the Vercel build | No | yes | keep |
| NEXT_PUBLIC_BLANK_COPY (.env.example only) | lib/copy.ts, app/_ui/locale.ts | No | no | keep (dev) |

In Vercel but in neither file: the 16 variables the Neon integration adds (`DATABASE_PG*`, `DATABASE_POSTGRES_*`, `DATABASE_NEON_*`, `DATABASE_VITE_NEON_AUTH_URL`). The repo reads none of them (searched lib, app, scripts, e2e, .github, next.config.ts, drizzle.config.ts).

## Decisions

- I counted `PROBE_PLAYER_UID` as a variable with no reader. Its reader can never run again: the date check in `languageProbeDue` returns false after 2026-11-29 16:45 UTC. I removed the probe with it, following the probe's own removal list.
- `WORKSPACE_DISCORD_WEBHOOKS` still has readers (the fallback in about 10 files), so the task's "only those with no reader" rule keeps it in this PR, even though it is no longer set in Vercel.
- The test keeps two explicit lists (variables read elsewhere, variables Vercel sets) rather than parsing the template's comments. That keeps it short.

## Deviations

- Docs stay true: added `VERCEL_REGION` to `.env.example`'s "Not set here" line. It was read by the app but not documented.
- Not removed: the issue 789 discovery probe (`lib/api-probe.ts`), which also expired on 2026-11-28. It has no environment variable of its own, so it is outside this issue (follow-up D).

## Verified

- `pnpm vitest related --run lib/env.ts lib/env.test.ts lib/squads-tick.ts lib/tick-gate.ts`: 280 files passed, 4 skipped; 2162 tests passed, 24 skipped.
- Deliberate break 1: appended `PROBE_PLAYER_UID=` to `.env.example`. The new test failed (exit 1, `+ "PROBE_PLAYER_UID"`).
- Deliberate break 2: added `DEAD_VAR` to the schema. The new test failed (exit 1, `- "DEAD_VAR"`).
- After both breaks, the files were restored and their shasums matched; `lib/env.test.ts` passed 8/8.
- `pnpm check`: see the final report (run through heavy.sh on the final commit).

## Open issues

- `run_logs` lines `language.probe` and `app_alerts` rows 7–10 stay in the database. I did not touch the database.

## Next

Owner, in Vercel (names only; I did not change any environment):
- `PROBE_PLAYER_UID` and `WORKSPACE_DISCORD_WEBHOOKS` are already absent. Nothing to delete for them.
- Optional: the 16 Neon-integration `DATABASE_*` variables listed above have no reader. They come from the Neon integration, which may add them again. Delete them only if the integration allows it; leaving them costs nothing.
- Delete no other variable until follow-ups A and B ship and a release shows the DB value in use (issue 464, step 5).

Follow-up drafts:

**A. feat(admin): event schedule and daily jobs as /admin settings (#464, #63).** A `site_settings` table holds `EVENT_WEEKDAY`, `EVENT_TIME`, `SNAPSHOT_BEFORE`, `SNAPSHOT_AFTER`, `SNAPSHOT_WINDOW_MIN`, `SAMPLE_EVERY_MIN`, `QUOTA_CHECK_AT`, `REHEARSAL_AT`, `REHEARSAL_KEEP` and `DAILY_ROSTER_AT`, validated with the same zod rules as `lib/env.ts`. An /admin form behind the PIN saves them, with an audit line for each change. One loader builds `ScheduleConfig` in this order: DB, then env, then the default. The tick and every reader of these keys (lib/schedule.ts and its callers) take it from that loader. Done when a change saved on /admin takes effect at the next tick without a deploy. Needs a decision (next free D-number) and a migration. After one release shows the DB values in use, the owner deletes the env values.

**B. feat(admin): site notification channels as /admin settings.** `NOTIFY_WEBHOOK_PUBLIC` and `NOTIFY_WEBHOOK_ADMIN` are stored sealed under `WORKSPACE_KEYS_SECRET`, like D124 and D129, and checked with one GET to the webhook the way `lib/private/discord-webhooks.ts` does. `NOTIFY_ADMIN_MENTION` is stored as plain text. `lib/notify.ts` reads DB, then env. No page, log or answer carries a URL.

**C. chore(workspace): remove the WORKSPACE_DISCORD_WEBHOOKS fallback (#527).** The variable is no longer set in Vercel. Remove it from `lib/env.ts` (the schema and `secretsOf`), `.env.example`, `lib/private/discord-webhooks.ts` (the `site` state), `lib/private/notice-publish.ts`, `lib/private/catalog-posts.ts`, `lib/private/join-requests.ts`, `lib/shield-tick.ts`, `app/_ui/admin/Workspaces.tsx`, the thanks route comment, e2e/env.ts and the tests that set it. Update the owner to-do in `lib/patch-notes.ts`.

**D. chore(probe): remove the issue 789 discovery probe.** Its window was 2026-11-28. Remove `lib/api-probe.ts`, its test, its call in `lib/squads-tick.ts`, its gate line in `lib/tick-gate.ts` and `probePath` in `lib/sources/v1.ts` if nothing else uses it, following `feat-789-api-probe.md`.

What was missing from the task prompt? That `WORKSPACE_DISCORD_WEBHOOKS` had already been deleted in Vercel, and whether "no reader" covers a reader that can never run again (the expired probe).

PR: (added by the orchestrator)
