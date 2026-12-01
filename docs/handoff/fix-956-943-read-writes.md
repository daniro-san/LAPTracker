# fix/956-943-read-writes

Closes #956 and #943, including the owner's comment on #943 about the board write's failure log. Branch cut from `origin/dev` at a4947863.

## Built

- **#956.** `POST /api/daily-read/retry` called `dayTargets` before `retryDailyRead` checked whether the retry was allowed. `dayTargets` can read the ranks board and save the day's tracked set. So a press after the server midnight was refused with 409 `daily_read_not_retryable`, but the new day's set was already saved, and the board was stored after the response. Now:
  - `retryDailyRead` takes `targetsOf(day)` instead of the targets.
  - It first checks the too-late rule and then `dailyReadRetryable`, a read-only select. Only after both pass does it ask for the targets, and then `reclaimDailyRead` still decides which caller wins.
  - `dailyReadRetryable` and `reclaimDailyRead` use one shared condition (`retryable` in `lib/repo/daily-reads.ts`).
- **#943.** In `lib/raid-read.ts`, `callOne` saved the read and then called `markKey` inside the same `try`. If `markKey` failed, the `catch` saved `{ error: "unavailable" }` over the good row, which still kept its `raw_json`. Now only the `/v1` call is inside the `try`. The save and `markKey` come after it. A `markKey` failure leaves the saved row as it is and propagates to `squadsBatch`, which records it in `app_errors`.
- **#943, owner's comment (board log).** `codeOnly` now keeps its code in a fixed field, `writeCode`, on the error it throws. The code is the Postgres code, `connection` or `unknown`. `writeFailureCode(e)` in `lib/repo/write-failed.ts` reads that field. For an error that never went through `codeOnly`, such as one from the pool, it reads the Postgres code, or `connection` when `databaseDown` holds. `board.write_failed` now logs `{ code: <class>, db_code: <that code> }`. It never logs `e.message`.

## Decisions

- **#956: a read-only check before the targets, plus the atomic reclaim.** The check uses the same SQL condition as the reclaim. There is still a window between the check and the reclaim. If another press takes the read in that window, this press is refused after asking for the targets. In that case the day's read row already exists, so the tick has already saved the day's set, and `dayTargets` only reads it.
- **#943: a `markKey` failure after the save propagates; it is not swallowed.** A swallowed failure would not be visible anywhere. Propagating stops that `after`'s remaining work, just as a failed `saveRead` already does. That work includes the other side's call, so its claimed row stays missing for that tick. The other choice was to catch the failure and log it in the run log.
- **Nested `codeOnly` keeps the inner code.** Before, an outer `codeOnly` turned an inner `57P01` into `connection`. Now it keeps `57P01`. The existing test for that case changed on purpose.

## Deviations

- None from the issues. The board-log fix comes from the owner's comment on #943, not from the issue text.

## Verified

All data is invented. Postgres means PGlite.

- **#956 reproduced on the code before the fix.** New test in `app/api/tick/route.test.ts`: the 23:37 read is `partial`, then Retry is pressed at Sun 00:10 ST (02:10Z). The answer was 409 `daily_read_not_retryable`, and `tracked_sets` gained a row for `2026-11-08` with `source: "board"`. After the fix, the answer is the same 409 and nothing is written: `tracked_sets` is unchanged and `ranks_board_reads` is empty. Retries that are allowed still work: `public-reads.test.ts` "drops them after /admin's Retry" and `full-answers.test.ts` (the retry reads the board itself and still stores it after a 500) both pass.
- **#943 reproduced on the code before the fix.** New test in `lib/raid-read.test.ts`: a trigger makes `markKey`'s update fail only for the answer's quota (871). The trigger lets the 900 from `/quota` through. Before the fix, the opponent's row was `["unavailable"]`. After the fix, its error is `null`, `raidSide(...).start` is `{ members: 3 }`, and `raidRead` rejects with `workspace_keys (P0001)`.
- **Board log.** Three cases in `lib/board-later.test.ts`: a missing table gives `db_code` `42P01`, a lost connection gives `connection`, and an error from the pool's close gives `connection`. None of the logged calls contains any part of the board answer (`Wren`, `nick`). The timeout case logs `db_code: "unknown"`.
- **Deliberate breaks, one for each rule. Each file was restored and its SHA-256 checked:**
  - Removing the `dailyReadRetryable` line: the #956 test fails.
  - Restoring the old `lib/raid-read.ts`: the #943 test fails with `['unavailable']`.
  - Restoring the old `lib/board-later.ts`: all 4 board-later tests fail.
- `heavy.sh pnpm vitest related --run <changed files>`: exit 0. 276 files passed and 3 were skipped; 2,030 tests passed and 23 were skipped.
- `heavy.sh pnpm check` on `e03319da` (the code is the same as in the final commit, which only edits this line): exit 0. 551 files passed and 5 were skipped; 3,767 tests passed and 27 were skipped.

## Open issues

- `lib/private/raid-opponent.ts` `checkOpponent` has a similar pattern. If `markKey` fails after a good answer by tag, the answer is dropped and the officer gets `unavailable`. One call is spent, but no saved row is overwritten. `lib/squads-call.ts` `startQuota` works the same way: a `markKey` failure after a good `/quota` turns into `quota_unknown`. No other read that marks a key saves a row before `markKey`.

## Next

- Follow-up: in `checkOpponent` and `startQuota`, keep a good answer when `markKey` fails after it. Low priority, because neither overwrites stored data.

What was missing from the task prompt? The owner's comment on #943 also asks for the board-log fix; the prompt names only the two issue titles.

PR: (added by the orchestrator)
