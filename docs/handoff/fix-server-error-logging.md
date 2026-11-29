# fix: a failed query's error holds fixed and checked values only

Size S: it restores what CLAUDE.md's privacy rules already ask for. It adds no dependency, migration, setting, query to the database or upstream call. Analytics plan: one dated line under "Changed", because the message of a failed query's `$exception` changes; no event or property changes.

## Built

- **`lib/query-errors.ts`.** A failed Drizzle query throws a `QueryError`. It says the operation, our tables, the checked code and whether the database was unreachable, and it has its own stack. It keeps nothing else from the query or the driver (D115, amendment of 2026-11-29). `lib/db.ts` and the test database load it.
- **`lib/public-cache.ts` and `lib/event-cache.ts`.** The error thrown when a read is not kept holds no value. The read keeps the value beside the error, and the view still gets it as before.
- **`/players?q=`** is not a shared read any more. Each view searches through the request's Pool. A shared key holds only ids, days and fixed names (D143, amendment of 2026-11-29).
- **Tests.**
  - `lib/query-errors.test.ts` covers builder, insert, raw, relational and prepared queries, and a nested transaction. It also covers wrapped errors, the production driver with its network calls replaced, driver fields that are unsafe or throw, every table in the schema files, and loading the module twice.
  - `lib/public-cache.test.ts` covers the error of both caches, and that their views still get their rows.
  - `lib/app-errors.test.ts` now makes Drizzle's own error directly, so it still tests the redactor. `lib/private/discord-interaction.test.ts` expects the new message.

## Decisions

- **Where the error is replaced.** Drizzle 0.45.4 creates a query error in one method, `PgPreparedQuery.queryWithCache`, which both our drivers use. Changing only the driver's error is not enough, because Drizzle makes its own error after it. Drizzle's logger and cache options do not create that error. Page and route wrappers do not cover every caller. Patching the package would need a new patch for each upgrade. Replacing the global `console` would change every log line, and would miss other ways of printing.
- **No stop at startup.** If the internal method changes, the app still starts, but errors go back to Drizzle's own. `lib/query-errors.test.ts` fails first. It runs in `check`, on every release and on every PR that changes code or a dependency. `drizzle-orm` has an exact version, and the lockfile is frozen in CI.
- **Table names come from our schema.** `lib/schema.ts` does not export every table, so `lib/query-errors.ts` reads every schema file. A new schema file must be added there, and a test fails if one is missing.
- **`name` is still "Error"**, as it was before. `code` is now on the error itself, where code that reads it already looks first. `databaseDown` is worked out from the driver's error before it is dropped.
- **No decision number.** The rule is not new. D115 and D143 have dated amendments.

## Deviations

- None.

## Verified

- **What reads database errors.** `databaseDown`, `codeOnly`, the two `23505` checks (`lib/repo/player-links.ts` and `lib/repo/trash.ts`), `DataUnavailableError`, `describe`, `appErrorDetail` and `push`. Before the two changed tests were updated, a run of the tests that cover most of them had 194 tests. Only those two failed, because they expected Drizzle's old text.
- **Breaking the rules on purpose.** 19 breaks of the new rules were all caught. Each file was restored, and its SHA-256 matched.
- **With #959 (`c8302634`).** A throwaway merge had no conflict. Its 17 Postgres tests passed (2 connections, the real driver), and so did 91 other tests.
- **Production builds, search cost, `pnpm check` and full e2e** are reported in the PR, with the commit each one ran on.

## Open issues

- **This covers failed queries and the two caches' own error.** Other errors can still hold text. Issue 979 covers them.
- **Errors outside a query** (for example, when a transaction cannot open a connection) are still the driver's own.
- **A rollback to a version before this one brings the old behaviour back.** Prefer fixing forward.
- **Postgres messages are no longer in `app_errors` or PostHog for a failed query.** The operation, tables, code and stack are. Nothing changes rows that are already stored.
- **The first failure after the release can appear as a new PostHog issue**, because its message is new.

## Next

- Issue 979 (errors that keep enough detail to be debugged), then issue 978.
- After an upgrade of `drizzle-orm` or Next, check that `lib/query-errors.test.ts` still covers the query forms the app uses.

What was missing from the task prompt? `main` does not have the `databaseDown` flag that the fix uses, so one patch does not fit both branches.

PR: (added by the orchestrator)
