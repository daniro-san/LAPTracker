# fix/951-claimed-writes

Part 2 of #951, with one merge of `origin/dev` a568605e. Part 1 (#955) is already in dev. This part needs it, because setting the event's first list is one of the writes it checks. The temporary re-run block is not included.

## Built

- `lib/repo/claim.ts`: `RunClaim` (the snapshot's id and `started_at`), `claimedWrite` and `ClaimLostError`. `claimedWrite` checks the claim, does the write, takes the snapshot's shared advisory lock, then checks the claim again in a separate statement just before the commit. A lost claim rolls everything back. A takeover or a re-run takes the same lock exclusively, in its one statement (`takeoverLock`). The run's own close takes no advisory lock.
- It covers the event's first list, the rows a re-run deletes, each Start or End row with its members and frames, and each new opponent tag (before its call is sent). `finishSnapshot` checks the claim and `running` in one statement. The in-memory repo checks the same claims.
- Each new claim's `started_at` is later than the one it replaces, even when that server's clock is behind.
- The reads' deadline counts from the claim. A run that wakes after it, before its reads, makes no `/v1` call. A first Start with no tracked set can still read the ranks board to make its list.
- A run that lost its claim answers 409 `snapshot_taken_over` (a tick: 204), writes one `run.claim_lost` line, sends no message and leaves the newer run's row alone.
- The server ends a claimed write that sits idle past the time left until 150 s after the claim (at least 20 s, at most 150 s). The limit applies only inside that transaction. `lib/db.ts` listens for errors on connections in use. No migration.
- **Fix after the second review: the last check sets that limit again** (`74910236`). Before, only the first check and the lock set it. A write that paused before its last check and again before its commit could use the old limit twice. The last check now sets the limit and returns it in the same row that checks the claim. It is a separate statement, so if it returns a row, the server set the limit before the client could send COMMIT, whatever plan Postgres chooses. If it returns no row, the write rolls back. This adds no network trip. It uses the same rule and the claim's own time. No other production code changed in this fix. A comment on the takeover says that its statement must never read another table.

## Decisions

- D43, amendment 2026-11-28 (orchestrator): the invariants `run.claimed-writes-only` and `run.reads-end-by-deadline`, the limits for each path, the waits, the known limits, and the release and rollback steps. The owner's 150 s lock stays. Its old reason (120 s on both routes) was out of date, because `/api/tick` has 300 s.
- **The lock comes last, and the close takes none.** The first review of #959 found two problems in 896fd426. Its fixed 20 s idle limit ended a healthy run whose commit was 22 s late, and its `FOR SHARE` lock let a stalled commit block the run's own close. D43 explains the new lock, its order, its key and why it cannot deadlock.
- **Differences from the first reviewer's prototype:** it uses the same locks. The takeover is one statement that commits by itself, so a frozen client cannot keep the exclusive lock. The idle limit has a 150 s maximum. `claimedWrite` sets READ COMMITTED, because the last check depends on it.
- **The claim argument is required**, so a later caller cannot leave it out by mistake. Tests that use rows only as data write them through a helper.
- **An opponent call's answer is stored even after the claim is lost.** Its row is its own claim, the call is never sent again, and refusing the answer would lose it.
- **Statements have no time limit.** A limit could fail a slow first run that works today.

## Deviations

- The opponent read (`lib/collector-opponent.ts`) changed because its new tag claims are writes of the run. Its calls, quota and status rules did not change.
- Sample rows do not check the claim, because a sample cannot be taken over. A sample's close does.
- The new tests are in two new files and the Postgres helper, because the existing test files would pass the 400-line limit.

## Verified

Unless this section says otherwise, every result is from the final code, fd00f192. The only later commit changes this file. All data is invented. Postgres is local, version 18.7, with the real Neon driver through the local bridge. Runs that load can affect ran alone on the machine's shared queues.

- **The fault, on the code before the fix (42b8fb66):** a write took its lock 85 s after the claim, paused 57 s before its last check, then never sent its commit. A takeover had to wait until 207.0 s. With the lock at 5 s and a 140 s pause, it waited until 290.0 s. The second review found the same times. **After the fix: 162.0 s and 165.0 s.** With the lock at 148 s and a 19 s pause, it waited until 187.0 s. These claims were made that old, so that each case did not have to run for minutes. The pauses before the commit were real.
- **Tests that need Postgres: 17 in two files, all passed, none skipped.** `lib/claimed-writes-postgres.test.ts` has the 14 older tests. `lib/claimed-writes-postgres-pauses.test.ts` is new and has three:
  - Two takeovers of one running row wait for the same write, and only one wins.
  - One write pauses twice, before its last check and before its commit. The test makes the limits 10 times shorter in the driver's statements. It checks that the two statements after the lock are the last check and the commit, that the lock is granted, that all 9 limit values were shortened, how long the lock is held, and both results (refused with no rows, and saved).
  - The lock sets the limit again, so a pause before the last check does not get the time that slow work already used.

  Run both files as their header says, with `lib/claimed-writes-postgres`. They use the same database at the same time, so each event has a random time, and each test counts only the waiting takeovers of its own snapshot. Before that, the two files could affect each other. **CI does not run them yet:** #961 part 1 adds that.
- **Tests that need no Postgres:** `lib/repo/claim.test.ts` (1 test, new: the first of two takeovers that read the same row wins, on PGlite and the in-memory repo), `lib/claimed-writes.test.ts` (19), `app/api/tick/route.test.ts` (16) and `lib/event-list.test.ts` (12). All passed.
- **40 deliberate breaks.** Each ran twice, once with and once without Postgres, and every file was restored and its SHA-256 checked. **39 were caught.** The Postgres tests caught 31, 25 of them only there. The other tests caught 14, 8 of them only there. So CI does not catch those 25 until #961 part 1. One of them is this fix: without it, the lock was held for 10.0 s, over the test's 8.5 s maximum. Two more: a last check that sets 150 s, and a lock that does not set the limit again. A takeover that ignores the old `started_at` is caught with and without Postgres. **The one not caught** is in the test helper, not in the code: it drops the isolation option. Local Postgres already uses READ COMMITTED, so nothing changes. The code without its isolation level is caught.
- **Stalls, with the real `executeSnapshot`.** These replace the first version's results. That version's script looked for `commit` anywhere in a statement, so it also matched `begin isolation level read committed` and could stop the wrong statement. The new one looks for the whole word. Each time, it also checks that the stopped transaction wrote a row and its members, and on the fix that its shared lock was granted. All 12 runs passed those checks.

  | Case                                    | dev (0a06690e)              | 896fd426                            | This fix                    |
  | --------------------------------------- | --------------------------- | ----------------------------------- | --------------------------- |
  | `COMMIT` 22 s late                      | `complete`, 20 rows, 22.6 s | 500, `failed`, 19 rows, 20.6 s      | `complete`, 20 rows, 22.6 s |
  | `COMMIT` silent from about 94 s         | `partial`, 19 rows, 100.1 s | `partial`, 19 rows, 114.1 s         | `partial`, 19 rows, 100.1 s |
  | `COMMIT` silent from about 98.6 s       | `partial`, 19 rows, 100.0 s | `partial`, 19 rows, 118.6 s, message cut | `partial`, 19 rows, 100.0 s |
  | `COMMIT` silent from about 99.6 s       | `partial`, 14 rows, 100.1 s | `partial`, 14 rows, 119.6 s, message cut | `partial`, 14 rows, 100.0 s |

  Each run sent two posts. In the three silent cases, the pool's own close hangs on all three versions. To reach 94 to 99.6 s, the script moves the app's clock forward; the time after that is real. The database's clock is not moved, so on the fix the idle limit in these runs is close to 150 s, not the 50 to 56 s it would be for a claim of that age. Neither ends the write before the run closes at 100 s.
- **A close whose answer is lost:** on 896fd426 and the fix, the row is `complete` with 20 rows, the answer is 500 and no message is sent. On dev, the row becomes `failed`, still with its 20 rows, and two messages are sent.
- **A real claimed write whose connection is cut at its `COMMIT`:** on all three versions, the write was refused and 0 rows were stored. No lock was left, the next query worked and the pool closed. The row and its members had been sent, and on the fix the lock was granted. Only dev had uncaught errors (2).
- **Late finishes:** 10 late writes (5 while the newer run reads, 5 after it closes) were refused and changed nothing. In three cases where the newer run crashes or is killed, its claim was kept. When an old-version run closes late, it behaves as D43 says: it can put its finish on the newer run's claim.
- **Races:** in 180 stress rounds (60 takeovers, 120 normal closes) and 450 mixed rounds, there were no wrong rows, and a close and a takeover never both won. The mixed rounds also had no hangs or uncaught errors (the stress rounds do not count those). They delete events, so some writes fail with a foreign key error, as they should. Separately, 60 rounds of frame writes had deadlocks (`40P01`) at about the same rate on dev (94) and the fix (92).
- **Network trips**, counted by the test bridge, `BEGIN` and `COMMIT` included (20 alliances of 100 members, 15 opponents in the KvK, 1 s per upstream answer). The last-check fix adds none: 336 and 329 are the same as before it.

  | Run                  | dev (0a06690e) | This fix  |
  | -------------------- | -------------- | --------- |
  | KvK Start / End      | 196 / 194      | 336 / 329 |
  | KvK sample           | 58             | 58        |
  | Window 1 Start / End | 149 / 143      | 214 / 203 |
  | Window 2 Start / End | 142 / 147      | 202 / 207 |

- **Run time in seconds** (`durationMs`), with 5 / 50 / 200 ms per trip, run once each at a load average of about 2 to 6:

  | Run            | dev (0a06690e)     | This fix           |
  | -------------- | ------------------ | ------------------ |
  | KvK Start      | 9.6 / 12.5 / 21.0  | 9.9 / 14.8 / 29.5  |
  | KvK End        | 9.6 / 12.4 / 20.5  | 9.9 / 14.4 / 27.9  |
  | KvK sample     | 5.2 / 6.3 / 9.4    | 5.2 / 6.3 / 9.6    |
  | Window 1 Start | 5.5 / 7.6 / 14.0   | 5.6 / 8.8 / 18.3   |
  | Window 1 End   | 5.5 / 7.5 / 13.5   | 5.6 / 8.4 / 16.9   |
  | Window 2 Start | 5.5 / 7.5 / 13.5   | 5.6 / 8.4 / 16.8   |
  | Window 2 End   | 5.5 / 7.5 / 13.5   | 5.6 / 8.4 / 16.8   |

  Every run was `complete`, and all 15 opponents were read. At 200 ms, the slowest Start or End took 29.5 s of the 100 s deadline, and 31.6 s with messages. Its sample took 9.6 s of 25 s. These are local times, not production times.
- **Full checks:** related tests: 1,679 passed and 17 skipped. `pnpm check` passed: 2,548 tests passed and 21 were skipped. Those 21 are the 17 Postgres tests, which passed in their own run, and 4 in two files that always need a setting: the screenshot OCR tests and the live `/v1` test, which was not run. Full e2e on a production build, phone and wide: 128 passed and 11 skipped. Each skipped test runs on only one of the two projects and passed there. `public.spec.ts:140` passed on both. WebKit was not run. The first queued copies of `pnpm check` and e2e were stopped before they started, because their time limits were too close. They were queued again and are the results above.
- **Part 1's test changed on purpose** (`lib/event-list.test.ts`): a Start that was taken over used to get the event's list. It is now refused, so the test checks the refusal and that it never gets a list. A new test keeps the rule that a Start reads the list its update returns, also when another writer set it. D133 has a dated note.
- **Not tested:** Neon, its pooler, its network and production. One read-only query by the coordinator found `read committed`, a 5 min idle limit and no statement limit on Postgres 18.7, but could not confirm that it used the app's pooled connection or role. No test freezes a whole server process: the tests hold or drop the client's messages instead. The comparison of a first run on dev and 896fd426 was not run again on the fix.

## Open issues

- **Known limits (D43):** the HTTP response can still hang after a stuck commit, as on dev. A run can reach its deadline sooner, because it makes more network trips. Close to the deadline, fewer opponents can be read: the second review measured 8 instead of 15 (200 ms per trip, 73 s already used) and 4 instead of 8 (50 ms, 86 s used). That review found no trip that is safe to remove.
- **How long a takeover can wait (D43):** with matching clocks, a write that gets the lock by 130 s can hold it until about 170 s. If it gets the lock at 150 s, it can hold it until about 190 s. Different clocks can make this longer. Time inside a statement and network delay are not part of these limits. A re-run that waits for this lock uses part of its 100 s; one test waited 49 s.
- **A forced or `stale=1` re-run can delete saved rows and then read nothing, if it waits 100 s or more for the lock.** Its 100 s count from its claim, before the wait, and it deletes the rows after the wait. A test of the real `executeSnapshot` on Postgres, with this fix and #970 (05eb0d39) but not the block, moved the app's clock 101 s during a short real wait. Both kinds of run lost all 20 rows, also in an event with one window. A 49 s wait read all 20 again. This change adds that wait. The final review then made a wait of 108 s in real time with a broken connection that Postgres kept open: 20 saved rows, then 0. The guard for this is on `fix/951-wait-guard` (docs/handoff/fix-951-wait-guard.md, D43 amendment 2026-11-29).
- A pause longer than the idle limit loses that write, and a run that still holds its claim can close as `failed` (D43).
- The old version's writes check nothing. The release and rollback steps in D43 say who must wait and for how long. First runs must still run.
- The message missing after a close saves but its answer is lost, the response that hangs after a failed `BEGIN`, and the error hidden by a failed `ROLLBACK` are in #961, and this change does not fix them.
- The frame write deadlocks above are also on dev. Not changed here.
- If a run hits another database error after losing its claim, for example because the newer run already stored the same alliance, it can answer 500 `run_failed` instead of 409. It still stores and sends nothing.
- A run that closed its snapshot normally can still be sending its Discord messages when someone runs that snapshot again.
- The daily read has its own claim and the same 150 s rule. It is not covered here.
- `run_logs` lines are not tied to the claim, so a late run's lines can appear on the newer run's page.
- This part does not change what a re-run deletes or hides. That is part 3, and it is not approved.

## Next

1. A reviewer checks only the last-check fix, its tests and the changed text.
2. #961 part 1, on its own branch, makes CI run both Postgres files. Its other three items stay open.
3. The Origin of Chaos PR (#970) changes some of the same lines of the claim. Combine both and test them together.

What was missing from the task prompt? The first prompt did not say that a server-side limit on a frozen transaction can crash the process, because `openDb` listened only for errors on idle connections. It also did not say that a write can pause more than once, so each limit must be set again before the next pause.

PR: (added by the orchestrator)
