# fix/1018-tests-under-load

## Built
- `lib/kills-proof.test.ts`: the test "needs a full pass for every End" did two full checks. It is now two tests with one full check each:
  - "needs a full pass for every End, at this version, not only for the first": an unchecked End is not proven, a checked one is, and a second End that was never checked is not.
  - "stops counting an End whose readings changed after its check, and only that one": a changed reading of another End leaves the checked End proven; a changed reading of the checked End makes it not proven.
- `lib/kills-check.test.ts`: two tests that ran three full checks each are now `it.each` cases with one check each ("row off the list": stale, failed, fresh; "fixed code": sql_failed, reader_failed, timeout). Same inputs and assertions.
- `scripts/sourcemaps.test.ts` (d): the limit's timer (the one call of `setTimeout` with 500) is held back until the fake CLI's child has logged its pid, then fired by the test. The pid is read once from the log and the test fails with the wait's own error if it never appears, not with `process.kill(NaN, 0)`. The limit is still 500 ms.

## Decisions
- Added, at the orchestrator's request: "never counts an End whose check said mismatch or not_proven" in `lib/kills-proof.test.ts`. One pass, then the check row's `result` is set to each value and the proof must show `proven: 0`.
- Kept the dataset as it was. Each test now does one check, so a smaller dataset was not needed.
- Did not touch the two-check tests in `kills-check.test.ts` ("no member, or no range", "reader gives a result, or off the list", "different states"): the task named the ones with several full checks, and these use the shortest data.

## Deviations
- The second assertion list of the old proof test ("[true, false]" over two checked Ends) is now "[true, false]" then "[false, false]" over one checked End and one unchecked End. The `check` part lists every End, with `same_snapshots` false for an End that has no check.

## Verified
- Each file run 3 times while `pnpm vitest run` of the whole suite ran in parallel; durations in the PR report.
- One deliberate break per rewritten test; each failed the test, and the file was restored:
  - proof, "changed after its check": dropped `same_snapshots` from the proven count in `scripts/kills-proof.sql`.
  - proof, "needs a full pass": dropped `did_its_work` from the proven count.
  - proof, new test: removed `data ->> 'result' = 'pass'` from the proven count; the new test failed (the old tests passed).
  - kills-check, off the list: `counts.off_list` no longer gives a reason (3 cases and the old combined test fail).
  - kills-check, fixed code: every failure stored as `sql_failed` (the `reader_failed` case fails).
  - sourcemaps (d): the stop sent only SIGTERM (the child that ignores it survived).
- `pnpm check` via heavy.sh: exit 0 (515 files, 3483 tests passed). A first run had one failing test in an unrelated file, at a load of about 40 from other agents, and its name was not kept; the rerun and a plain full `vitest run` passed.

## Open issues
- Follow-up: (d) still takes about 2.3 s, because the stop gives a SIGTERM-ignoring child `STOP_GRACE_MS` (2 s) before SIGKILL. The default test limit is 10 s.

## Next
- None for the proof's `result = 'pass'` condition: now covered. Removing it fails the new test.

What was missing from the task prompt? The names of the "two kills-check tests"; I took the two that ran three full checks each.

PR: (added by the orchestrator)
