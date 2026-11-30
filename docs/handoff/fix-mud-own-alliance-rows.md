# fix/mud-own-alliance-rows: history rows must name the own alliance

## Built
- `lib/private/kvk-mud.ts` (`historyRows`): each player-read history row must carry the own alliance's `union_id`. Before this fix, a member's rows from while they were in another alliance were taken from our own player read, so the desk's Fighting in the mud counts and the KvK map's places (#1017, #1020) could include them.
- A test in `lib/private/kvk-mud.test.ts`: a row from another alliance inside our read is left out.
- A D163 amendment, dated 2026-11-30.

## Decisions
- Rows without a `union_id` are left out. That is the safe side, and every production row in the 2026-11-28 window has one.

## Deviations
- None.

## Verified
- Read-only check in production, event 354, KvK window: 1,783 rows, all with `union_id`. 59 of them are from 5 members while they were in another alliance.
- `vitest run lib/private/kvk-mud.test.ts`: 19 passed. With the filter removed, the new test fails (1 failed, 18 passed). The file was restored afterwards.
- `pnpm check` on the commit.

## Open issues
- None.

## Next
- Release v5.74.0 is prepared again with this fix, so the version never ships without it.

What was missing from the task prompt? Found by the independent review of PR #1025.

PR: (added by the orchestrator)
