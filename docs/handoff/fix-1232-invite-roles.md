# fix/1232-invite-roles — invite step 4: the roles line and the finish gate agree (issue 1232)

## Built
- "Reload the roles" in step 4 now shows its own refusal under the button (`reloadNote`), and the button reads "Checking with Discord…" while it waits (`reloading`). Before, `load` in `app/(private)/_ui/InviteSteps.tsx` wrote the refusal into step 3's note, which is rendered only while `roles === null`. Once step 4 was open, a refused reload (rate limit, Discord unreachable or 429, bot removed) changed nothing on screen, so "Your server has no roles yet" stayed with no word.
- `invite.roles.none` says what the list leaves out: @everyone and roles a bot manages, such as LAPTracker's own role. It ends with "If you made roles in Discord, tap Reload the roles."
- `invite.finish.note` now says "even before you hold the leadership role in Discord", not "even without the role". `invite.finish.pick` says why a role is needed (it decides who else opens the Desk) and points to Create them above.
- pt-BR, fr and ru were translated with the translate-copy flow and stamped.
- Test: `app/(private)/_ui/InviteRoles.test.ts`, "a refused Reload the roles says why in step 4".

## Decisions
- The role filter (`lib/private/invite-discord.ts` `guildRoles`: not @everyone, not `managed`) is unchanged. Per D130, nobody can be given a managed role by hand, so listing it would only let someone pick a role nobody can hold.
- The finish gate is unchanged: at least one leadership role (client check, and `leader_role_ids` `.min(1)` on the server). D130 says the leadership role decides who opens the Desk, and the founder gets in through the allowlist "even before she holds the leadership role". The copy was the part that was wrong.
- D130 got a dated amendment (2026-12-04, issue 1232).

## Deviations
- None from the task. No e2e was run: `e2e/invite.spec.ts` stops at the server pick and never reaches step 4.

## Verified
- `pnpm vitest related --run` on the changed files: exit 0, 168 files, 1231 tests.
- Deliberate break: with the reload `NoteLine` removed from `InviteRoles.tsx`, the new test fails (1 failed, 2 passed). The file was restored and its sha1 matched.
- `pnpm i18n:todo` is `{}` after stamping. `pnpm check` on c6d7cd1a: exit 0 (types, lint, tests, schema, i18n: 17 public and 3 desk languages up to date).
- Production, SELECT only: the only invite claimed around 2026-12-01 was used at 2026-12-01 08:11 UTC. Its Desk was made with 1 leadership role and 0 member roles, 1 officer and 1 session. No `app_errors` row for the invite route between 2026-11-30 12:00 and 2026-12-01 12:00. The `auth_attempts` rows for invites are already purged, so how many steps were counted is unknown.

## Open issues
- The data can't show why the first read was empty. The likely order: the bot was added, step 3 read the roles before the R4's own roles existed, the R4 made roles in Discord, and the reload was then refused without a word. `guildRoles` has not changed since 2026-11-20, and no server-side cache sits in front of it (POST route, plain `fetch`).
- Follow-up: the step counter (30 per 15 minutes per invite) counts every tap of Reload. A phone user who retries can reach it. With this change the page says so, but the limit itself is unchanged.

## Next
- Follow-ups: the step-counter note above. Nothing else.

What was missing from the task prompt? Whether production logs (Vercel) could be read to see the R4's actual step answers; only Neon was allowed, and its rate-limit rows were already purged.

PR: (added by the orchestrator)
