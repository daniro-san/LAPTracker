# chore/kills-check-all-ends: check every public End, and the v5.76.0 notes

## Built
- `lib/kills-check.ts`: `KILLS_CHECK_WINDOW.ends` changes from 1 to 5. The dates stay 2026-11-30T15:30Z to 2026-12-04T20:00Z.
- `lib/patch-notes.ts`: the v5.76.0 entry, with officer notes in EN, PT-BR, FR and RU for the KvK plan's Opponent card and the desk in Russian.

## Decisions
- The first End passed. The 18:00 UTC tick on 2026-11-30 checked the End of 6 Nov:
  - 2 readings, 20 alliances, 1,817 members, 1,788 counted steps;
  - result `pass`, no mismatch;
  - 1,116 ms, on the v5.75.0 code.
  
  So, as PR C's handoff says, every public End may now be checked. There are 5 public Ends today, so `ends: 5`.
- The check takes at most one End per tick that opens the database. That is a heartbeat every 3 hours when nothing else is due, so the other 4 Ends need about 12 hours after the deploy.

## Deviations
- None.

## Verified
- `pnpm vitest related --run lib/kills-check.ts lib/patch-notes.ts`: 17 files, 153 tests passed.
- `pnpm check`: see the PR.

## Open issues
- None.

## Next
- After the deploy, read the `kills.check` rows in `run_logs` until all 5 Ends have one, then run `scripts/kills-proof.sql`.
- If every End passes, a release turns `D173_FIGURES_ON` on. That release also carries the pause flag, the `*` split and its patch notes.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
