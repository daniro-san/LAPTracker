# test/961-postgres-ci — issue 961 follow-ups, and the Postgres tests' bridge port

Part of #961. Date: 2026-12-04.

## Built

- **Item 1 (Postgres tests in CI):** already done on origin/dev (#987, the "Postgres tests" step in `.github/workflows/e2e.yml`). This branch fixes that step's flake. The bridge listened on a fixed `127.0.0.1:54378`. That port is inside Linux's range for outgoing ports (32768–60999), and run 47258764960 attempt 1 failed with `listen EADDRINUSE 127.0.0.1:54378` right after the migrations. The bridge (`scripts/db-local-bridge.mjs`) now accepts `DB_LOCAL_BRIDGE_PORT=0` and prints the port it got. The step starts it on port 0 and reads that port from the bridge's first line, in the readiness loop it already had. If the bridge does not start, the step prints the bridge's log.
- **Item 2 (a stored close whose answer was lost sends no message):** `close` in `lib/collector.ts`. When `finishSnapshot` fails with anything other than `ClaimLostError`, the collector asks `closedBy(claim)` (new, `lib/repo/snapshots.ts`, and in the memory repo). It checks that the row is closed and still has this run's `started_at`. If so, the run carries on with the summary it just stored: it answers ok, sends its messages once and logs `snapshot.close_answer_lost`. A row that was taken over, or a check that fails, keeps the close's own error, so the run ends as before.
- **Items 3 and 4 (a failed `begin` hangs `close()`; a failed `rollback` hides the first error):** one fix, because both come from Drizzle 0.45.4's `NeonSession.transaction`. `lib/db.ts` replaces it for Pool sessions, once (a `Symbol.for` guard, as in `lib/query-errors.ts`). Everything after `pool.connect()` is inside the `try`, so the client is always released. A client whose `begin` or `rollback` failed is released with `true` (destroyed); after a commit or an ordinary rollback it is released with `false` (back to the Pool). The first error is thrown.
- Tests: `lib/run-lost-close.test.ts` (item 2: the lost answer; and a takeover before the check, which sends nothing) and `lib/db.test.ts` (item 3; item 4; a healthy client goes back after a commit and an ordinary rollback; drizzle-orm pinned at 0.45.4, so an upgrade has to revisit the replacement).

## Decisions

- Item 2 is handled in the collector, not in `finaliseCrashed` (`lib/run.ts`). The collector still has the exact summary it stored (status, stale and failed lists), so nothing has to be rebuilt from the database.
- Items 3 and 4 replace Drizzle's transaction instead of adding a time limit to `close()`. A time limit would leave the client lent out and would not fix item 4. It follows the pattern of `lib/query-errors.ts`, which replaces a Drizzle method once. No pnpm patch and no new dependency.
- A failed `rollback` alone is not treated as an outage (the issue's warning). The first error decides, as it already does through `QueryError.databaseDown`.

## Deviations

- The item 2 test is in its own file. Adding it to `lib/claimed-writes.test.ts` took that file past the 400-line lint limit.

## Verified

- Each new test fails with one deliberate break, and each file was restored to its hash afterwards:
  - collector without the `closedBy` check: 500 instead of ok;
  - `begin` outside the `try`: the client is never released;
  - the `rollback` error rethrown: `QueryError` instead of `ClaimLostError`.
  - (review fixes) `release(true)` on every path: the healthy-client test fails;
  - (review fixes) the pinned version set to 0.45.5: the pin test fails;
  - (review fixes) `closedBy` matching only the id, not `started_at`: the takeover test gets ok instead of 500 and would send messages.
- Real driver, local Postgres 18.7, bridge on a free port: a `begin` Postgres refuses (`42601`), then `close()`. With origin/dev's `lib/db.ts`, `close()` was still waiting after 3 s. With this branch, it closed in 0 ms.
- The "Postgres tests" step, extracted from the workflow and run with `bash -eo pipefail` against my own cluster (`--auth=password`), with another process holding 127.0.0.1:54378:
  - origin/dev's step: `EADDRINUSE 127.0.0.1:54378`, "The bridge did not start", exit 1;
  - this branch's step: "23 of 23 tests passed, in 3 files", exit 0, 62 s locally.
- `pnpm check` through heavy.sh on 447fa347 (all code changes): exit 0; 574 test files passed, 5 skipped; 3,930 tests passed, 27 skipped.
- After the review fixes, on 01e7b720, through heavy.sh: `pnpm vitest related --run lib/db.ts lib/db.test.ts lib/run-lost-close.test.ts` exit 0 (its two runs: 1,623 and 2,942 tests passed); `pnpm check` exit 0, 574 test files passed, 5 skipped; 3,933 tests passed, 27 skipped.
- **CI time:** the Postgres step is unchanged in length. It took 58–61 s in today's e2e runs, and the change adds no step or wait. The new unit tests add about 2 s to `pnpm check`.

## Open issues

- `e2e/env.ts` uses fixed ports too (bridge 54377, app 3477, 3478, stub 3479). 54377 is in the same outgoing-port range and could fail the same way. Not changed here (outside this task).
- `pnpm vitest related` on the changed repo files hit a 120 s timeout once in `lib/queries/kills.test.ts` (a property test) while the machine was busy. That file is unrelated to this change, and it passed in the full `pnpm check`.
- The Drizzle replacement depends on Drizzle internals (`client`, `dialect`, `schema`, `options` and `getTransactionConfigSQL`). `lib/db.test.ts` fails if they change, and its pin test fails on any version other than 0.45.4. A later Drizzle version may fix both faults, and then the replacement can go.

## Next

- Follow-up: give the e2e bridge (`E2E_BRIDGE_PORT`, 54377) a free port the same way, or a port below 32768.
- On the first upgrade of drizzle-orm, check whether `NeonSession.transaction` still runs `begin` outside its `try`. If it no longer does, remove the replacement in `lib/db.ts`.

What was missing from the task prompt? Nothing blocking. The issue's item 1 had already shipped (#987), and the EADDRINUSE flake was the only part of it still open.

Docs corrected or added: D43 amendment of 2026-12-04 (append-only). No stale text found in it.

PR: (added by the orchestrator)
