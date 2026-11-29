# fix-976-member-role-reasons — Choose a role reads Discord's v10 and says the real reason

## Built
- `lib/private/discord-member-role.ts`:
  - The member role's three Discord calls (the server's roles, the bot's member, giving the role) always use `/v10`. It replaces a version at the end of `DISCORD_API_BASE_URL`, or is added when there is none.
  - Role permissions are accepted only as text. A role whose permissions are a number, or that can't be read for another reason, is never offered, saved or given. The other roles still are.
  - `cannotGive` works out whether the bot can give roles, from the same two answers: @everyone and the bot's roles, Administrator, and a timeout.
  - `refusalOf` separates the refusals: `bot_missing` (only Discord's codes 10004 and 50001), `token_refused` (401), `busy` (429, 5xx), `unreachable` (no answer) and `unexpected`.
  - The list's answer has `hidden`: whether roles are at or above the bot, whether some below it are leadership roles or managed, and the names of roles below it with a powerful permission. It has no permission values.
- `MemberRoleReasons.tsx`: the reasons, as an alert when there is no role to give, or in the existing `HowTo` section ("Is a role missing from the list?") under a list.
- `DiscordMemberRole.tsx`: after each answer the focus goes to the next control and the result is scrolled clear of the bottom tabs, unless the officer is using another control. A status line that is always on the page has the loading and saved text. A refused save closes the old list.
- The text is in EN, PT-BR and FR. `join.giveFailed` (a failed role on approval) no longer blames the role's position, and says to give the role by hand only if it is still right for members.
- Dated amendments: D129 (API v10, reasons, the bot's permissions) and D142 (the quoted approval line).

## Decisions
- **Likely cause, not confirmed.** The default base is `https://discord.com/api`, with no version. Discord's documentation marks v6 as the default, and says v6 sends role permissions as a number (text from v8). The old code accepted only text, so it answered a valid v6 list with `unreachable`: "Discord did not answer. Try again in a minute." The owner's message and production's base URL are not known. It is confirmed only if the owner saw that message, or if the button works after the release.
- **v10 with text only**, instead of accepting numbers. v6's number has at most 31 bits, and newer permissions are only in `permissions_new`. It has every bit in `POWERFUL` today, but a bit added later could be missed. JSON also rounds numbers above 2^53. No environment change is needed, unless the base uses `discordapp.com`: Discord does not support v10 there.
- **No extra Discord call.** Get Guild Member Permissions (documented since 2026-10-30) would add a call for what the two answers already show. Apps can't own servers any more, so the owner case can't apply. Not known: in a server that requires 2FA, whether the account that owns the app has it.
- **Names.** Only roles below the bot with a powerful permission are named, because officers can change those. Officers don't need the other names, so only yes or no is sent.
- The bot's user ID is still `DISCORD_CLIENT_ID`. The documentation read doesn't say the two IDs are always the same. If they differ, Discord's refusal for the member becomes `unexpected` (or `bot_missing` if it is 10004 or 50001).
- Discord documentation read on 2026-11-29: docs.discord.com/developers/reference (versions), /topics/permissions (number and text, hierarchy, base permissions, timeouts, 2FA), /resources/guild (roles, members, giving a role), /topics/opcodes-and-status-codes, and /change-log (v8, v9, v10, 2020-07-28 `permissions_new`, apps can't create servers).

## Deviations
- A test of the list compared the whole answer, which now also has `hidden`. It still compares `roles` exactly.

## Verified
- Before the change, 15 of the first 18 new route tests failed. A v6-shaped answer gave 503 `unreachable`; a bot without Manage Roles, or timed out, still got a list; any 403 or 404 was `bot_missing`; 401, 429, 5xx and unreadable answers were `unreachable`; and one odd role failed the whole list. Read in the old page code, not run on the page: an empty list always said "No role is below the bot's role", even when the roles were left out for another reason.
- Approvals with the old role code and v6-shaped answers: the approval went through, but the result was `role: "failed"` and no role was sent. With the new code, the role is given. When the last check refuses a role, nothing is sent, the request is closed and the player stays linked.
- Tests: the base with no version, `/v10`, `/v6` and `/v9`, some with a trailing slash; numbers, including one above 2^53 that loses Kick Members when rounded; and each safety rule and each of the 8 `POWERFUL` bits in the list, on save and before giving. No test covered refusing a role before giving before this change. `vitest related` on the main change: 794 passed.
- 39 deliberate breaks on `e0583028`, all caught, every file restored with its hash checked. The three page-text breaks were run again on `3439bd30`, with the same result.
- Page check on a production build (local database, invented Discord, 4 changed files with the same hashes as `3439bd30`): 2 of 2 tests passed, 86 results. All 16 cases at 360 px light EN; four of them (a list, a list with roles left out, no role to give, no Manage Roles) at 360, 640 and 1280 px, light and dark, EN, PT-BR and FR; and two at 200% text size. 85 results met every check: focus on the list or on Choose a role, the result above the bottom tabs, controls at least 44 px tall, and no sideways scroll. Saving, no answer, a refused save, cancel, remove, and an answer while another control is in use: the focus is where it should be.
- Earlier page checks that failed or were not results: the first server didn't start (an invented token was too short). The next check passed 1 of 2 tests, because the test looked for a button name that four buttons share. The old code's first check timed out while building under high load. Its rerun, the full `pnpm check` and the full e2e suite are reported with the PR, for its final commit.
- Not done: a real screen reader, Safari or a phone; a fluent check of the new PT-BR and FR text, including Discord's own menu and permission names; any real Discord call.

## Open issues
- At 360 px and 200% text size, the longest French message is taller than the screen. It starts at the top of the screen, but Choose a role is just above it.
- The client and the server still share one limit of 10 tries per 15 minutes, so a retry counts as a try.

## Next
- After the release, ask the owner to tap Choose a role again, and confirm the cause.
- Move Discord's other calls to a fixed API version in their own change: sign-in (`discord.ts`), the invite (`invite-discord.ts`), the bot check (`discord-setup.ts`), commands (`app-commands.ts`, also used by `workspace-commands.ts` and the register script), the webhook check (`discord-webhooks.ts`), and the interaction replies (`discord-api.ts`, `discord-translate-run.ts`, `import-discord.ts`). With the default base they all use v6. Saved webhook URLs, which notices and the test message post to, don't use this setting.
- Check the invite first. `manageable()` accepts only text permissions from `/users/@me/guilds`, so a number would fail the whole list. This was not tested, and the documentation's v6 note names only roles and overwrites.
- Consider logging a code for each refusal. These answers leave nothing in the error log today.
- The guide kept outside the repo may need a new screenshot of Alliance settings → Discord.
- Analytics: no change. The same actions are counted, and refusals are not counted.

What was missing from the task prompt? The message the owner saw, and whether production's `DISCORD_API_BASE_URL` has a version.

PR: (added by the orchestrator)
