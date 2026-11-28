# The /v1 discovery read runs on Saturday 2026-11-28 (#789)

## Built

- `API_PROBE_WINDOW` moves from Sun 2026-11-29 02:30–02:45 ST to Sat 2026-11-28 18:45–21:45 ST (20:45–23:45 UTC). Nothing else in `lib/api-probe.ts` changes.
- `lib/api-probe.test.ts` uses the new window. Its quota day is now the read of Fri 2026-11-27 23:30 ST.

## Decisions

- D5, amendment 2026-11-28: the owner asked for the read to run the same day, because the KvK ended early.
- The window is three hours long so a late deploy still meets it. The `app_alerts` claim (id 5) is unchanged, so the read runs at most once, with at most 12 calls. The window ends before the 00:00 UTC quota reset.

## Deviations

- None.

## Verified

- `pnpm vitest run lib/api-probe.test.ts`: 10 tests passed. They cover the window's edges, the windows of the events around it (the test now uses `eventsAround`, because `eventsToCreate` no longer lists that day's KvK) and the Raid Shield windows, the single claim, and the quota and squads guards.
- Production, read-only, 2026-11-28: the quota day's daily read and squads read are complete, claim 5 is unused, and the last recorded quota was 328 calls left at 17:18 UTC.
- `pnpm check`: see the PR.

## Open issues

- `quota_low` starts from the quota the squads read left (881), which does not include the KvK's own calls, so it cannot refuse on this day. The last recorded value (328) is the safeguard, and a 429 stops the read.
- The claim comes before the guards. If a guard refuses on the first tick, the read does not run again.
- If the release deploys after 23:45 UTC, the read does not run.
- The tick opens the database on every run inside the window, also after the read is done.

## Next

- After the first tick past 20:45 UTC, read `run_logs` (`api.probe`, `api.probe.path`) with the SQL in #820's handoff. Post the structure on #789, then decide #825 and #928.
- Remove the probe code in a follow-up PR.

What was missing from the task prompt? Nothing.

PR: (added by the orchestrator)
