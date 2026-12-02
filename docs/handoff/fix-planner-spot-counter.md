# fix/planner-spot-counter: a per-plan spot counter, an outdated-page message, a capped unused-numbers line

Closes #1135. Built on 2026-12-02 from `origin/dev` (39abe582). Behind `map-planner`; no new flag, no new dependency. One migration: `drizzle/0108_map_plan_top_number.sql`.

## Built
- **The counter.** `map_plans.top_number` (integer, nullable) holds the highest spot number the plan has given.
  - A new spot takes the next number. Removing a spot, the highest included, never lets its number be given again.
  - Renumber closes the gaps and sets the counter to the number of spots. It is the only step that lowers the counter.
  - On read, the counter is `topNumber` in `lib/private/map-plan-rules.ts`: the stored value, but never below the highest `n` in `items`. A plan saved before the counter (`top_number` null) reads as its highest spot. `mapPlanView` gives the counter to the editor as `top`.
  - On save, the editor sends `top`. The route stores it, raised to the highest `n` if it is lower. A save with no `top` (a page from before this change) stores `greatest(coalesce(top_number, 0), highest n)`, so it only raises the counter (`topAtLeast` in `lib/repo/map-plans.ts`).
  - The editor keeps `top` in `PlanState`. A change to `top` alone, such as Renumber after removing the highest spot, counts as unsaved.
  - The unused-numbers line now includes numbers above the highest spot. For example, after removing 24 of 24 it says "Not in use: 24", because Renumber is what lets 24 be given again.
- **Outdated page.** The route parses saves with the editor's own rules, so a save it can't parse (400 `bad_request`) comes from a page older than the app. The editor now shows: "This page is out of date: the app was updated after it opened, so it can't save. Reload the page and make your changes again." Pages from before this change still show their generic error.
- **Cap on the unused-numbers line.** It names 10 numbers at most (`GAPS_SHOWN`), then "and {n} more".
- **Copy.** New keys `mapPlan.outdated` and `mapPlan.renumber.more`, in EN, PT-BR, FR and RU. I wrote the translations myself and stamped them with `pnpm i18n:stamp`. No translator agent ran, so the main checkout was not touched.

## Decisions
- **A nullable column, not a JSON field.**
  - `items` is a JSON array that the old code reads and writes whole, so adding a counter would change its shape.
  - `start` is null for a plan started empty, and it means something else.
  - A nullable column with no default is a catalogue-only change. The old code's Drizzle calls name their columns, so the old code never reads or clears it.
  - The reasoning is in the D176 amendment of 2026-12-02.
- **Renumber lowers the counter.** Renumber already changes numbers given in orders, and its line says so. If the counter stayed high, a new spot right after Renumber would leave a gap at once.
- **The server trusts the editor's `top` only over `rev`, and never below the highest spot number.** Any write in between, old code included, raises `rev`, and the stale save gets 409.
- **Every `bad_request` on save reads as "out of date".** The editor builds its body with the route's own rules. So a refused shape means the page and the server disagree on those rules.

## Deviations
- None from the task. The pinch-zoom item (a second finger on a piece) is left as a follow-up, as asked.

## Verified
- `heavy.sh pnpm vitest related --run` on the 13 changed code and test files: exit 0. 562 files passed and 5 skipped (all 567 are related through the dictionaries); 3,841 tests passed and 27 skipped. Log: `wt/_notes/1135-related.log`.
- `heavy.sh pnpm check` on 70dd9aaa: exit 0. 562 files passed and 5 skipped; 3,841 tests passed and 27 skipped. Prettier, eslint, tsc and drift passed ("No schema changes"). i18n was up to date (17 public languages, 3 desk languages). Log: `wt/_notes/1135-check.log`.
- `heavy.sh pnpm test:e2e e2e/desk-map-plans.spec.ts e2e/isolation.spec.ts --project=phone --project=wide`, on my own Postgres 18 (port 55135, `password` auth, stopped afterwards): exit 0, 46 passed and 1 skipped (the two-finger test, which runs on the phone window only).
  - The first run failed 31 tests with 08P01. That was my cluster's SCRAM auth, which the Neon driver can't use. After switching to `password` auth the run was green.
- **New tests, one per behaviour, each with a deliberate break.** Each break failed its test. Each file was restored to the same SHA-256 prefix. Log: `wt/_notes/1135-breaks.log`.
  - **Remove the highest spot, add one: the number is never given again; Renumber lowers the counter** (`map-plan-edit.test.ts`).
    - Break: the new number ignores `top`.
    - Failure: `[1, 2, 3]`, expected `[1, 2, 4]`.
    - File: `map-plan-edit.ts`, 9856f017a9440d66.
  - **A plan saved before the counter reads its highest spot; a higher stored counter is kept** (`lib/private/map-plan.test.ts`).
    - Break: `topNumber` returns only the stored value.
    - Failure: 0, expected 4.
    - File: `map-plan-rules.ts`, bc48e5722997d121.
  - **The route keeps the highest number; a save with no `top` only raises it; Renumber lowers it** (`route.test.ts`).
    - Break: a save with no `top` stores the highest `n` alone.
    - Failure: `[1]`, expected `[3]`.
    - File: `lib/repo/map-plans.ts`, eb72f5912e6ac3ba.
  - **The unused-numbers line names 10, then "and 19 more"** (`map-plan-edit.test.ts`, server-rendered editor).
    - Break: no cap.
    - File: `MapPlanEditor.tsx`, 4e99b5af7e7b0b43.
  - **e2e, phone and wide.**
    - A removed highest number stays unused after a save and a reload: the next spot is 3, and the line says "Not in use: 2."
    - A save with its spots' numbers stripped, the way a pre-#1118 page sends it, is refused by the real route and shows the out-of-date message.
    - Break: the `bad_request` mapping removed. The test failed waiting for the message (`wt/_notes/1135-e2e-break.log`).
    - File: `MapPlanEditor.tsx`, 4e99b5af7e7b0b43.
- **Adversarial review of deploy safety: PASS, no blocker.** What the reviewer checked:
  - The old `lib/repo/map-plans.ts` names its columns in every select, insert and `.returning()`, so it never touches `top_number`.
  - The soft delete and Undo set only the delete columns.
  - The workspace download reads every column, which is harmless. There is no import or restore path for map plans.
  - A stale `top` gets 409, and the stored value is never below the highest `n`.
  - A save with no `top` only raises the counter.
  - Migration 0108 follows 0107.
- **Not verified:** a real phone, and the deploy itself (whether the old code keeps serving while 0108 runs is reasoned from `vercel.json`, not observed).

## Open issues
- **The 9999 cap can now be reached by adding and removing spots.** Before, it took 9,999 spots. The editor then gives 10000, and the save is refused as `bad_request`, which now reads as "out of date" when Renumber is the actual fix. In practice this needs thousands of adds. (Reviewer's note.)
- **After a rollback to the old code,** a tab with the new page sends `top`. The old route's strict rules refuse it, and the tab shows the out-of-date message. Nothing is written. (Reviewer's note.)
- **While the old code still serves,** its editor can still give a removed highest number again. That stops once the new page loads. The D176 amendment says so.
- **A second finger landing on a piece's handle** cancels the drag but doesn't start a pinch (from #1118). It is left as a follow-up, as the task asked.
- Carried over from #1118 and unchanged: no "Move cancelled" line, PNG names cut with "…", the PNG frames the castle, and the toolbar wraps at 360 px.

## Next
- Owner's check on dev:
  1. Remove the highest spot, save, reload, and add a spot: it takes the next number, and the line names the removed one.
  2. Press Renumber, and the next spot follows on.
- Follow-ups:
  - the pinch on a piece's handle;
  - when the next number would pass 9999, say "Renumber" instead of letting the save fail.

**Docs corrected under "Docs stay true":** D176 amendment 2026-12-02. It replaces the 2026-12-01c amendment's "A new spot takes the number after the highest" and "There is no migration". No other doc names the numbering.

What was missing from the task prompt? Whether Renumber should lower the counter. I took yes, because Renumber already changes numbers given in orders, and a counter that stayed high would leave a gap after the very next add.

PR: (added by the orchestrator)
