# fix/invite-guild-permissions: read Discord's numeric `permissions` in the server list

## Built
- `lib/private/invite-discord.ts`: `guildSchema` accepts `permissions` as a decimal string or a number, plus the optional `permissions_new` string. The Manage Server check reads `permissions_new`, then `permissions`.
- `lib/private/discord.test.ts`: one test with the v6 shape, which has a numeric `permissions` and a string `permissions_new`.
- `lib/patch-notes.ts`: the v5.80.0 entry.

## Decisions
- `DISCORD_API_BASE_URL` defaults to `https://discord.com/api`, with no version. Discord then answers `/users/@me/guilds` in v6's shape, where `permissions` is a number. The old schema only allowed a string, so every server failed it.
- Production on 2026-12-01 00:44 UTC logged `w.invite.guilds_skipped` with `skipped: 6` and `w.invite.signed_in` with `servers: 0` for invite 3. The R4 has servers but saw "None of your servers can be picked".
- Before #1079, the same mismatch failed the whole list. That was the "Discord did not answer" failure from 2026-11-30.
- The base URL is left as it is, because moving it to `/api/v10` affects every Discord call. Moving to a versioned API is a follow-up.

## Deviations
- None.

## Verified
- `lib/private/discord.test.ts` passed (5 tests).
- A deliberate break, putting the string-only `permissions` back, fails the new test.
- `pnpm check`: see the PR.

## Open issues
- The API version is unpinned. Pin `/api/v10` and check every Discord read (the user, the guilds, a member, roles, channels).

## Next
- Ask the GRD R4 to open the same invite link again. Their servers should now be listed.

What was missing from the task prompt? Nothing; this was an orchestrator hotfix.

PR: (added by the orchestrator)
