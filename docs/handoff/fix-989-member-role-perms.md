# fix/989-member-role-perms — the member role may carry only an ordinary member's permissions

Issue #989. Decision D180 (amends D129).

## Built

- `lib/private/discord-member-role.ts`: the blocked list `POWERFUL` (8 bits) is replaced by an allow-list `MEMBER_PERMISSIONS` (29 bits). A role carrying any other bit is not offered, not saved and not given. This covers known moderation and management bits and bits Discord has not defined yet. The check runs at the same three steps as before: list, save, and the give on Approve.
- The role schema reads `permissions_new` when Discord sends it (API v6 and v7 shape). Otherwise it reads `permissions` as text. A number alone is still refused (issue 976).
- `join.role.powerful` copy in EN, PT-BR, FR and RU names what to turn off on the role in Discord. Stamps updated.
- Tests:
  - `lib/private/discord-permissions.test-helpers.ts` holds the bit lists, copied from Discord's table rather than from the code under test. It is shared by the two route tests.
  - `member-role-reasons.test.ts` covers each refused bit (23 defined bits plus 47, 53 and 63) at list and save, a role with every ordinary bit offered and saved, and the `permissions_new` shape.
  - `join-requests/route.test.ts` covers each refused bit at the give, and an ordinary role given.

## Decisions

- Allow-list over blocked list (D180). A blocked list fails open: Pin Messages and Bypass Slowmode were already passing the old one. An allow-list fails closed, and the page names the refused role and what to turn off.
- Bit values come only from discord/discord-api-docs `developers/topics/permissions.mdx` at commit `639452bd569e344d0b3b770a0fd46e12f0ccedd5` (2026-11-30). The allowed and refused lists together cover every bit that table defines (52 bits), with no overlap. A script checked this.
- Refused on purpose, although some servers put them on member roles: Mention Everyone, Pin Messages, Bypass Slowmode, Priority Speaker and View Server Insights.
- Allowed, although the security review noted small abuse risks: Create Instant Invite (Discord gives it to @everyone by default) and Create Expressions (uses up the server's emoji slots).

## Deviations

- The task named a "join e2e". No e2e spec on origin/dev covers `/join`, the Requests view or the member role, so only `e2e/desk-account.spec.ts` ran. No spec was added.
- `invite-discord.ts` also reads `permissions_new`, with a different rule: it accepts a v6 number, because it tests only Manage Server (bit 5). The role check must refuse a number alone. They are two rules on purpose and were not merged.

## Verified

- `heavy.sh pnpm vitest related --run` on the changed files: exit 0, 21 files, 238 tests passed.
- Deliberate breaks of `discord-member-role.ts`, each restored. The hash is the same before and after (`3a814aa105782cc5`).
  - Allowing bit 40 (Timeout Members): 3 tests failed.
  - Dropping bit 50 from the allow-list: 3 tests failed.
  - Removing the `permissions_new` branch: 1 test failed.
  - Reading the v6 number first: 3 tests failed.
  - One more attempt only changed the order of the union's branches. zod falls through to the next branch, so no test failed. That was not a real break, and it was replaced by the two `permissions_new` breaks above.
- `heavy.sh pnpm exec playwright test e2e/desk-account.spec.ts --project=phone`: exit 0, 10 passed. It ran against my own Postgres cluster on my own ports. The local bridge needs `password` auth in pg_hba: the Neon driver sends a cleartext password first, so `trust` and `scram` both fail with 08P01.
- `heavy.sh pnpm check` on the code at commit 32d32e02: exit 0. 562 test files passed (5 skipped), 3883 tests passed (27 skipped), and the i18n step reports the desk's 3 languages up to date.
- Adversarial security review (one reviewer): PASS WITH FOLLOW-UPS, no must-fix.

## Open issues

- Channel permission overwrites are not checked. A role-level overwrite can allow, for example, Manage Messages in one channel. It is a should-fix from the security review, and its own change, because it needs `GET /guilds/{id}/channels` at the list, the save and the give.
- When Discord adds an ordinary member permission and a server turns it on for its member role, that role is refused until the bit is added to `MEMBER_PERMISSIONS`.
- Discord does not document which permissions the client gives a new role by default. So it is not proven that a role created by hand in Discord with default settings passes. A role LAPTracker creates (invite step 4) has permission `"0"` and always passes.
- The PT-BR, FR and RU Discord permission names were written by the agent and are not checked by a fluent speaker.

## Next

- Follow-up issue: check the member role's channel overwrites at the list, the save and the give (should-fix, security review).
- Follow-up (optional): a note on the member role card that approved members can invite people and add emojis (Create Instant Invite, Create Expressions).
- Have a fluent speaker check the PT-BR, FR and RU names in `join.role.powerful`.

Docs corrected under "Docs stay true": `docs/decisions/D129-alliance-sets-up-its-own-discord.md` (dated amendment) and `docs/decisions/README.md` (index line for D180).

What was missing from the task prompt? The repo has no join e2e spec, and the e2e needs a local Postgres with `password` auth for the bridge.

PR: (added by the orchestrator)
