# fix/951-claimed-writes

Part 2 of #951, based on `origin/dev` 0a06690e, which has part 1 (#955). It needs part 1, because setting the event's first list is one of the writes it checks. It does not include the temporary re-run block.

## Built

- `lib/repo/claim.ts`: `RunClaim` (the snapshot's id and `started_at`), `claimedWrite` and `ClaimLostError`. `claimedWrite` checks the claim, does the write, takes the snapshot's shared advisory lock, then checks the claim again in a separate statement just before the commit. A lost claim rolls everything back. A takeover or a re-run takes the same lock exclusively, in its one statement (`takeoverLock`). The run's own close takes no advisory lock.
- It covers the event's first list, the rows a re-run deletes, each Start or End row with its members and frames, and each new opponent tag (before its call is sent). `finishSnapshot` checks the claim and `running` in one statement. The in-memory repo checks the same claims.
- Each new claim's `started_at` is later than the one it replaces, even when that server's clock is behind.
- The reads' deadline counts from the claim. A run that wakes after it, before its reads, makes no `/v1` call. A first Start with no tracked set can still read the ranks board to make its list.
- A run that lost its claim answers 409 `snapshot_taken_over` (a tick: 204), writes one `run.claim_lost` line, sends no message and leaves the newer run's row alone.
- The server ends a claimed write that sits idle past the time left until 150 s after the claim (at least 20 s, at most 150 s). The limit applies only inside that transaction. `lib/db.ts` now listens for errors on connections in use. No migration.

## Decisions

- D43, amendment 2026-11-28 (orchestrator): the invariants `run.claimed-writes-only` and `run.reads-end-by-deadline`, the limits for each path, and the release and rollback steps. The owner's 150 s lock stays. Its old reason (120 s on both routes) was out of date, because `/api/tick` has 300 s.
- **The lock comes last, and the close takes none.** Review of #959 found two problems in the first version (896fd426). Its fixed 20 s idle limit ended a healthy run whose commit was 22 s late, and its `FOR SHARE` lock let a stalled commit block the run's own close. D43 explains the new lock, its order, its key and why it cannot deadlock.
- **Differences from the reviewer's prototype:** it uses the same locks. The takeover is one statement that commits by itself, so a frozen client cannot keep the exclusive lock. The idle limit has a 150 s maximum and is set again with the lock. `claimedWrite` sets READ COMMITTED, because the last check depends on it. These were built before the coordinator was told; the report says so.
- **The claim argument is required**, so a later caller cannot leave it out by mistake. Tests that use rows only as data now write them through a helper.
- **An opponent call's answer is stored even after the claim is lost.** Its row is its own claim, the call is never sent again, and refusing the answer would lose it.
- **Statements have no time limit.** A limit could fail a slow first run that works today.

## Deviations

- The opponent read (`lib/collector-opponent.ts`) changed because its new tag claims are writes of the run. Its calls, quota and status rules did not change.
- Sample rows do not check the claim, because a sample cannot be taken over. A sample's close does.

## Verified

- `lib/claimed-writes.test.ts`, 19 tests with the real collector on PGlite, and several on the in-memory repo too: each claimed write after a takeover, hanging writes, waking after the deadline, crashes, a lost answer to a close, clocks that are behind, opponent tags, a property test (200 random orders), and "A's finish arrives, then B crashes". `app/api/tick/route.test.ts` now checks that a tick whose run is taken over answers 204 and sends nothing. These need no Postgres server.
- `lib/claimed-writes-postgres.test.ts`, 14 tests on Postgres 18 with the Neon driver (the first 7 are from 896fd426). **These need Postgres**, so CI skips them. The new ones cover: a write that waits for a takeover's lock; a healthy commit that is 22 s late (must-fix 1); a stalled commit and the run's own close, after which a re-run waits for the late row and sees it (must-fix 2); the idle limit's value; the limit being set again; the limit going back to a starting value of 5 min after a commit and after a rollback, on the same backend and in its next transaction; and READ COMMITTED with another session default. How to run the file is at its top.
- **Two test mistakes found and fixed:** the helper that pauses a write dropped the isolation option, so paused tests ran without it. A failed test could also leave a transaction open, which made later tests fail or hang; gates now open when their test ends. The earlier break results affected by this were thrown away, and every break was run again.
- **14 deliberate breaks of the new design, each caught and then restored exactly.** Only Postgres tests caught 12: the fixed 20 s limit; `FOR SHARE`; a close that takes the lock; a takeover with no lock, or with it in an `EXISTS`; a write with no lock; the lock and last check in one statement; the limit not set again, with no maximum, with no minimum, or outliving its transaction; and no isolation level. One (a taken-over tick that is not idle) was caught only by the tick test. The last (a close that does not check its claim) was caught by both. The break that joins the lock and the check also removes the second limit, which explains one of its three failures. The 16 breaks of 896fd426 were not run again.
- **Both stalls, with the real `executeSnapshot`, the Neon driver and Postgres:**

  | Case                          | dev (0a06690e)               | 896fd426                        | This fix                     |
  | ----------------------------- | ---------------------------- | ------------------------------- | ---------------------------- |
  | `COMMIT` 22 s late            | `complete`, 20 rows, 24.0 s  | 500, `failed`, 19 rows, 21.1 s  | `complete`, 20 rows, 22.8 s  |
  | `COMMIT` silent from about 95 s | `partial`, 100.5 s, 2 posts  | 116.1 s, messages cut           | `partial`, 100.3 s, 2 posts  |

  In the second case, the pool's own close hangs on all three. The fix's results are from its exact code.

- **Races and late finishes on the fix:** 60 rounds with 8 alliances of 100 members (25 takeovers, 35 normal closes) had no wrong rows, and a close and a takeover never both won. 10 late writes, while B reads and after it closes, changed nothing. Three cases where B crashes or is killed kept B's claim. The old-version case behaves as D43 says. A close whose answer is lost still leaves the row `complete` with 20 rows, answers 500 and sends no message, the same as 896fd426. For the connection-error cases compared (a cut `BEGIN` or `COMMIT`, a silent network, and the limit's scope), the fix and 896fd426 gave the same results.
- **Network trips**, counted by the test bridge, `BEGIN` and `COMMIT` included: 20 alliances of 100 members, 1 s per upstream answer, invented data. The KvK has 15 opponents, all read at both the Start and the End.

  | Run                                  | dev             | 896fd426        | This fix        |
  | ------------------------------------ | --------------- | --------------- | --------------- |
  | KvK Start / End                      | 196 / 194       | 300 / 294       | 336 / 329       |
  | KvK sample                           | 58              | 58              | 58              |
  | Window 1 Start / End                 | 149 / 143       | 193 / 183       | 214 / 203       |
  | Window 2 Start / End                 | 142 / 147       | 182 / 187       | 202 / 207       |

  Compared with dev, the fix adds 3 trips per row, 5 for the first list and 5 per opponent tag. 896fd426 added 2, 4 and 4. A takeover is still one statement.

- **Run time in seconds** (`durationMs`), with 5 / 50 / 200 ms per trip:

  | Run            | dev                | 896fd426           | This fix           |
  | -------------- | ------------------ | ------------------ | ------------------ |
  | KvK Start      | 10.3 / 13.2 / 21.0 | 9.9 / 13.9 / 27.2  | 9.9 / 14.7 / 29.2  |
  | KvK End        | 10.0 / 12.3 / 20.3 | 9.8 / 13.5 / 26.6  | 9.9 / 14.3 / 27.7  |
  | KvK sample     | 5.4 / 6.4 / 9.4    | 5.2 / 6.2 / 9.6    | 5.3 / 6.2 / 9.6    |
  | Window 1 Start | 6.1 / 7.5 / 13.7   | 5.6 / 8.2 / 16.9   | 5.7 / 8.6 / 18.2   |
  | Window 1 End   | 6.1 / 7.5 / 13.4   | 5.6 / 7.9 / 15.5   | 5.6 / 8.2 / 16.9   |
  | Window 2 Start | 6.1 / 7.5 / 13.3   | 5.5 / 7.8 / 15.6   | 5.5 / 8.2 / 16.7   |
  | Window 2 End   | 5.8 / 7.4 / 13.4   | 5.4 / 7.8 / 15.8   | 5.5 / 8.3 / 16.6   |

  Every run was `complete`. At 200 ms, the fix's slowest Start or End took 29.2 s of the 100 s deadline (70.8 s left), and 32.2 s with messages, out of `/api/snapshot`'s 120 s (87.8 s left) and the tick's 300 s. Its sample took 9.6 s of 25 s (15.4 s left). Each was run once, at a load average of 9 to 24, so differences under about 1 s at 5 ms mean nothing. These are not production times.

- **First run, dev against 896fd426** (not run again on the fix; five cases on PGlite): stored data, outcomes, calls and their order, messages and logs were the same.
- **Not tested:** Neon's pooler, its network and production. One read-only query by the coordinator found `read committed`, a 5 min idle limit and no statement limit on Postgres 18.7, but could not confirm that it used the app's pooled connection or role. The tests use local Postgres without the pooler. No test freezes a whole server process: the tests hold or drop the client's messages instead.
- **Part 1's test changed on purpose** (`lib/event-list.test.ts`): a Start that was taken over used to get the event's list. It is now refused, so the test checks the refusal and that it never gets a list. A new test keeps the rule that a Start reads the list its update returns, also when another writer set it. D133 has a dated note. The first related run and the first `pnpm check` both failed on this one test before it was updated.
- Related tests and `pnpm check` on this fix: the results are in the agent's report.

## Open issues

- A pause longer than the idle limit loses that write, and a run that still holds its claim can close as `failed` (D43).
- Follow-ups the coordinator is opening (not changed here): Postgres tests in CI; the missing message when a close saves but its answer is lost; a response that hangs after a failed `BEGIN`; and the hidden error after a failed `ROLLBACK`. The lost-close result and the connection errors compared are the same as 896fd426.
- The old version's writes check nothing. The release and rollback steps in D43 say who must wait and for how long. First runs must still run.
- If a run hits another database error after losing its claim, for example because the newer run already stored the same alliance, it can answer 500 `run_failed` instead of 409. It still stores and sends nothing.
- A run that closed its snapshot normally can still be sending its Discord messages when someone runs that snapshot again.
- The daily read has its own claim and the same 150 s rule. It is not covered here.
- `run_logs` lines are not tied to the claim, so a late run's lines can appear on the newer run's page.
- This part does not change what a re-run deletes or hides. That is part 3.

## Next

1. The Origin of Chaos PR (2026-12-05): late runs, window 2's recovery, and a window 1 Start that never set the list.
2. The block's D62 note and "Record again" text, then the block tested with parts 1 and 2. The block and this part change some of the same lines of the claim and the tick, so the test includes resolving those conflicts.
3. Part 3, with migration 0098.

What was missing from the task prompt? It did not say that a server-side limit on a frozen transaction can crash the process, because `openDb` listened only for errors on idle connections.

PR: (added by the orchestrator)
