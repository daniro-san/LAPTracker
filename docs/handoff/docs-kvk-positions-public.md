# Members' places are public for a finished KvK (D163 amendment 2026-11-28d)

## Built

- D163 amendment 2026-11-28d, and the matching exception in `CLAUDE.md` and `.claude/rules/private.md`. No code changes.

## Decisions

- The owner authorised public places for KvK readings on 2026-11-28. Both quotes are in the amendment.
- Places become public only once the End has finished and the scheduled end time has passed, so an End run early from /admin never shows them during the fight. Live public places would also show the opposing server where members are, so they need their own owner decision.

## Deviations

- None.

## Verified

- `pnpm check`: see the PR.

## Open issues

- The owner still has to decide whether places may be public while a KvK is running.

## Next

- Update the header comment of `lib/queries/blocked-keys.ts` in the PR that adds the read.
- Build the public map under this rule, behind a flag that is off. The desk map is on `feat/kvk-map-through-event`.

What was missing from the task prompt? Whether "during the KvK" also meant showing places live.

PR: (added by the orchestrator)
