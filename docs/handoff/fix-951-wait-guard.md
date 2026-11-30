# fix/951-wait-guard

Part of #951. Built on #959 (`fix/951-claimed-writes` at `c8302634`), not on #970. Owner's answer of 2026-11-29: "1 sim 2 sim 3 sim" (D43 amendment 2026-11-29).

## Built

- `lib/repo/claim.ts`: `FORCED_WAIT_MS` (40 000) and `guardedTakeoverLock`, the takeover's condition for forced and `stale=1` re-runs. The exact SQL (the limit is a bound parameter, so the tests can shorten it in the driver):

  ```sql
  case when (select pg_advisory_xact_lock(951::int, $id::int)) is not null
    then clock_timestamp() - statement_timestamp() <= $40000::int * interval '1 millisecond'
    else false end
  ```

- `lib/repo/snapshots.ts` `startSnapshot` takes `guarded` (default false) and uses that condition instead of `takeoverLock` when it is true. The repo interface and `lib/run.ts`'s wrapper pass it on. The in-memory repo ignores it (it has no lock).
- `lib/collector-claim.ts`: `guarded` is true only for a re-run (a row exists) with `force` or `stale === true`. When the statement claims nothing, `refusedClaim` does one extra read, only for guarded runs: if the row still has the id, status and `started_at` it read, the run is refused as `waited`; otherwise as `running`, as before.
- `lib/run.ts`: `waited` answers 409 `snapshot_waited_too_long`. /admin (`lib/copy-admin.ts`): "This run waited too long for an earlier one, so it was refused. Nothing changed: the snapshot and its saved rows are as they were. Try again in at least 5 minutes."
- Callers of the result: `/api/snapshot` returns the code through `runResponse`; /admin shows the words through `describe` and asks no follow-up question for it; the tick never sends `force` or `stale=1`, so it never gets this code. Nothing is claimed, so nothing is finalised, logged or invalidated.

## Decisions

- D43 amendment 2026-11-29: the owner's answer quoted, the rule as built, and the note that a broken connection can make a takeover wait more than 100 s.
- The time check is in the takeover's own statement, after the lock, so a refused run changes nothing. A later check would already have set the row to `running`.
- **No check of the time left before the statement is sent.** For guarded runs, only `findSnapshot` runs between the claim's `now` and the statement (`refuseWhileStale` returns early for them), so there is nothing to measure there.

## How #970's limits join

#970's Origin of Chaos limits (45:00 after each window's Start or End is due, 12:15 for window 1's End) go in the same THEN, joined with AND, in `guardedTakeoverLock`:

```ts
sql`case when (select pg_advisory_xact_lock(...)) is not null then clock_timestamp() - statement_timestamp() <= ${FORCED_WAIT_MS}::int * interval '1 millisecond' and ${withinLimits} else false end`
```

`withinLimits` must compare `clock_timestamp()` with due times bound as parameters, computed before the statement from the event's windows. It must not read another table (D43: the takeover's view can be from before its wait). `guardedTakeoverLock` then takes the due times as a second argument. If #970's limit needs its own refusal reason, `refusedClaim` cannot tell the two apart from the row; compare `clock_timestamp()` with the limits there with a second read, or return both checks from the statement.

## Deviations

- The limit is `$1::int * interval '1 millisecond'`, not the literal `interval '40 seconds'`, so the test helper can send it ten times shorter, as it already does for the idle limits.
- The tests are in `lib/claimed-writes-postgres-pauses.test.ts` (new tests) and `app/_ui/admin/outcome.test.ts` (new file: `outcome.tsx` had no test file).

## Verified

All data invented; local Postgres 18 with the real Neon driver through the local bridge.

- Postgres, both claim files on `082a0d9a` plus the tests: 19 passed (17 older, 2 new). The new ones: a forced re-run and a `stale=1` re-run whose lock was held 5 s (limit shortened to 4 s) are refused as `waited`, and the snapshot row and its saved row are deeply equal before and after; a forced re-run that waited 0.5 s claims and drops the rows. An ordinary retry that waited 5 s claims and keeps its row; a first run claims.
- Unit: the /admin words for `snapshot_waited_too_long` say "Nothing changed" and "Try again in at least 5 minutes.", and differ from `snapshot_running`.
- Deliberate breaks, one per rule, each restored with its SHA-256 checked: no 40 s check (the THEN is `true`) failed the refusal test; the limit on every re-run failed the retry test; rows deleted before the check failed the refusal test on "changes nothing". A first run inserts and never takes the lock, so no break can apply the limit to it.
- Related tests and `pnpm check`: see the final report. Local e2e not run; CI runs it.

## Open issues

- Between the check and the deletion there is no new limit: a re-run that got the lock at 39 s has about 60 s left to read.
- Neon and its pooler: not tested; nobody knows how often they keep a broken connection's side open.
- CI does not run the Postgres files yet (#961 part 1), so CI does not run the new Postgres tests or catch these breaks.

## Next

- Combine with #970 and add its limits as above, with their own tests and review.
- #961 part 1: run the Postgres claim files in CI.

What was missing from the task prompt? Nothing that blocked the work. It did not say whether #970's limits need their own refusal reason, which changes how they join (see above).

PR: (added by the orchestrator)
