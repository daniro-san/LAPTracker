# chore/kills-check-window-1: start the D173 production check with one End

## Built
- `lib/kills-check.ts`: `KILLS_CHECK_WINDOW` is set to 2026-11-30T15:30Z through 2026-12-04T20:00Z, with `ends: 1`. The check runs only Monday to Friday in server time. It stays away from events, readings, the daily read and the squads queue, as the module already enforces.
- `lib/patch-notes.ts`: the v5.75.0 entry.

## Decisions
- The owner said on 2026-11-30 to turn the new kills rule on ("pois então ligue"). The switch can't go on yet, because PR D4 is still moving the last pages, and the production check has to pass first (PR C's handoff, release conditions). Turning it on now would leave half the pages on each rule. This PR starts that check now, so its proof is ready when D4 merges.
- One End first, as PR C's handoff says. The next release raises `ends` to every public End once the first row has been looked at.

## Deviations
- None.

## Verified
- `lib/patch-notes.test.ts` passed (3 of 3), and the type check passed.
- `lib/kills-check-proves.test.ts` timed out locally (2 of 12) at a load average of 36. It fails the same way without this change. Issue #1018 covers it. GitHub CI is the gate.

## Open issues
- None.

## Next
- After the release, read the `kills.check` row in `run_logs`. Then raise `ends` to every public End, run `scripts/kills-proof.sql`, and turn the switch on together with D4.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
