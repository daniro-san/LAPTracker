# fix/invite-discord-step (2026-11-30, issue 1063 follow-up)

A new alliance's R4 signed in through the invite on Android Chrome. The callback logged only `{"code":"w.invite.discord","invite":3}` and sent her to `/w/invite?e=discord`. That line said nothing about which Discord step failed or why.

## Built
- `lib/private/invite-discord.ts` `manageable`: each server in `/users/@me/guilds` is parsed on its own. A bad entry is skipped and counted in `w.invite.guilds_skipped`; it no longer fails the list. The list is null only when the answer is not an array.
- `lib/private/discord.ts` `readJson`: a failure now returns a `DiscordFailure` (step `token`, `user`, `guilds` or `member`, plus the HTTP status, 0 when nothing answered). It logs one `w.discord.failed` line with the step, status, content type and, from a JSON error, Discord's `error` (OAuth) or `code` (API) only. A 2xx answer with the wrong shape logs status 200 with error `shape` (`misshapen`). The reads made with the account's token are retried once after a 429 (`retry-after` honoured up to 2 s) or a 5xx (0.5 s wait). The code exchange is never retried.
- `exchangeCode` returns the `DiscordFailure` instead of null. Its three callers (invite, chooser, workspace sign-in through `readMember`) were updated; the chooser and workspace sign-in behave as before and get the same log line and retry.
- `lib/private/invite-sign-in.ts`: a failed step logs `w.invite.discord` with `invite`, `step`, `status` and `region` (`VERCEL_REGION`, new optional env field), then sends `ws_invite_failed`. Other reasons: `bad_state` (state used, late or forged) and `expired` (the link ran out before Discord answered).
- `lib/private/log.ts`: `privateLog` also takes short codes through `logCode`. It keeps `[a-z0-9_./+-]{1,40}` and turns anything else into `other`; numbers stay as before.
- Copy `invite.e.discord` (en, pt-BR, fr, ru): "Discord did not finish the sign-in. Tap “Sign in with Discord” below to start again." That button is on the same screen and starts a new state and code. Stamps refreshed.
- `ws_invite_failed` (`reason`, `status`) in `lib/analytics/server.ts`, its event-list test, the tracking plan's "A new alliance's way in" table, the "Way in" insight (its failure step) and the change log.

## Decisions
- No new button: the page already shows "Sign in with Discord" under the error when the invite is open and nobody is signed in. The copy points to it. A second button there would do the same thing.
- One `e=discord` for all three steps: after the code exchange, the code is spent, so every step's fix for the user is the same (a new sign-in).
- No per-route region pinning (see Verified).

## Deviations
- The coordinator asked to pin the auth routes to `iad1` with `preferredRegion`. The installed Next marks `preferredRegion` deprecated (node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/preferredRegion.md). On Vercel it accepts only `auto`, `global` and `home`, and throws on other values. The functions already run only in `iad1`, so nothing was pinned.

## Verified
- Regions (read-only through the Vercel MCP): the production deployment `dpl_5CH6PuaUfvPJE5bWqDwEWWpL59Vg` (v5.78.0) has `"regions": ["iad1"]`, and `vercel.json` says `iad1`. Vercel's log `region` column (sin1, arn1, fra1) is the edge network region that received the request, near the user, not the function's region. The new `region` field in `w.invite.discord` logs `VERCEL_REGION` from inside the function, which settles this on the next failure.
- `pnpm vitest related --run` on the changed files: 281 files, 2081 tests passed.
- Four new tests: a malformed guild among good ones; one retry after a 429 or a 5xx, then the status; no retry of the exchange, plus the exact log lines (no body text); and the invite callback's redirect, log line and `ws_invite_failed` batch (no code, name or id).
- Five deliberate breaks, each restored with a matching hash. Each made exactly one test fail: a whole-list parse, no retry on reads, a retried exchange, no `ws_invite_failed`, and the body in the log.
- `pnpm check` (through heavy.sh): exit 0; 529 test files passed, 5 skipped; 3616 tests passed, 27 skipped; i18n up to date.
- `e2e/invite.spec.ts` (through heavy.sh, own local Postgres 18 with `password` auth): exit 0, 4 passed (phone and wide).

## Open issues
- The cause is not proven. Production logged no step or status before this change. Read the next `w.discord.failed` and `w.invite.discord` lines.
- The chooser's own `guildsSchema` (`lib/private/chooser.ts`) still parses the list as a whole. Its schema checks only `id` (`^\d{1,20}$`, passthrough), so one odd entry is very unlikely to fail it. Not changed.

## Next
- After the release, ask the R4 to tap "Sign in with Discord" once more. If it fails again, read the `w.discord.failed` line: `step`, `status`, `type`, `error`.
- If `step=token` with `error=invalid_grant`, compare the `redirect_uri` the login built with the one the callback built (both use the request's origin).

What was missing from the task prompt? The Vercel log's `region` field is the edge region, not the function's; the deployment's own `regions` setting answers the sin1 question.

PR: (added by the orchestrator)
