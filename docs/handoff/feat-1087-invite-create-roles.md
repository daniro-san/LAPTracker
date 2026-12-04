# feat/1087-invite-create-roles — invite step 4 opens on "Create the roles" when the server has no roles

Issue: #1087.

## Built

- `app/(private)/_ui/InviteRoles.tsx`: when step 4 opens and the server has no roles, the page shows the "no roles" line, then "No roles for this yet? Create them here" already open, then the "give a role in Discord" hint and "Reload the roles". The open/closed state and the order are read once, when the step opens. After "Create the roles", the new roles appear above in the pick lists, ticked, and the fold stays open with its "Created: … They are picked above." line.
- A server that has roles keeps the earlier layout: the pick lists, the fold closed, and below 640 px the fold before the lists (issue 500).
- `invite.roles.none` now names the two taps, in EN, PT-BR, FR and RU: "Your server has no roles yet. LAPTracker can create them for you: tap Allow LAPTracker to create roles, then Create the roles." Stamps updated with `pnpm i18n:stamp` (only this key changed in each language).
- `app/(private)/_ui/InviteRoles.test.ts`: one test per behaviour (no roles: the line, then the open fold with `[TAG] Leadership`, `[TAG] Members` and "Give me the leadership role" ticked; with roles: the lists and a closed fold).

## Decisions

- The default names (`[TAG] Leadership`, `[TAG] Members`) and "Give me the leadership role" ticked were already the defaults (D130). This change only opens the fold and moves it under the "no roles" line, so the path is one Allow, then one Create.
- The bot's default install is unchanged: Manage Roles is still asked only by the "Allow LAPTracker to create roles" link. `createRole` still sends `permissions: "0"`, so the member role made here passes D180's allow-list.
- No separate heading for the no-roles case: the existing fold title still reads correctly under the new line.

## Deviations

None.

## Verified

- `pnpm vitest related --run` on the changed files: 158 files, 1135 tests passed.
- Deliberate breaks: making the fold never open fails the no-roles test, and making it always open fails the with-roles test. The file was restored to the same hash.
- e2e `e2e/invite.spec.ts` and `e2e/desk-account.spec.ts` on phone and wide: 24 passed. These specs stop before step 4, because the e2e env has no bot token.
- 360 px screenshots of step 4 come from a temporary, uncommitted spec that used a placeholder bot token and intercepted the browser's `roles` and `create_roles` answers.
- Lean review at 360 px (shots in wt/_shots/1087/): a new alliance owner on a phone and an adversarial reviewer. Verdict PASS, no must-fix.
- `pnpm check`: exit 0 (572 test files passed, 5 skipped; 3927 tests passed, 27 skipped; i18n up to date).

## Open issues

- Pre-existing: on a server with roles, below 640 px, the fold sits above the lists, so after "Create the roles" the line "They are picked above." points the wrong way. Not changed here.
- No e2e reaches step 4: the e2e env has no bot token, and the stub does not answer `GET /guilds/{id}/roles`.
- Docs corrected under "Docs stay true": D130 has a dated amendment (2026-12-04) for the no-roles order.

## Next

- Follow-up: make `invite.create.made` true on every width ("They are ticked in the lists"), or move the fold under the lists after a create.
- Follow-up: a stub route for the bot's role reads, so an e2e can cover step 4.
- Follow-up (review, should fix): after a create, the fold stays open and "Create the roles" can be tapped again. A second tap reuses the roles of the same name, so it makes no duplicates, but it hides that "Open our Officers' Desk" is the next step. Collapse the fold or disable Create once the roles are made.
- Nice to have (review): put the button names in the no-roles line in quotes or bold in EN, PT-BR and FR, as RU does with «».

What was missing from the task prompt? Nothing blocking. The defaults and the ticked box the issue asks for already existed, so the work was the fold's open state, its order and the copy.

PR: (added by the orchestrator)
