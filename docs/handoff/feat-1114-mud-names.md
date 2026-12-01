# feat/1114-mud-names

Closes #1114.

## Built
- `lib/private/kvk-mud.ts`: each `MudReading` now has `who: { inMud, outside, unknownPlace }`, the uids behind its counts, built in `kvkMudOf` from the same rows and step gainers as the counts. There is no new query. When the step's kills are not known, `outside` and `unknownPlace` are empty and their counts stay null.
- `lib/private/kvk-debrief.ts`: each mud reading's uids become names (`DebriefMudReading`, `{ uid, name }[]` per group) through the debrief's existing names map (`namesOf`: the KvK's Start and End, then the newest daily update). They are in name order, and a uid with no known name is left out. The roll call's `ticked` now uses the same `named` function.
- `app/(private)/_ui/DebriefMud.tsx` (new): `Name` was moved here from the debrief page unchanged, and `MudReadingRow` was added. `MudReadingRow` is a native `<details>` with a 44 px summary (the reading's existing count spans plus the ▾ `Caret`). It opens to up to three groups ("In the mud (n)", "Fighting outside (n)", "Fighting, place unknown (n)"). Each group is a list of `Name`s, so with the KvK map on the page a tap chooses the member there (`MapPickName`). An empty group renders nothing. A reading with nobody in any group renders as the plain row and does not open. The body is `ph-no-capture`.
- `app/(private)/w/[slug]/insights/debrief/page.tsx`: the Mud card uses `MudReadingRow` and gets `pick`. It also shows the line "Open a reading to see who, in name order." when any reading names someone.
- Copy: `debrief.mud.open` and `debrief.mud.who.{inMud,outside,unknownPlace}` in EN, PT-BR and FR (`dictionary.insights-debrief.ts`) and RU (`dictionary.ru.ts`), written by hand and stamped with `pnpm i18n:stamp`. Only these 4 keys were stale.
- Tests:
  - `lib/private/kvk-mud.test.ts`: the groups per reading; isolation in `kvkMudView` (another alliance's read of our member, and our read with a row from another alliance, never appear); the existing keys test now lists `who`.
  - `app/(private)/_ui/DebriefMud.test.ts`: an empty group shows nothing, and a reading naming nobody does not open.

## Decisions
- Uids, not names, come out of `kvk-mud.ts`. The debrief already owns the names map, so naming happens there.
- A member with no known name is left out of the lists, as in the roll call. The counts stay unchanged, so a list can be shorter than its count.
- `Name` moved into `_ui/DebriefMud.tsx` so the row could be render-tested. A Next page file cannot export other components. The page imports it from there, so there is still one implementation.
- The isolation test lives in `kvk-mud.test.ts`, not `kvk-debrief.test.ts`, because the latter would pass the 400-line lint limit.

## Deviations
- None from the task.

## Verified
- Built on origin/dev 98fd2533.
- `heavy.sh pnpm vitest related --run` on the 7 changed source files: exit 0, 155 files, 1146 tests passed (commit 6d66a59c's content before the test-type fix). Re-run of the two test files after the fix: 24 passed.
- Deliberate breaks, one per behaviour. Each file was restored and its hash checked equal:
  - `who` groups swapped in `kvkMudOf`: the groups test fails.
  - The empty-group guard removed in `MudReadingRow`: the render test fails.
  - The history row `union_id` filter removed from the SQL: the isolation test fails.
- e2e via `heavy.sh`, `e2e/desk-insights.spec.ts` and `e2e/isolation.spec.ts`, phone (360 px) project, own Postgres 18 cluster on its own ports: exit 0, 46 passed. Two earlier runs failed for environment reasons, not code:
  - The first build failed tsc on two test-only type errors, fixed in a79b0782.
  - Then the local cluster's auth method (md5, then trust) did not fit the Neon driver's pipelined cleartext password. `password` works.
- `pnpm check` on the final commit: see the orchestrator report.
- Screenshots at 360 px of the opened 12:00 reading, light and dark: `wt/_shots/1114/mud-reading-360-{light,dark}.png`. They use a throwaway spec (deleted, never committed) that seeded invented history rows into the e2e database. `kvk-map-a2` was turned on for that run only, by editing `e2e/env.ts` and then restoring it (hash checked). The e2e seed has no known step kills, so only "In the mud" shows. The other two groups are covered by the unit tests.

## Open issues
- The page's fixed bottom bar covers part of the element screenshot. This affects the screenshot only, not the layout.

## Next
- Designer-persona look at the opened row at 360 px, if the orchestrator wants one. No design choice was open.

Docs corrected under "Docs stay true":
- D163 got amendment 2026-12-01b. The names per reading on the debrief replace "the view carries counts only" there.
- The `docs/GLOSSARY.md` "fighting in the mud" row was updated.
- Stale comments in `lib/private/kvk-mud.ts`, `lib/private/kvk-debrief.ts`, `lib/queries/kills-steps.ts` and the debrief page were fixed.

What was missing from the task prompt? Whether a reading with nobody in any group should still open (it does not), and that D163 said the debrief carries counts only, which needed an amendment.

PR: (added by the orchestrator)
