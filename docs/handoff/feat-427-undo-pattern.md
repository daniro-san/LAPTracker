# feat/427-undo-pattern — issue 427, batch 3: the audit again, data-write on the shared delete, KvK plan asks, Alliance Duel take-back

## Built

- Audit of every officer-written record (2026-12-04), as a table in D123's amendment of 2026-12-04.
- `DeleteButton` and the `UndoLine`'s Undo carry `data-write`. A read-only seat (D181) now sees neither on any page. Before, the notice page, a member card's follow-up notes, the thefts log, map plans, the glossary, new members and review requests showed Delete to that seat. `DeleteButton` also takes `disabled`.
- `lib/repo/trash.ts`: `softDeleteWhere` and `undoDeleteWhere` take the rows as a condition. `softDelete` and `undoDelete` now call them with the row's id; their behaviour is unchanged.
- KvK plan asks (`kvk_claims`): Decline asks first, sits at the row's far end, is a soft delete with the officer's Undo, and a member who asks again brings the ask back. Confirm and Decline buttons carry `data-write`.
- Alliance Duel points (`alliance_duel_points`): "Take back this save" on a saved Alliance Duel draft's page, with Undo, a Home line, and "The points from this picture were taken back." after a reload.
- Migration `0112_record_undo`: `kvk_claims.id` (serial, unique) and delete columns; `alliance_duel_points.draft_id` and delete columns.
- Words in EN, PT-BR, FR, RU, stamped with `pnpm i18n:stamp`.
- Tests: `me/kvk/route.test.ts` (Decline + Undo + replay; ask again after a Decline), `lib/private/import.test.ts` (take-back + replay + Undo only for that officer + Home line; a later save of the same day is never taken back), data export file list, e2e read-only seat on a map plan page.

## Decisions

- Panel (one agent: interaction designer, officer on a phone, adversarial) chose KvK plan asks and Alliance Duel saves as the two types that most lack a way out, plus the `data-write` fix in the shared buttons.
- The adversarial voice won over "Undo just re-inserts the ask": without who and the request id, a replayed Decline could decline again after an Undo.
- `kvk_claims` keeps its primary key (entry, role, uid) and gains a serial `id`. A re-ask brings the declined row back and keeps the Decline's request id, so a late replay of that Decline does nothing.
- `alliance_duel_points.draft_id` has no foreign key: draft rows are removed after 14 days and the points stay.
- No Home line for a Decline: Confirm and Decline had none before.
- Both `deleted_by` columns use issue 496's composite key (`sameWorkspace`, `(workspace_id, deleted_by)` → `workspace_users(workspace_id, id)`). The migration was edited by hand in one place: `ON DELETE SET NULL ("deleted_by")`, as 0110 does, so a removed officer never clears `workspace_id`.
- Locks in `0112_record_undo`:
  - `kvk_claims`: adding a `serial` column rewrites the table under an ACCESS EXCLUSIVE lock. The table holds only open asks, because Confirm and Withdraw delete the row.
  - `alliance_duel_points`: the new columns are nullable with no default, so there is no rewrite, only a short ACCESS EXCLUSIVE lock. Each new key's check scans its table under a SHARE ROW EXCLUSIVE lock (also on `workspace_users`). Every `deleted_by` is null, so the scan finds nothing to check.

## Deviations

- None from the task. The `/join` Decline (officer voice wanted it) was left for a follow-up: it is a bordered button, not a link beside Confirm, and the person can type `/join` again.

## Verified

- e2e (`desk-map-plans`, `isolation`, the read-only seat test in `desk.spec`), local Postgres: 47 passed, 2 skipped, exit 0.
- e2e break: `DeleteButton` without `data-write` fails the read-only seat test ("Delete plan" visible), exit 1; file restored with the same hash.
- After the rebase on origin/dev (migrations 0110/0111 from issue 496; this one regenerated as 0112): fresh build, all of `desk.spec`, `desk-map-plans`, `isolation` on a fresh local database: 56 passed, 3 skipped, exit 0.
- `lib/schema-same-workspace.test.ts` now counts 67 composite keys. Break: 0112 with a plain `ON DELETE set null` fails it (`alliance_duel_points_deleted_by_ws_fk: expected [] to deeply equal ['deleted_by']`); restored with the same hash.
- `pnpm vitest related` and `pnpm check` on the final commit: exit codes in the agent's report.
- Deliberate breaks, each restored with the same hash: `claimsOf` without `live` (2 tests fail), re-ask without reviving (1), softDelete without the replay clause (1), `duelWeek` without `live` (2), save without `draft_id` (1), Home part renamed (1).
- Shots at 360 px, light and dark: `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/427/`.

## Open issues

- Production row counts not checked: this agent's rules forbid connecting to Neon. Before the release, run `SELECT (SELECT count(*) FROM kvk_claims) AS claims, (SELECT count(*) FROM alliance_duel_points) AS duel;` on production. If either count is large, split the keys into NOT VALID plus VALIDATE, as 0110/0111 do.

- Saves of Alliance Duel pictures before this change have no `draft_id`, so their drafts show no take-back.
- `KvkPlanAsks`' old `Reply` type is gone; the editor now has `confirm` and a module-level `declineFor`.

## Next

- Undo after thanks Take down, member link Remove/Reject, screenshot draft Discard.
- `/join` Decline: ask first and Undo (`join_requests` soft delete, unique index on live rows).
- Remembered sheet names: mark a row matched from a remembered name on the sheet import review, with Forget (`name_aliases` soft delete).
- A question before removing a glossary word.
- "Restore from trash?" for Calendar entries, thefts and new members; a trash list.
- `GlossaryCard` and `AllianceLinkCard` have write controls without `data-write`; today a read-only seat never sees them (Alliance settings shows that seat only "Who can open the desk", D181), so nothing leaks, but marking them would keep the rule simple.

Docs corrected: D161 (Decline was a hard delete; amendment), docs/analytics/tracking-plan.md (`kvk_plan` and `screenshot_draft` actions, change log).

What was missing from the task prompt? That D123 already had a shared pattern and two batches done, so phase 2 meant a third batch, not a new pattern.

PR: (added by the orchestrator)
