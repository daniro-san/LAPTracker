# feat/621-r5-remove-access

Closes #621 (the part still open: the owner's decision of 2026-11-30, "only the R5 (and the owner) remove access, with a confirmation and an undo").

## Built
- **Who is the R5** (`isR5`, `lib/private/desk-access.ts`): an officer's session, never a read-only seat, whose approved "This is me" link (D142) is the player that the alliance's newest usable daily roster ranks R5 (`rank_code` 105, read with `latestRoster` and `roleOf`). The desk had no R5 concept before. The leadership roles do not say which role is R5.
- **One removal** (`lib/repo/allowlist-end.ts`, moved out of `lib/repo/workspaces.ts`, which had passed 400 lines):
  - `endAllowlistEntry` is /admin's Remove and Block, unchanged in behaviour. `deletePersonDevices` moved from the /admin route into it, so every removal stops notifications.
  - `removeDeskEntry` is the R5's Remove. It uses the same cleared fields (`NO_ENTRY`) and the same end of the desk (`endDesk`: sessions and notifications). It acts only on a running entry of another person that is not blocked. First it keeps the entry (seat, end, who added it) with who removed it, when, and the question's request id.
  - `undoDeskEntryRemoval` is the R5's own Undo within `UNDO_MS` (60 s, from `lib/repo/trash.ts`). It puts the entry back unless a newer entry or a block took its place.
  - A replay under the same request id writes nothing, also after its Undo. If a Remove stopped before the sign-out, its replay ends the desk then.
  - /admin's add (`allowUser`) and Remove or Block clear a pending Undo.
- **Migration `0114_desk_access_remove`**: five nullable columns on `workspace_users` and one same-workspace foreign key (`player_link_by`, see the note of 2026-12-05 under Open issues), plus the four for the removal (`access_removed_at`, `access_removed_by`, `access_remove_request_id`, `access_removed_entry` jsonb).
- **Route** `POST /api/w/[slug]/desk-access {user, requestId, undo?}`:
  - same origin and JSON;
  - `requireWorkspace` (a read-only seat gets `403 read_only` at the door);
  - the R5 check in the handler (`403 not_r5`);
  - never the R5's own entry (`400 self`, and the SQL excludes it too);
  - `404 not_found` when there is no such entry;
  - `ws_action` `desk_access` / `delete` or `undo_delete`.
- **Card** (`DeskAccessCard.tsx` on the server, `DeskAccessList.tsx` on the client):
  - Remove access shows only for the R5 and only on a removable row. It uses the shared `DeleteButton` and `UndoLine` (D123): "Keep access" is the main button and has the focus; the button carries `data-write`.
  - Below 640 px a removable row takes a second line, with the end on the left and Remove on the right. Rows have hairlines between them.
  - The lead ends with "As the R5, you can remove access the site’s owner gave…" for the R5, and "To remove someone, ask your R5 or the site’s owner." for everyone else.
  - Every officer and read-only seat still sees the list.
- **Copy**: the English is in `lib/private/dictionary.seat.ts`; pt-BR, fr and ru come from the translate-copy skill and are stamped.
- **Tests**: `app/(private)/api/w/[slug]/desk-access/route.test.ts` has 4 tests, and `e2e/desk.spec.ts` has 1 e2e (phone project; one seeded guest per repeat, users 21–23). `member-session.test.ts` gained the route's fixture. `desk-access.test.ts` and `full-answers.test.ts` were updated for the new fields.

## Decisions
- **R5 = an approved "This is me" link to the roster's R5.** This is the only R5 signal the code has. Such a link now needs a second officer's Approve (see Open issues).
- **Remove applies to allowlist entries only.** A person who holds only the leadership role has no Remove: they would sign straight back in. The lead says they keep access while they hold the role on Discord. This matches /admin, whose Remove also needs an entry.
- **Undo puts back the entry, not the sessions.** Removal must end the sessions the way /admin does, and deleted sessions cannot be restored. After Undo the person signs in again, and their push devices are not restored.
- **The undo state lives on `workspace_users`, not in `trash.ts`'s helpers.** Those helpers soft-delete a whole row and filter reads with `live()`. Here the row stays and only the entry goes. The rules match trash.ts: same `UNDO_MS`, deleter-only Undo, request-id replay.
- Designer review: should-fix 1–3 were applied (row layout, the question's tense, a shorter lead with an R5-only line). Item 6 (a retry wording on a failed Undo) was not applied: `UndoLine` hides Undo after a failure, so "Try again" would be wrong.

## Deviations
- **"Nobody can remove the site owner" is not enforced.** It was accepted as a limitation on 2026-12-05 (see Open issues).

## Verified
- One deliberate break per behaviour, each restored and checked by hash:
  - R5 check off: the "not the R5" test fails.
  - self check off in the route: the "own access" test fails.
  - Remove not ending the desk: 2 tests fail.
  - Undo not setting `allowlisted`: the Undo test fails.
  - replay guard removed: the replay test fails.
- e2e on my own Postgres 18 (password auth, port 54621): the new test and the D181 read-only test, phone project, `--repeat-each=3`: 6 passed, before and after the review fixes (clean build).
- Screenshots at 360 and 1280, light and dark (card, question, Undo): `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/access621/`.
- Reviews: one designer persona (no must-fix; should-fix 1–3 applied) and one adversarial security persona (2 must-fix: 2 fixed in code, 1 needs the owner; should-fix 3 fixed).
- `pnpm vitest related --run` on the changed files after the PR 1256 review fixes: 1627 passed. `pnpm check` on the final code: passes (598 test files, 4108 tests passed, 27 skipped; i18n up to date).
- Checks after the approver change (2026-12-05): `pnpm vitest related --run` on the 12 changed source files: 4109 passed, 27 skipped (the schema change relates every file). `pnpm check`: passes (598 test files, 4109 tests). e2e, phone project, `--repeat-each=3`, with the seed's officer link approved by the member: the R5 test and the D181 read-only test, 6 passed.

## Open issues
- **Security must-fix 1, decided (orchestrator, 2026-12-05): the R5's link needs a second officer.** An officer's own "This is me" link to the player the newest roster ranks R5 stays pending until another officer approves it on Home's "To review". The rule is one function, `ownLinkState` in `lib/private/desk-access.ts`, used by both places that set an officer's own link: the desk's profile (`linkPlayer`) and the board's claim (`claimPlayer`). `decideLink` refuses an officer's Approve of their own link (`none`, 404), which the rule needs. A link approved before its player became R5 stays approved; there is no re-check. The profile sheet shows the pending line with one new string, `profile.me.pending` (EN, PT-BR, FR, RU). Test: `lib/private/desk-access.test.ts`, "an officer's own link to the roster's R5 waits until another officer approves it". It was proven by two deliberate breaks, each restored by hash: the rule removed, and the self-approval guard removed.
- **Review of PR 1256, fixed.**
  - Critical: an officer could send `/join` naming the R5's player and approve their own request. One guard, `approvesOwn` (`lib/private/me-link.ts`), now refuses an officer's Approve of their own link (`decideLink`, 404) and of their own /join request (`answerJoinRequest`, 403 `own`; the request stays). Test in `join-requests/route.test.ts`, proven by a deliberate break. On a refused own request, the page shows the generic "failed" line; there are no new words for it.
  - Home's "To review" and its count leave out the viewer's own pending link; other officers still see it (assertions in `desk-access.test.ts`, proven by a deliberate break). The claim push (`pushClaim`) still counts every pending link for every officer, the claimant included: it is not per viewer.
  - The profile's pending line now ends "With no other officer, ask the site’s owner." **/admin cannot approve a pending link today.** In an alliance with one officer, the owner has no button for it; this was not built.
  - The export leaves out `access_removed_entry`, `access_removed_by` and `access_remove_request_id` (`lib/repo/workspace-data.ts`), as it leaves out `allowlist_added_by`.
  - Docs: D142 amendment (the R5 link and no self-approval), D123 amendment (why this Undo is not trash.ts), D181 line (the owner's entry).
- **Note 2026-12-05 (second security review): old self-approved links no longer give Remove.** Before this change an officer's own link was approved at once, so an officer already linked to the R5's player would have had Remove the moment this deployed. Migration `0114_desk_access_remove` now also adds `workspace_users.player_link_by`: the workspace user who approved the link (same-workspace key, `ON DELETE SET NULL ("player_link_by")`). Every approve path sets it: an officer's own link on the profile (`linkPlayer`) and on the board (`claimPlayer`), their own id; To review's Approve (`decideLink` → `approveLink`) and the /join Approve (`answerJoinRequest`), the approving officer's id. A pending link and every cleared link have none; existing rows stay null. `isR5` is true only when the link is approved, its approver is recorded and is not the linked user (`r5Standing` in `lib/private/desk-access.ts`). When the roster's R5 has an approved link nobody else approved, the card says how to get confirmed (`access.leadUnconfirmed`: tap "This isn't me", link again, another officer confirms it; EN, PT-BR, FR, RU). Existing flows only. Not exported specially: other user-id `*_by` columns are in the export, so this one is too. Test: "counts an R5 link only when another officer approved it" in `lib/private/desk-access.test.ts` (null approver: unconfirmed; self: false; another officer: true), proven by a deliberate break (`isR5` ignoring the approver: that test fails), restored by hash. `lib/schema-same-workspace.test.ts` counts 68 keys and keeps bravo's rows for a key to its own table.
- **Note 2026-12-05 (third review of PR 1256).**
  - Fixed: an R5's Undo after /admin added the person again and then removed or blocked them, within 60 s, answered 200 and restored nothing. `undoSeen` (`lib/repo/allowlist-end.ts`) read "removal time cleared, same request id" as "this Undo worked", but /admin's paths also clear the time. It now also needs the kept entry cleared, which only the Undo does; the Undo then answers 404. I chose this over clearing the request id on /admin's paths, which would let a late replay of the Remove remove the person again. Test: "restores nothing on an Undo after /admin added the person again and removed them" (`lib/private/desk-access.test.ts`), proven by a deliberate break.
  - Checks after rebasing on origin/dev (already up to date): `pnpm vitest related --run` on the changed files, 340 passed; `pnpm check` passes (598 test files, 4111 tests).
  - Test added: "keeps an officer's board claim on the roster's R5 pending, with no approver" (`claimPlayer`), proven by a deliberate break (the board claim approving every officer's link).
  - Earlier text in this handoff and in D181 listed code-only guards as verified. Tested: the R5 removes and the sessions end; not the R5 gets 403; own entry gets 400; Undo restores seat and end; a replay after Undo changes nothing; Undo after an /admin re-add and Remove restores nothing; the approver rule; the R5 own link pending on profile and board; To review leaves out the viewer's own claim; own /join gets 403; read-only seat gets 403; the e2e question, line and Undo. Code-only, no test: a blocked person or one with no running entry left alone; unknown user gets 404; notifications stopped; /admin add alone or Block cancelling Undo; Undo only by the remover and within 60 s; a repeated Undo gets 200; a half-done Remove's replay ending the desk.
- **Accepted limitation (orchestrator, 2026-12-05): the site's owner is not protected.** The code has no identity for the owner's Discord account. If the owner has an allowlist entry in a workspace, its R5 can remove it. The owner keeps /admin (PIN) and can add themselves back.
- Security must-fix 2 (a Remove stopped halfway leaves sessions open) was fixed for the card. /admin's `endAllowlistEntry` has the same gap from before this change: if the sign-out throws after the update, a retry answers 404. Follow-up.
- Every viewer of the card now receives workspace-user ids (small integers) in the page payload. No Discord ids and no roster fields.

## Next
- Review findings left for later (PR 1256): test gaps 5, 6 and 8 (/admin Remove, Block or add cancelling a pending Undo, and `endAllowlistEntry` deleting push devices; the route's refusals for an unknown user, a blocked person, no running entry and a read-only seat; Undo past `UNDO_MS`, by another officer, or after an /admin add or block), and finding 3 (move `ownLinkState` next to the link code in `me-link.ts`).
- Possible: a way for the site's owner to approve a pending link on /admin, for an alliance with one officer.
- Follow-up: make /admin's Remove replay end the desk when the earlier call stopped halfway.
- Follow-up (designer, nice to have): the shared `AskSheet` has no scrim at 1280 in dark mode.

What was missing from the task prompt? That the desk had no notion of "R5" and no identity for the site's owner. Also that a Remove cannot bring back sessions, so Undo can only restore the entry.

PR: (added by the orchestrator)
