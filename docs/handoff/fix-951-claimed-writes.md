# fix/951-claimed-writes

Part 2 of #951, based on `origin/dev` 0a06690e, which has part 1 (#955). It needs part 1, because setting the event's first list is one of the writes it checks. It does not include the temporary re-run block.

## Built

- `lib/repo/claim.ts`: `RunClaim` (the snapshot's id and `started_at`), `claimedWrite` and `ClaimLostError`. `claimedWrite` checks the claim, does the write, then locks the row and checks the claim again just before the commit. A lost claim rolls everything back.
- It covers the event's first list, the rows a re-run deletes, each Start or End row with its members and frames, and each new opponent tag (before its call is sent). `finishSnapshot` checks the claim and `running` in one statement. The in-memory repo checks the same claims.
- Each new claim's `started_at` is later than the one it replaces, even when that server's clock is behind.
- The reads' deadline counts from the claim. A run that wakes after it, before its reads, makes no upstream call.
- A run that lost its claim answers 409 `snapshot_taken_over` (a tick: 204), writes one `run.claim_lost` line, sends no message and leaves the newer run's row alone.
- The server ends a claimed write whose client freezes between two statements after 20 s. `lib/db.ts` now listens for errors on connections in use. No migration.

## Decisions

- D43, amendment 2026-11-28 (orchestrator): the invariants `run.claimed-writes-only` and `run.reads-end-by-deadline`, the limits for each path, and the release and rollback steps. The owner's 150 s lock stays. Its old reason (120 s on both routes) was out of date, because `/api/tick` has 300 s.
- **The lock comes last, not first.** With the lock first, a slow write would block the run's own close at its deadline. A test on two connections covers this.
- **The claim argument is required**, so a later caller cannot leave it out by mistake. Tests that use rows only as data now write them through a helper.
- **An opponent call's answer is stored even after the claim is lost.** Its row is its own claim, the call is never sent again, and refusing the answer would lose it.
- **Statements have no time limit.** A limit could fail a slow first run that works today.

## Deviations

- The opponent read (`lib/collector-opponent.ts`) changed because its new tag claims are writes of the run. Its calls, quota and status rules did not change.
- Sample rows do not check the claim, because a sample cannot be taken over. A sample's close does.

## Verified

- `lib/claimed-writes.test.ts`, 18 tests with the real collector on PGlite, and several on the in-memory repo too. They cover: each kind of claimed write after a takeover; the list, the row write, the close and both deletes hanging past a takeover; waking after the deadline, at two places; `executeSnapshot` after a takeover; a real crash with a takeover before the crash handler closes the row; a close whose answer was lost; clocks that are behind; opponent tags; and a property test on the in-memory repo (200 runs in random order). Removing every claim check in `claimedWrite` made 10 of the first 16 tests fail. The tests cannot run against the old code itself, because its functions take no claim.
- `lib/claimed-writes-postgres.test.ts`, 7 tests on real Postgres 18 with the Neon driver and two connections (different backend ids): a takeover during a write; a takeover between the last check and the commit; a slow write and the run's own close; a frozen client (cut off after about 20 s, nothing stored, no uncaught exception, the pool still works); 100 races between a write and a takeover, which ended both ways; 50 races between a close and a takeover; and the event's list. The file runs only when `CLAIM_TEST_DATABASE_URL` names a local database, so CI skips it. It deletes the rows it adds. How to run it is at the top of the file.
- Before the fix, a separate Postgres test showed that when the server ended an idle transaction, the client's error became an uncaught exception.
- **Deliberate breaks, then restored:** 16 in all. 13 were caught the first time: 4 only by the Postgres tests (no last check, no lock on that check, no limit on a frozen client, no listener on connections in use), 6 only by the PGlite and in-memory tests, and 3 by both. That run used the first 16 unit tests. The other 3 were not caught at first: the close not checking `running`, the deadline counting from after the claim, and a crash after a lost claim. The tests were added or fixed, and each break was then caught.
- **First run, `origin/dev` against this branch** (Start, sample and End, 20 alliances of 100 members, PGlite, five cases: all good, one stale, one 503, one 429, one 500): stored data, outcomes, calls and their order, messages and logs are the same. Statements go from 259 to 341 when all is good: two small ones for each of the 41 claimed writes (the list and 40 rows). Samples add none. A Start of 20 alliances adds 42, an End 40.
- **Time:** inconclusive. The median of 7 rounds was 619 ms and 315 ms for this branch, and 477 ms and 342 ms for `origin/dev`, at a load average of 13 to 17. The order was new, old, old, new, and the times fell as the rounds went on. This is not production timing. On Neon, each extra statement adds one network round trip, which was not measured.
- **Part 1's test changed on purpose** (`lib/event-list.test.ts`): a Start that was taken over used to get the event's list. It is now refused, so the test checks the refusal and that it never gets a list. A new test keeps the rule that a Start reads the list its update returns, also when another writer set it. D133 has a dated note. The first related run and the first `pnpm check` both failed on this one test before it was updated.
- Related tests and `pnpm check`: the results are in the agent's report.

## Open issues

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
