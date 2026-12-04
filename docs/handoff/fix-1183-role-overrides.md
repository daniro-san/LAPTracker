# fix/1183-role-overrides — member role: channel permission overwrites are not checked, on purpose

Issue #1183 (follow-up from #989). Closes #1183 with docs only.

## Built

- `docs/decisions/D180-member-role-allow-list.md`: a dated amendment (2026-12-03). It records that the member role's channel permission overwrites are not checked, and why. It also says what would reopen the question and how the check should work if it is ever built.
- No code changed.

## Decisions

- Don't build the check. An adversarial security persona and an officer persona each read D180, `lib/private/discord-member-role.ts` and the #989 handoff, and both said don't build. The reasons:
  - Discord's Get Guild Channels leaves out every channel the bot can't view (discord-api-docs `developers/resources/guild.mdx` at commit `0a2391b708a3fc52440c0410ef9b884aa1d9baf8`, 2026-12-02). The bot has View Channels at the server level only, so members-only channels (@everyone denied, member role allowed) are invisible to it. Those are the channels where a member role most likely has an overwrite. The check would pass roles whose overwrites it never saw.
  - Creating an overwrite needs Manage Roles, and a person can allow only permissions they hold (`channel.mdx`, Edit Channel Permissions, same commit). That is the same people who can edit the role itself. Overwrites are set one channel at a time, often on purpose (Pin Messages in a trade channel, Bypass Slowmode or Mention @everyone in a rally channel). Their effect stays in that channel, and they can be undone.
  - Rate limits are not the problem: 3 GETs per step is far below Discord's 50 requests a second per bot. The cost is new ways for the give at Approve to fail, and a refusal that officers would find hard to fix on a phone.
  - Even when it works, the check is incomplete: an admin can add an overwrite after the give.
- If the check is ever built, the amendment records what the security persona required. Refuse a role-type overwrite whose `allow` (or `allow_new`) carries a bit outside `MEMBER_PERMISSIONS`. Fail closed at the list, the save and the give. Say on the page that only channels the bot can see were checked.

## Deviations

- No tests, copy, or e2e. The task said to close with docs only if the panel decided not to build. `pnpm vitest related` has no changed code to run against.
- I did not touch `docs/decisions/README.md`: the index lists entries, not amendments.

## Verified

- Discord doc claims checked against the files at commit `0a2391b7`: Get Guild Channels omits channels the bot can't view; the overwrite object has `id`, `type`, `allow` and `deny`; Edit Channel Permissions allows only bits the caller holds; the global limit is 50 requests a second.
- Bot permissions decoded from `BOT_PERMISSIONS` | Manage Roles: bits 10, 11, 28, 35 and 38 (no Administrator).
- `heavy.sh pnpm check` on commit f05d5d15: exit 0. 571 test files passed (5 skipped), 3925 tests passed (27 skipped), and i18n reports all languages up to date.

## Open issues

- The PT-BR, FR and RU names of Discord permissions in `join.role.powerful` are still not checked by a fluent speaker. Issue #1183 asked for this, but it needs a person. Carried over from #989.

## Next

- Optional, suggested by the officer persona: one line under "Is a role missing from the list?" saying that LAPTracker checks the role itself, not channel settings. This needs copy in EN, PT-BR, FR and RU, and an owner OK.
- Have a fluent speaker check the PT-BR, FR and RU permission names in `join.role.powerful`.

Docs corrected under "Docs stay true": `docs/decisions/D180-member-role-allow-list.md` (dated amendment; its "Not covered" item on overwrites is now an accepted limit).

What was missing from the task prompt? That Discord's channel list leaves out channels the bot can't see. That fact decided the question.

PR: (added by the orchestrator)
