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
- **Migration `0114_desk_access_remove`**: four nullable columns on `workspace_users` (`access_removed_at`, `access_removed_by`, `access_remove_request_id`, `access_removed_entry` jsonb).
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
- **R5 = an approved "This is me" link to the roster's R5.** This is the only R5 signal the code has. It is weak (see Open issues).
- **Remove applies to allowlist entries only.** A person who holds only the leadership role has no Remove: they would sign straight back in. The lead says they keep access while they hold the role on Discord. This matches /admin, whose Remove also needs an entry.
- **Undo puts back the entry, not the sessions.** Removal must end the sessions the way /admin does, and deleted sessions cannot be restored. After Undo the person signs in again, and their push devices are not restored.
- **The undo state lives on `workspace_users`, not in `trash.ts`'s helpers.** Those helpers soft-delete a whole row and filter reads with `live()`. Here the row stays and only the entry goes. The rules match trash.ts: same `UNDO_MS`, deleter-only Undo, request-id replay.
- Designer review: should-fix 1–3 were applied (row layout, the question's tense, a shorter lead with an R5-only line). Item 6 (a retry wording on a failed Undo) was not applied: `UndoLine` hides Undo after a failure, so "Try again" would be wrong.

## Deviations
- **"Nobody can remove the site owner" is not enforced.** The code has no identity for the site owner's Discord account. If the owner has an allowlist entry in a workspace, its R5 can remove it. The owner keeps /admin (PIN) and can add themselves back.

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
- `pnpm vitest related --run` on the changed files: 4085 passed, 27 skipped. `pnpm check` on the final code: passes (595 test files, 4085 tests passed, 27 skipped; i18n up to date).

## Open issues
- **Owner decision, security must-fix 1: how the R5 is proven.** An officer's own "This is me" is approved at once (D142), and any officer can remove another person's link from a member card. An R4 can therefore link themselves to the R5's player, or first unlink the real R5. They then pass `isR5` and can remove other people's entries. The damage is bounded: entries only, never a block, never a role holder's access, Undo for 60 s, and /admin restores. Options:
  - (a) the site owner confirms the R5 link on /admin;
  - (b) a link to the roster's R5 is never self-approved, so another officer must approve it;
  - (c) an R5 role id per workspace on /admin.

  Recommendation: (b). It is the smallest change and uses the existing approval flow.
- Security must-fix 2 (a Remove stopped halfway leaves sessions open) was fixed for the card. /admin's `endAllowlistEntry` has the same gap from before this change: if the sign-out throws after the update, a retry answers 404. Follow-up.
- Every viewer of the card now receives workspace-user ids (small integers) in the page payload. No Discord ids and no roster fields.

## Next
- Owner: choose how the R5 is proven (above).
- Follow-up: make /admin's Remove replay end the desk when the earlier call stopped halfway.
- Follow-up (designer, nice to have): the shared `AskSheet` has no scrim at 1280 in dark mode.

What was missing from the task prompt? That the desk had no notion of "R5" and no identity for the site's owner. Also that a Remove cannot bring back sessions, so Undo can only restore the entry.

PR: (added by the orchestrator)
