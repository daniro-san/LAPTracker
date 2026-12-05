# fix/late-run-real-clock — a forced re-run's late limits on the app clock

## Built

- `lib/repo/claim.ts`: `guardedTakeoverLock(snapshotId, claimedAt, limits)` checks `<claimedAt> + (clock_timestamp() - statement_timestamp()) <= <lateAfter>` and `… < <closesAt>`. Before, it compared the database's `clock_timestamp()` with those limits directly. `claimedAt` is the claim's `started_at`, from `ctx.now`. The database still measures only the wait, and the 40 s wait check is unchanged.
- `lib/repo/snapshots.ts`: `startSnapshot` passes its `startedAt` to `guardedTakeoverLock`.
- `lib/late-run-limit.test.ts`: one regression test, run twice. It fakes `Date` with `vi.setSystemTime`, which PGlite's clock follows. One run sets 2026-12-05 03:00 UTC, which is past window 1's Start limit. The other sets 2026-01-01, far from the event. In both, a forced re-run of window 1's Start at exactly 45:00 completes.
- `docs/decisions/D43-…`: a dated amendment (2026-12-05) with the new SQL, the production effect, and a note that `idleLimit` keeps the database's clock.
- `docs/decisions/D160-event-windows.md`: a dated amendment (2026-12-05). Its 2026-11-29c amendment said the recheck runs "on the database's clock".

## Decisions

- **Root cause:** `lib/repo/claim.ts:71-73` on dev at `06afa2c8` compared the database's `clock_timestamp()` with `lateAfter` and `closesAt`, which come from this server's clock. In tests, PGlite's clock is the real time and the app clock is pinned to 2026-12-05. From 03:00 UTC that day, the real time was past window 1's Start limit (02:45), so the statement claimed nothing. `refusedClaim` then compared the injected clock with the same limits, found the run not late, and labelled the refusal `waited`. The press answered 409 `snapshot_waited_too_long`.
- **The claim's time is `started_at`, not a separate `now`.** `started_at` is `ctx.now()`, except when an earlier claim's `started_at` is later. Then it is that time plus 1 ms, which needs two servers' clocks to disagree. This keeps the repo signature unchanged.
- **Production effect:** none beyond the app–Neon clock difference, which is milliseconds. Both clocks are real in production. The old check could, within that difference of a limit, refuse a run that the app's earlier checks allowed, and label it `snapshot_waited_too_long` instead of `retry_too_late`/`window_closed`. It could also let one through after the limit. Only forced and `stale=1` re-runs in events with two or more windows used this check.

## Deviations

- None.

## Verified

- The 409 code of the failing tests, printed: `{"ok":false,"status":409,"code":"snapshot_waited_too_long","snapshotId":null}`, in all 3 failing tests.
- Before the fix, on dev at 2026-12-05 03:16 UTC, `lib/late-run-limit.test.ts` failed 3 of 57 tests. After the fix, 57 of 57 pass.
- The whole file was run with `Date` faked in `beforeAll`, a temporary edit that was then restored by hash. At 2026-12-05T03:00Z, 59 of 59 passed. At 2027-06-01T12:00Z, 59 of 59 passed.
- Deliberate break: `<claimedAt> + wait` was put back to `clock_timestamp()`. The new test failed in the 03:00 case and passed in the January case. The file was restored and its MD5 checked.
- `pnpm vitest related --run lib/repo/claim.ts lib/repo/snapshots.ts lib/late-run-limit.test.ts` (through heavy.sh): exit 0, with 2,854 tests passed and 23 skipped in 376 files. The 3 skipped files are the Postgres files.
- The Postgres files ran on a local Postgres 18 with the bridge, as CI runs them: `claimed-writes-postgres-pauses`, `claimed-writes-postgres` and `collector-opponent-postgres`. Exit 0, 23 of 23 passed, none skipped. These include the real-wait tests "gets the lock after its 45-minute limit" and "once window 2's Start is due". The cluster and bridge were stopped by PID.
- `pnpm check` (through heavy.sh, on `03a78d7c`): exit 0, with 4,078 tests passed and 27 skipped in 594 files (5 skipped).

## Open issues

- `idleLimit` (`lib/repo/claim.ts:33`) subtracts the app-clock `started_at` from the database's `clock_timestamp()`. D43 chose this on purpose: a frozen process's clock may stop. It only sets a timeout, kept between 20 s and 150 s, and it decides no refusal. It is unchanged.
- `events.created_at` and the workspace `created_at` use `defaultNow()` (database clock). Nothing on the run, tick or claim path reads them.
- No other real-clock reads on the decision path: `lib/run*.ts`, `lib/tick*.ts`, `lib/collector*.ts`, `lib/repo/*.ts`, `lib/auth.ts` (rate limit) and `app/api/snapshot` all read `ctx.now`/`deps.now`. Only `lib/app-context.ts:67` (`now: () => new Date()`) reads `Date`, and that is the production clock.

## Next

- None needed. A test that forces a re-run on an injected clock no longer depends on the real date. The workaround noted in `docs/handoff/fix-951-ooc-windows.md` (`window-one-end-limit.test.ts` starts its clock at the real time) can stay. It could now use a fixed date. That is optional.

What was missing from the task prompt? Nothing. The guess "SQL `now()`" was right in kind: the call was `clock_timestamp()`.

PR: (added by the orchestrator)
