# fix — a silent opponent write no longer stops a Start or End from closing (issue 973)

## Built

- `lib/collector-opponent.ts`:
  - `readOpponent` races the whole opponent step against a timer set to the time left of the run's 100 s. That covers the opponent lookups, every claim, every answer's write and every log line. When the timer wins, the run goes on to `finish`, closes its snapshot and returns, so `executeSnapshot` sends its messages as usual. One `opponent.deadline` warning is logged. A failure in the step is still one `opponent.failed` line.
  - `mayCall` is split. `mayStart` holds the old checks except the call cap: no 429 or failed worker, before the war for a Start, at least 5 s left. `mayCall` is `mayStart` plus the cap. `readOne` checks `mayStart` again after its claim is written. Before, it checked only `stopped`. A claim that took the run below 5 s, or that finishes after the run closed, is never sent. Its row becomes `not sent: the run stopped` and its count is given back.
- `lib/collector-opponent-postgres.test.ts` (new): a KvK Start on real Postgres with two of our alliances and three opponent tags. The claim of tag T2 goes silent, first at its INSERT, then at its COMMIT. The test checks that the run closes `complete` within the time it had left, that T1 and T3 are read as normal, and that T2 is stored as `not sent` and never called after the connection answers again.
- `lib/collector-opponent-limits.test.ts`: one test. A claim that answers 96 s late sends no call and leaves `not sent`.
- `.github/workflows/e2e.yml`: `POSTGRES_TEST_FILES` is now 3.
- `docs/decisions/D152-…`: a dated amendment for INVARIANT `kvk.within-time-left`.

## Decisions

- **The timer uses `timeLeft`,** which already decides when calls may start (the run's 100 s from its claim). It does not include window 2's due time (`readsUntil`), because the opponent's calls never used it.
- **No stop signal.** A first version also stopped the workers when the timer fired. A deliberate break showed it had no effect: when the timer fires, no time is left, so `mayStart` already refuses every call. It was removed.
- **What is saved for a claim still waiting at the close:**
  - If the claim was never stored, the tag has no row. A later run may claim it. No call was sent for it.
  - If it is stored later, the run that wrote it is already closed, so `mayStart` refuses and the row becomes `not sent: the run stopped`. That tag is not read again (D152: an error row is never read again).
  - If the write to `not sent` fails, the row stays `sent: no answer stored`. That is D152's existing rule.
  - In every case, no upstream call was sent for that tag. Calls already under way when the timer fires were started with at least 5 s left and a timeout of at most the time left less 1 s, so they end before the timer. Only their answer's write can be late. It updates only its own `kvk_reads` row, as D43 allows. The snapshot's status, error and messages come from our rows only.
- **`calls_used` can be one too high** for each claim still being written at the close. The count is stored at the close and given back only later. It is never too low, so the quota rules stay on the safe side.

## Deviations

- The issue asks to test the HTTP response and to compare first runs, Ends and samples with dev, with fast and slow answers, a lost connection and a killed run. Under the budget rule, I tested at `runSnapshot` level on real Postgres, with a silent INSERT and a silent COMMIT and three opponent tags. I ran the existing opponent and collector tests for everything else. See Open issues for the HTTP response.

## Verified

- New Postgres test on local Postgres 18 with the Neon driver and bridge:
  - On this branch: 2 of 2 pass. Each run closed `complete` 7.0 s after its quota check, which was the time it had left (the clock jumps 93 s at the quota check). `duration_ms` was 100,006 and 100,009, and `calls_used` was 6.
  - On today's code (`origin/dev` `lib/collector-opponent.ts`): both cases fail with `expected 'hung'` after 20 s.
- Deliberate breaks, each restored and its hash checked:
  - Waiting for the whole step again (no race): both Postgres cases fail with `hung`.
  - Checking only `stopped` after the claim, as before: the new limits test fails, and both Postgres cases fail. The silent tag is sent after the run closed (`expected null to be 'not sent: the run stopped'`).
- `pnpm vitest related --run` on the changed files: 36 files and 397 tests pass. The new Postgres file is skipped there, because it needs the database.
- `pnpm check` and all three Postgres files: run once on the final commit (see the final report).
- Cost: normal runs make no extra database trip or upstream call. The change adds one timer and one in-memory check per claim. The existing opponent tests (workers, limits, Start/End, quota) pass unchanged, so the same opponents are read.
- Invented data and a local database only. No upstream API, `/api/quota`, Neon or Discord call.

## Open issues

- **The HTTP response can still be late.** After a silent connection, `pool.end()` in `withContext` waits for that connection. The run is already closed and its messages are sent, but the answer can arrive after the 120 s limit. The review of #959 found this on dev too. Not tested here.
- **A silent claim uses the rest of the run's time.** The run then waits until 100 s after its claim before it closes. Before this change it never closed. A per-statement limit could close it sooner, but it could also end a slow, healthy claim and read fewer opponents.
- Not tested: a lost connection, a killed run, two windows and samples (samples never read the opponent).

## Next

- Run all three `*-postgres*.test.ts` files in CI (the e2e workflow's Postgres step).
- Decide whether to bound `pool.end()` in `withContext` (follow-up).

What was missing from the task prompt? Nothing blocked the work. The issue's full comparison (HTTP response, lost connection, killed run) does not fit the budget rule, and the prompt did not say which part to drop.

https://github.com/daniro-san/LAPTracker/pull/1002
