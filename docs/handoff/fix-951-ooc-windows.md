# fix/951-ooc-windows

Origin of Chaos on 2026-12-05 (issue #951), based on `origin/dev` 40ff8bb1. It has part 1 (#955) and does not need part 2 (#959). It has no temporary re-run block and no migration. All times are server time.

## Built

The owner approved the limits in commits 2, 5 and 6, each in its own commit. Later tests and notes mention them, so if one is left out, edit those too.

1. **Base.**
   - If window 1's Start never set the event's list, a later window's Before sets it in the same conditional update. It does so only if the event has no list and no alliance row. A sample or an After never sets it.
   - From when window 2's Before is due (12:15), a **first** End of window 1 is refused with 409 `window_over`. The time comes from `event_windows`.
   - The event list, the event's detail, the public API, the pages and the public Discord message say which window is missing. /admin's "Needs you" names the event for two weeks.
2. **The owner's limit** ("ok pro origin of chaos", recorded on #951). From the same moment, retries and forced runs of window 1's End, `stale=1` included, are refused with 409 `window_closed`. A run still reading then, the first one included, sends no more `/v1` calls. It stores no answer that arrives from that moment on, and closes `partial` with the error `window 2 was due`.
3. **Incomplete windows.** The same places name a window in which some alliances were not read. They also name window 2 when its End ran without its Before. The owner's approval says that the page says so when window 1 is incomplete, and the first commit only covered a missing window.
4. **Handoff and one comment fix** (bd89b312).
5. **The owner's 45-minute limit on retries and forced runs** (f23756dd; "1 sim, 2 sim", [recorded on #951](https://github.com/daniro-san/LAPTracker/issues/951#issuecomment-7249119101)). In an event with more than one window, a retry, forced run or `stale=1` of any window's Start or End that begins more than `SNAPSHOT_WINDOW_MIN` after its stored due time is refused with 409 `retry_too_late`.
6. **The owner's 45-minute limit on first runs** (4534f038; the same approval). It covers ticks and admins and answers 409 `run_too_late`. The error guide and the README now say "if that is still allowed" where they suggest another run.
7. **A correction** (659724ce): window 1's End never affects the public "Game data is delayed" banner. A comment, the D62 note and this file said that it could. The test of it could not fail, so commit 6 removed it.
8. **The last commit:** a test of a first run that was killed before it read anything, the claim comment, and this file.

## Decisions

- D160, amendment 2026-11-28c (orchestrator). D62 and D63 have dated notes of the owner's approval, with what it does not change. The collector rules and the README are updated.
- **The check is in the claim.** There, it is certain whether the run is the first one. A live run is checked first, so the answer is still `snapshot_running`. The windows are now read before the claim instead of after it, so a Start or End runs no extra statement.
- **An answer counts when it arrives, not when its call was sent.** An answer that arrived just before the limit and is still being checked when the run closes is dropped, as at the 100 s deadline (D25). The run's error is not `deadline`, because /admin would then say that the game's API was slow. The public banner never reads window 1's End.
- **A first End is limited only in window 1, and so are retries.** With three or four windows, the Ends of windows 2 and 3 have the same risk. No rule was made for them.
- **Window 2 on /admin is not built**, because it is neither small nor safe. A retry of its Before during the fight would save a late reading, and the fight's start (12:30) is not stored. Retries and forced runs still hide or delete rows first. Each window would need its own route option, checks, buttons and confirmation. The README says what an admin can do.
- **The 45-minute check is one rule in the claim,** so a tick, an admin and any later caller all get it. `Deps.lateAfterMs` is required, and `executeSnapshot` sets it from `SNAPSHOT_WINDOW_MIN`, so no caller can leave it out. Exactly 45 minutes is allowed. The time is this server's clock at the claim, before #959 makes `started_at` later than the one it replaces. Apart from the new `eventWindows` read moving before the claim (commit 2), no reader, writer or lock changed for these limits.
- **The order of the answers:** `snapshot_not_due`, `event_started` (D63), `snapshot_running`, the 12:15 rule (`window_over` or `window_closed`), then the 45-minute limits, then `snapshot_complete` and `snapshot_stale`. /admin answers those last two by offering another run, so the limits must come first. The stricter limit always applies.
- **A tick is idle (204) for `retry_too_late`,** because another caller has already claimed that reading. For `run_too_late` it answers 409, because the reading is lost and the scheduler must show it.
- **No page reader of #957 was changed.**

### What an admin can and can't do for window 2

- The scheduler runs window 2's Before from 12:15 until just before 13:00 and its After from 13:15 until just before 14:00, if that phase has no row. It never runs a phase again.
- /admin and `tick.yml`'s `before` and `after` always run window 1. A press during window 2 is refused and is never saved as window 2's reading. If window 2's Before or After is missing, failed or refused, don't press either one: tell the maintainer. /admin can't recover it, and no other way was built.

## Deviations

- The `translate-copy` skill uses one subagent for each language. Agents were not allowed here, so the author wrote the two new public strings in all 17 languages, with each language's existing words for "event window", "Start" and "End". **No native speaker checked them.**

## Verified

- **Before the fix,** with the real tick, collector and readers on PGlite:
  - 10 of the first 23 tests failed. One showed the lost readings: without a list, window 2's Before, samples and End read nothing.
  - 7 of the limit's first tests failed for the expected reason. An eighth failed because of a mistake in the test, which was fixed.
  - 6 of the incomplete-window tests failed.
- **The tests cover:**
  - Window 1 that never ran, was killed, or failed before it set a list; a failed Start that did set one; alliance rows with no list; and two runs at once.
  - First Ends early, on time and 1 ms before the limit. The tick with its longest due window (240 minutes) can't need a first End at 12:15.
  - Retries and forced runs with the End complete, partial, failed and abandoned; a live run; window 1's Start; one-window rounds; and a third window.
  - A run that is still reading at the limit: `/v1` answers, fallback answers, errors, the quota check and a read that hangs.
  - **The 45-minute limits** (`lib/late-run-limit.test.ts`), for all four readings. After 45 minutes, retries and forced runs are refused when the snapshot is complete, partial, failed or abandoned, or its first run was killed before it read anything. First runs are refused too. At exactly 45 minutes, retries, forced runs, first runs and a run after a killed one still work. The 1 ms after it is refused. Each refusal leaves events, snapshots, alliance rows, member rows and run logs unchanged. It sends no quota, alliance, tag, ranks board or fallback call, and no message. (`stale=1` was not tested at exactly 45 minutes, only its refusal. For a Start it answers `event_started`.)
  - **Ticks:** each reading is chosen until 1 ms before 45 minutes, and not at exactly 45, as before. A tick that is on time, or that arrives before 45 minutes and claims at exactly 45, runs. One that claims later answers 409 and changes nothing. One that finds the reading saved by another caller is idle.
  - A moved stored time and another `SNAPSHOT_WINDOW_MIN` both move the limit. A press during window 2 is never saved as its reading. A late answer of a run that began in time is stored. A KvK (2026-12-12, from the real schedule) and a manual round still allow first runs, retries and forced runs days later. In this schedule, every one-window Saturday is a KvK.
- **Deliberate breaks of the 45-minute limits, then restored exactly:** 12 (9 for commit 5 and 3 for commit 6), all caught. Commit 6 had made two older tests pass without checking anything, because their late first End was now refused. One got its setup back, and turning off the 12:15 read limit now fails it. The other was the banner test, which could never fail, so it was removed. The other older tests that begin late now run without the 45-minute limits, or with due times inside them.
- **Earlier deliberate breaks, then restored:** 28, on the commits before the 45-minute limits. They were not all run again after them. 24 were caught at first. The other 4 (the in-memory rule for rows, the last late answer, a late error and a missing Start) got better tests, and all 28 are now caught.
- **Real pages:** the real tick and collector filled Postgres 18 with two invented events, and the app ran on it. The event page, home, alliance page, its history, compare, the fight clock and the player page each showed the missing-window note in English, and the event page also showed it in Portuguese. `GET /api/events` and `GET /api/events/[id]` returned `missingWindows`. The incomplete-window note and /admin's row were checked only in tests, not in the app.
- **Test merge with the fixed #959 (42b8fb66):** saved locally as c99ed9e1, on no branch. It has this branch up to 659724ce and the killed-run test. The last commit's other changes are only a comment and this file. There were conflicts in 11 files (`.claude/rules/collector.md`, `lib/collector-claim.ts`, `lib/collector-ids.ts`, `lib/collector.ts`, `lib/copy-admin.ts`, `lib/event-list.test.ts`, `lib/repo/events.ts`, `lib/repo/index.ts`, `lib/repo/memory.ts`, `lib/run.ts` and `lib/tick.ts`). Every rule of both PRs stays: the claim returns a `RunClaim` and takes the windows; `setFirstAllianceIds` takes the claim, then the window; the run sets `readsUntil`; and the tick is idle for both `snapshot_taken_over` and `retry_too_late`. 235 tests in 19 files passed. **On local Postgres 18, on c99ed9e1's files, 16 tests passed:** all 14 of `lib/claimed-writes-postgres.test.ts`, and the temporary list-race file. Its 200 races between window 1's Start and window 2's Before gave both runs the same list, and each of them won at least once. **Whichever PR merges second needs these conflicts resolved.** The steps are in the agent's scratch file `resolve959b.py`. If the review changes #959, this test must be repeated.
- **All three together: c99ed9e1 and #957 (6d5adef5).** One conflict, in D160, where both PRs add notes at the end. Keep both. `pnpm check` passed (2,688 passed, 18 skipped). On the app with local Postgres, invented data and an empty Next cache, "During the event" no longer counts the gap: the false +90 does not appear, no alliance gain is shown, and the alliances are listed as having no event total. The missing-window note was on all 8 pages checked, in Portuguese too on the event page, and both API routes returned `missingWindows`. Without #957, an older check showed that false +90. #957's page code was not changed. That app data has no late run, so the 45-minute limits were only checked in tests.
- **Not tested:** the block or part 3 with this branch (both are still to do); a late press in the app itself; Neon's pooler; production.
- Related tests and `pnpm check`: the results are in the agent's report.

## Open issues

- **A forced run of window 1's End close to 12:15 can lose saved rows.** It deletes them before it reads, and the limit can then stop its reads. This is a risk when it starts less than about 100 s before 12:15. The README says not to take a saved After again in the last 5 minutes. Part 3 fixes it, and so does the temporary block if it is released.
- **A forced run that fails can lose saved rows for good.** It deletes them before it reads. If it fails within the 45 minutes, it can be tried again only until the limit, and after that the deleted rows can't be recovered. The README warns about this. Until part 3 (or the block, if it is released) changes it, don't force a snapshot of these events that has usable data.
- **The reviewer's two cases** (retries at 10:00 of a Start and an End with one failed alliance) are now refused, and so is the same retry when no alliance was read, a retry of an abandoned or killed first run, and a late first run. Before the limits, the two cases were accepted. The End retry was right in the gap (3) but gave 3,312 in window 2 for both alliances (right: 12). The Start retry gave −3,006 in the gap and 303 in window 2 for the retried alliance, and 3,312 in window 2 for the other.
- **The temporary block** does not stop a retry when no alliance was read, or (from reading its code only) a retry of an abandoned first run or a late first run. These 45-minute limits do. Copy that into the block's handoff.
- **Part 3 can't remove these limits.** As designed, it would not stop these late reads: a failed alliance has no data to protect, and an answer read at 10:00 is fresh when it arrives.
- **A Start can still count kills from its fight.** Window 1's fight starts at 00:10 and window 2's at 12:30, but a Start may begin until 00:45 or 13:00. The fight's start in window 2 is not stored, so there is no rule for it (#960). `stale=1` on a Start is refused from the event's own start (D63).
- **An answer can arrive after the limit** when its run began in time. No new rule was added.
  - **Latest time:** a run's `/v1` reads end 100 s after its claim, so in a running process the last one can arrive **46 min 40 s after the due time**, then take a moment to store. A fallback answer that arrives after the run's deadline is not stored. If a process freezes, its answer can be stored later, unless another run has taken the snapshot over (D43, #959). Window 1's End still stores nothing that arrives from 12:15.
  - **Risk:** up to 100 s more play than the approved 45 minutes. That can add kills, but is small next to the 45 minutes already allowed. Cutting a run off at 45 minutes would lose more data.
  - **Recommendation:** keep it as it is. If the owner wants a strict limit, first ask whether losing the readings in progress is acceptable.
- **/admin has no explanation for the error `window 2 was due`.** It says to send the details to the maintainer, which is safe. Follow-up.
- **Late rows that are already saved** are still used in figures. **Follow-up, with #960:** leave a row out of figures when it was read too late for its window. That needs about 25 read paths, which have not all been traced, and each would need the windows' times. It also needs rules for rows with no source time and for late Starts. It is not built.

### What the 45-minute limits do

Only for scheduled events with more than one window, for every window. A third or fourth window has no other new rule.

| Reading (Origin of Chaos, server time) | Due   | Last time a run may begin |
| -------------------------------------- | ----- | ------------------------- |
| Window 1 Start                         | 00:00 | 00:45                     |
| Window 1 End                           | 00:45 | 01:30                     |
| Window 2 Start                         | 12:15 | 13:00                     |
| Window 2 End                           | 13:15 | 14:00                     |

The code uses the stored times and `SNAPSHOT_WINDOW_MIN`, not this table.

- **Refused later than that:** retries, forced runs, `stale=1`, and first runs from ticks or admins. A refused run changes and sends nothing. A tick that arrives before 45 minutes but claims after them used to run, and is now refused.
- **Still allowed:** early Ends of window 1, all runs up to and including exactly 45 minutes (a tick only chooses a reading before 45), and all late runs of KvK, other one-window events, manual rounds and rehearsals.
- **Not covered:** late rows already saved (#960), kills at the start of a fight, and answers that arrive late (both above).
- **What can be lost:** any reading that does not begin in time, and any failed or stale alliance not read again in time. Nothing on /admin recovers them, including in window 2 if its tick fails.
- **The old local drafts** (9ca9921e, 67997066 and 000e391c) are replaced by commits 5 and 6. Never use them: they let a late tick run.

## Next

1. **Before release:** the coordinator checks that production's `SNAPSHOT_WINDOW_MIN` is 45 (/admin → **Schedule** shows it). If it is not, the release waits for the owner. When the event's row exists, check its stored window times too: the owner may still change them.
   - **While old and new versions run together, and after a rollback,** the old version still accepts late runs. Until production has served the new version for at least 5 minutes, don't press Before or After or run `tick.yml` with `before` or `after`. After a rollback, don't press them for such an event until the fix is live again and has served production for 5 minutes. First runs from the scheduler must still run.
2. Review and release this PR with its group, outside event and rehearsal times and with no run open. Follow D160's, D133's and, if it is in the same release, D43's steps. Use the longest wait: 5 minutes with #959.
   - **Mixed versions:** once the event has a list, either version's window 2 Before reads it. If it has none, the old version's Before reads nothing, and no tick runs it again. So don't release during an Origin of Chaos. First runs must still run during the release and after a rollback. There is no migration.
3. In the block's branch: the D62 note, the "Record again" text, the remaining cases above, and a test with #955, #959 and this PR.
4. Part 3, starting with the list of readers. It must keep both 45-minute limits.

**Analytics plan:** no change. No event, property or funnel step was added or changed.

What was missing from the task prompt? It did not say that a window's readings between windows are on no page, so a partial one left blank changes with no reason.

PR: (added by the orchestrator)
