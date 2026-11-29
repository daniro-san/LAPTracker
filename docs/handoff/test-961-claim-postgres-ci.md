# test/961-claim-postgres-ci

Part of #961 (item 1 only). Built on `fix/951-wait-guard` at `b45e24c3`; it is to be rebased on `dev` after that branch merges.

## Built

- A step named "Postgres tests" in `.github/workflows/e2e.yml`. It runs right before `pnpm test:e2e`, under the same condition, in the same job and against the same Postgres service container. It adds no service, action, package, secret or permission.
  1. It finds the files with `git ls-files '*-postgres*.test.ts'` and fails if there are fewer than `POSTGRES_TEST_FILES` (2).
  2. It fails if a `*.test.ts` file that reads `CLAIM_TEST_DATABASE_URL` has a name that does not match the pattern, so a renamed file cannot drop out.
  3. It drops and creates its own database, `claim_test`, migrates it with `db-local.mjs migrate`, and starts the bridge on port 54378. An exit trap stops the bridge, also after a failure.
  4. It runs Vitest on exactly the files it found, with the preload, and writes a JSON report.
  5. It fails if any test fails. It also fails if any found file is missing from the report, has no tests, or has a test that is not `passed` (skipped, todo or pending).
- CONTRIBUTING.md: the CI line names the step.

## Decisions

- No list of test names and no exact test count. The file pattern and a minimum file count catch a deleted file. The per-test status check catches a skipped test or a missing setting (the tests skip themselves when they get no local URL).
- The step runs in the e2e job, not a new job. It reuses the job's service container and install, so it adds only its own run time.
- Every command has a time limit: 30 s for psql, 60 s for the migrations, 5 s for each bridge check, 240 s for the tests and 300 s for the bridge. The step itself is limited to 6 minutes.

## Deviations

- The old agent's draft (commit `5be62908`, kept locally as `backup/961-old-5be62908`) used an exact count (`CLAIM_TESTS: 17`). This version replaces it with the file pattern and the per-test check, as the task asked.

## Verified

- `actionlint` passes on `e2e.yml`.
- The step was run locally as Actions runs it: the `run` and `env` were taken from the YAML and run with `bash --noprofile --norc -eo pipefail`, on a local Postgres 18.7 (CI uses 18.6). Only the Postgres port was changed.
  - Pass: 19 of 19 tests in 2 files, exit 0, in 55 s (Vitest took 51 s). The load average was 25 at the start and 9 at the end. The bridge port was closed afterwards.
  - One test changed to `it.skip`: Vitest exits 0, and the step fails with exit 1 and names the file.
  - The pauses file removed (`git rm`): "Found 1 … expected at least 2", exit 1.
  - Database unreachable (nothing on the port): psql "Connection refused", exit 2.
  - The test file was restored and its hash checked after each case.
- `pnpm check` passes on the final tree. Prettier passes on the three changed files, and `vitest related` finds no tests for them.

## Open issues

- Not yet run in GitHub Actions. The CI time and GNU `timeout` there are measured only after the push.
- A PR that changes only `vitest.config.ts` or `vitest.global-setup.ts` does not run the e2e job: those files are not in its path rule, which this change keeps as it was.
- Items 2–4 of #961 stay open.

## Next

1. After `fix/951-wait-guard` merges, rebase on `dev` and run the step again.
2. After the push, read the step's time in the e2e run.
3. Items 2–4 of #961.

What was missing from the task prompt? Nothing that blocked the work. It did not say how `POSTGRES_TEST_FILES` should be kept current; the step's comment says to raise it in the PR that adds a file.

PR: (added by the orchestrator)
