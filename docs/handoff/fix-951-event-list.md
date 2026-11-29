# fix/951-event-list

Part 1 of #951, based on `origin/dev` 723121cf. It needs no other part and does not include the temporary re-run block.

## Built

- `setFirstAllianceIds` sets an event's alliance list only while it is empty, in one conditional statement, and returns the list the event has after it. `allianceIds` uses that list, and returns a list that is already set without reading the tracked set or asking the board for one.
- The in-memory repo follows the same rule. There is no migration. Existing lists do not change.

## Decisions

- D133, amendment 2026-11-28 (orchestrator): INVARIANT `event.list-written-once`. `.claude/rules/collector.md` and the schema comment say the same.
- **A failed first Start keeps its list, even if it read nothing.** Issue 951 allows a newer list if nothing used the old one. Today's data cannot always prove that. A forced re-run deletes every row before it reads, so a Start that was shown, forced and killed looks unused. A crash adds nothing to `calls_used`, and `run_logs` can miss lines. Keeping it keeps every reading on the same list. If an alliance is gone, the event can stay partial. For a manual round, start a new one. A scheduled event has no such workaround. The event can also miss a change in the tracked set made after its first Start.
- **The list is still written before the quota check.** If it were written later, a Start that failed that check would leave its samples and End without a list, and their readings would be lost.

| Case | List |
| --- | --- |
| Start failed, every read failed, abandoned, or stopped before any read | keeps its first list |
| Start still running, or two Starts at once | both use the one list that was set, if both have a list to save |
| Start that was taken over and reaches this step late | gets the list the event has |
| Sample, End or later window | reads the stored list and never sets it |
| Start that runs after a sample or an End | keeps the list |
| Empty list (a new database with no set and no board) | not fixed; the next Start can set it |
| Test events, manual rounds, existing events | the same rule |

## Deviations

- The issue says that a failed first Start "can" use a newer list. This change never allows it, for the reason above.

## Verified

- **Tests before the fix:** 7 of the first 9 tests in `lib/event-list.test.ts` failed on the old code, with the real collector. The property tests also found that an empty tracked set row erased a list. They insert that row directly, and the app never writes one, so this is a safeguard and not a production bug that was fixed. The other 2 tests protect behaviour that stays. A 10th test, for the board read, was added after the fix.
- **Property tests:** random orders of Starts, Ends, samples, forced runs, failed reads, failed quota checks, kills and tracked sets: 150 runs on the in-memory repo and 20 on PGlite.
- **Real Postgres 18, two connections (different backend ids), with the real repo and Neon driver:** a Start that waits on another's uncommitted list returns that list; if the other rolls back, it sets its own; in 200 races both callers got the stored list. This was a one-off local test and is not committed, because `pnpm test` has no Postgres server.
- **Deliberate breaks, then restored:** in the first set, these five each made tests fail: no "only while empty" condition in SQL; the caller that loses gets its own list; the run ignores the list it gets back; no such condition in the in-memory repo; an empty list can't be set after an End. The SQL condition, returned-list and in-memory breaks that were not in `allianceIds` also had the early return removed, because it hides them when runs do not overlap. Removing only the early return failed no test at first. The board test was added for it; the result is in the agent's report.
- **First run, old against new:** the script runs a Start, a sample and an End of 20 alliances with 100 members each, in five cases: all good, one stale, one 503, one 429 and one 500. Stored data, outcomes, calls and their order, messages, run logs and the number of statements are the same. Only the list update's condition differs.
- **Time:** inconclusive. On PGlite, taking turns at a load average of 21 to 28, the median of 7 rounds was 1.7 s and 2.7 s for the old code and 3.4 s and 2.5 s for the new. The old code's two results differ by 1 s. This is not production timing.
- Related tests and `pnpm check` passed on 696c29cd. The review of PR 955 then added one test: a sample and a later window's Start never set an empty list. It also corrected the text. CI runs the full check on the final commit.

## Open issues

- **Release and rollback:** the old version can still replace a list during a re-run. From before the release until production has served the new version for 2 minutes, nobody should press Before on /admin or dispatch `tick.yml` with `phase=before`. Release outside event and rehearsal times. Automatic ticks are safe with either version, because they skip any phase that already has a row. A rollback needs no data change. After one, don't re-run a Start that already has a list until the fix is live again. First Starts must still run, because a missed one loses a reading.
- If window 1's Start never sets a list, window 2 can't read anything. This isn't new. The Origin of Chaos change has to fix it before 2026-12-05.
- This part does not change which rows a re-run deletes, or stop writes by a run that lost its claim. Those are parts 3 and 2.
- `lib/rerun.test-helpers.ts` is the same file as in the block commit (89082768), so the two merge without a conflict. The combination has not been tested yet.

## Next

1. Part 2, `fix/951-claimed-writes`.
2. A separate small PR for late runs and Origin of Chaos window 2 (2026-12-05).
3. In the block's branch: the owner's approval and its condition in the D62 note, and the "Record again" text. Then test the block with parts 1 and 2.
4. Part 3, with migration 0098.

What was missing from the task prompt? It did not say that a forced re-run deletes the rows that show the list was used, before the list is chosen.

PR: (added by the orchestrator)
