# fix/1236-slow-tests

Closes #1236 (the rest of it; PR #1238 already sped up the issue 1188 fence test).

## Built
- `vitest.config.ts`: `maxWorkers: Math.min(4, Math.max(availableParallelism() - 1, 1))`. Vitest 5's default is cores - 1, which is 9 workers on the 10-core Mac (4 performance cores, 6 efficiency cores). `VITEST_MAX_WORKERS` still overrides it. A 4-vCPU CI runner keeps its default of 3.

## Decisions
- The fix is the worker cap, not changes to single tests. The numbers below show that the slow tests are slow because workers fight for CPU, not because of their own work. Run alone, `lib/kills-compare.test.ts` takes 9.4 s; in a full run at 9 workers it takes 42.3 s. `lib/late-run-limit.test.ts` takes 9.0 s alone and 33.7 s in that run. `app/_ui/killed-windows.test.ts` takes 9.0 s alone and 37.3 s in that run.
- I chose 4 because it was the fastest cap measured: 4 workers beat 6, and 6 beat 9.
- No test was changed and no timeout was raised.

## Measurements (2026-12-04, full `vitest run`, under heavy.sh)
| run | wall | slowest test | 2nd | tests > 5 s | tests > 2 s | summed file time |
|---|---|---|---|---|---|---|
| 9 workers (default), alone | 159 s | 29.2 s | 24.3 s | 5 | 22 | 972 s |
| 6 workers, alone | 150 s | 14.4 s | 11.5 s | 3 | 8 | 594 s |
| 4 workers, alone | 137 s | 7.1 s | 7.1 s | 3 | 6 | 346 s |
| 9 workers, two runs at once | 272 s each | 42.2 s | 38.4 s | 11 | about 245 | 1759 s |
| 4 workers, two runs at once | 233 s each | 12.6 s | 11.6 s | 3 | 8 | about 620 s |

Slowest tests at the default 9 workers, in a single run:
1. `lib/kills-compare.test.ts` "agrees with the reader on every planned range of 100 generated events": 29.2 s. Its own limit is 240 s.
2. `lib/queries/kills.test.ts` "give the same result … every pair of 100 generated events": 24.3 s. Its own limit is 120 s.
3. `lib/shield-reset.test.ts` "opens the tick's gate at 04:31Z …": 6.2 s. It stays about 6.1 s at every worker count, so the time is fixed work inside the test.
4. `lib/kills-decisions.test.ts` "matches the event result on every step …": 5.8 s.
5. `lib/kills-steps-sql.test.ts` "match the module's … 100 generated events": 5.1 s.

Slowest files: `lib/kills-compare.test.ts` 42.3 s, `app/_ui/killed-windows.test.ts` 37.3 s, `lib/late-run-limit.test.ts` 33.7 s, `lib/queries/kills.test.ts` 25.9 s, `app/_ui/MissingWindows.test.ts` 22.9 s.

## Deviations
- The issue asked to make the slow tests themselves faster. I didn't. With the cap, every test under the 10 s default takes 6.1 s or less, even with two full runs at once. The two 100-event property tests take at most 12.6 s, against their own limits of 120 s and 240 s. Fewer generated cases would weaken what those tests prove, and they no longer come near their limits. Because no test was changed, there was no sped-up test to prove with a deliberate break.

## Verified
- `pnpm vitest related --run vitest.config.ts` ran the whole suite, because the config affects every test. Exit 0, 234 s. It ran outside the lock while other agents were using the machine.
- `heavy.sh pnpm check` on 7626ec73: exit 0, 161 s total, of which vitest took 125 s (before the change, vitest alone took 158 s). It started at load average 25. 592 files passed, 5 skipped; 4064 tests passed, 27 skipped.

## Open issues
- The Stop hook (`pnpm check:fast`) and `pnpm vitest related` run outside heavy.sh. With the cap, each of them uses at most 4 workers, so several running at once no longer oversubscribe the machine the way 9-worker runs did.
- `lib/shield-reset.test.ts` "opens the tick's gate at 04:31Z" costs about 6 s at every worker count. I didn't look into why.

## Next
- Re-measure after a few days of shared use. If timeouts come back, try 3 workers.

What was missing from the task prompt? Nothing: the issue and the prompt together gave the timings to beat and the options to choose from.

PR: (added by the orchestrator)
