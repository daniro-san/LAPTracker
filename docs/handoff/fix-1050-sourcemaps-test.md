# fix-1050-sourcemaps-test

## Built
- `scripts/sourcemaps.test.ts` test (d): the last check, that the child which ignores SIGTERM is gone, now waits (`vi.waitFor`, 3 s, every 20 ms) for `process.kill(pid, 0)` to throw ESRCH instead of checking once.

## Decisions
- Cause: #1038 already holds the 500 ms limit until the child has written its pid, so the CLI cannot finish before the limit. The remaining race is the single `process.kill(pid, 0)` right after `finishSourceMaps` returns. `stopGroup` treats a zombie as gone (it reads /proc), but signal 0 still succeeds on a zombie until its new parent reaps it. On a loaded runner that reaping can lag, which gives "expected function to throw an error, but it didn't". This is inferred from the code and the symptom; I could not reproduce it on this machine.
- Production code is unchanged. A child that is not killed lives 5 s (fake CLI), longer than the 3 s wait, so the test still fails when the kill logic breaks.

## Deviations
- The issue suggested a fake clock or injected signal. The limit is already held by #1038, so that part is done; the fix is the post-kill check.

## Verified
- `pnpm vitest related --run scripts/sourcemaps.test.ts`: 12 passed.
- Test (d) 30 runs in a row while 3 vitest runs of `scripts` and `lib/kills` ran beside it: 30 of 30 passed.
- Deliberate break (SIGKILL removed from `stopGroup`): test (d) fails; file restored, hash checked.

## Open issues
- The cause could not be reproduced here; if the flake returns in CI, check whether the child is a zombie.

## Next
- None.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
