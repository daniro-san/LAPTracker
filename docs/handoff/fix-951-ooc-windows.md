# fix/951-ooc-windows

Origin of Chaos on 2026-12-05 (issue #951), based on `origin/dev` 40ff8bb1. It has part 1 (#955) and does not need part 2 (#959). It has no temporary re-run block and no migration. All times are server time.

## Built

Four commits. The second can be left out, but the notes in the third and fourth mention its limit, so edit them if it is.

1. **Base.**
   - If window 1's Start never set the event's list, a later window's Before sets it in the same conditional update. It does so only if the event has no list and no alliance row. A sample or an After never sets it.
   - From when window 2's Before is due (12:15), a **first** End of window 1 is refused with 409 `window_over`. The time comes from `event_windows`.
   - The event list, the event's detail, the public API, the pages and the public Discord message say which window is missing. /admin's "Needs you" names the event for two weeks.
2. **The owner's limit** ("ok pro origin of chaos", recorded on #951). From the same moment, retries and forced runs of window 1's End, `stale=1` included, are refused with 409 `window_closed`. A run still reading then, the first one included, sends no more `/v1` calls. It stores no answer that arrives from that moment on, and closes `partial` with the error `window 2 was due`.
3. **Incomplete windows.** The same places name a window in which some alliances were not read. They also name window 2 when its End ran without its Before. The owner's approval says that the page says so when window 1 is incomplete, and the first commit only covered a missing window.
4. **Handoff and one comment fix.**

## Decisions

- D160, amendment 2026-11-28c (orchestrator). D62 and D63 have dated notes of the owner's approval, with what it does not change. The collector rules and the README are updated.
- **The check is in the claim.** There, it is certain whether the run is the first one. A live run is checked first, so the answer is still `snapshot_running`. The windows are now read before the claim instead of after it, so a Start or End runs no extra statement.
- **An answer counts when it arrives, not when its call was sent.** An answer that arrived just before the limit and is still being checked when the run closes is dropped, as at the 100 s deadline (D25). The run's error is not `deadline`, because that would turn on the public "Game data is delayed" banner.
- **A first End is limited only in window 1, and so are retries.** With three or four windows, the Ends of windows 2 and 3 have the same risk. No rule was made for them.
- **Window 2 on /admin is not built**, because it is neither small nor safe. A retry of its Before during the fight would save a late reading, and the fight's start (12:30) is not stored. Retries and forced runs still hide or delete rows first. Each window would need its own route option, checks, buttons and confirmation. The README says what an admin can do.
- **No page reader of #957 was changed.**

### What an admin can and can't do for window 2

- The scheduler runs window 2's Before from 12:15 until just before 13:00 and its After from 13:15 until just before 14:00, if that phase has no row. It never runs a phase again.
- /admin and `tick.yml`'s `before` and `after` always run window 1. If window 2's Before or After is missing or failed, don't press either one: tell the maintainer. Nothing can recover a reading that was missed.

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
  - A run that is still reading at the limit: `/v1` answers, fallback answers, errors, the quota check and a read that hangs. The public banner stays off.
- **Deliberate breaks, then restored:** 28. 24 were caught at first. The other 4 (the in-memory rule for rows, the last late answer, a late error and a missing Start) got better tests, and all 28 are now caught.
- **Real pages:** the real tick and collector filled Postgres 18 with two invented events, and the app ran on it. The event page, home, alliance page, its history, compare, the fight clock and the player page each showed the missing-window note in English, and the event page also showed it in Portuguese. `GET /api/events` and `GET /api/events/[id]` returned `missingWindows`. The incomplete-window note and /admin's row were checked only in tests, not in the app.
- **Test merge with #957 (bb5b801a):** one conflict, in D160, where both PRs add a note at the end. Keep both. 442 tests in 83 files passed. Without #957, an event with no window 1 End showed +90 kills per alliance in "During the event", which counted the time between the windows. With #957 and an empty Next cache, that figure is gone, the standings with no valid change are not shown, and the pulse shows "No reading".
- **Test merge with #959 (896fd426):** conflicts in 9 files, where both PRs change the same lines. Every rule of both PRs stays. `setFirstAllianceIds` takes the claim, then the window; `claim` returns the claim and takes the windows; the run sets `readsUntil`. 217 tests passed. On real Postgres 18, with two connections, 9 tests passed. They include 200 races between window 1's Start and window 2's Before: either could set the list, and both runs always got the same one. **Whichever PR merges second needs these conflicts resolved.** The steps are in the agent's scratch file `resolve959.py`.
- **Not tested:** #957 and #959 merged together with this branch; production.
- Related tests and `pnpm check`: the results are in the agent's report.

## Open issues

- **A forced run of window 1's End close to 12:15 can lose saved rows.** It deletes them before it reads, and the limit can then stop its reads. This is a risk when it starts less than about 100 s before 12:15. The README says not to take a saved After again in the last 5 minutes. Part 3 fixes it, and so does the temporary block if it is released.
- **From 00:45 until 12:15, a late first End, a retry or a forced run can still save kills from the time between the windows as window 1's End.** Retries and forced runs of window 1's Start are never limited, and a late first Start is saved. With the reviewer's cases on this branch (real collector, PGlite, invented data, without #957):
  - End retry at 10:00: accepted. The figure is right in the gap (3), but in window 2 it is 3,312 for both alliances (right: 12).
  - Start retry at 10:00: accepted. The retried alliance shows −3,006 in the gap and 303 in window 2. The other shows 3,312 in window 2.
- **The temporary block** (tested on its own branch) stops both cases, because one alliance was saved. It does not stop the same retry when no alliance was read: that was tested for a Start and an End, and each saved late data as `complete`. From reading its code only, it also allows a retry of an abandoned first run and a late first run. Copy this into the block's handoff.
- **Part 3, as designed, does not stop them either.** A failed alliance has no data to protect, and an answer read at 10:00 is fresh when it arrives. This comes from the design, because part 3 is not built.
- **Late rows that are already saved** are still used in figures. **Follow-up, with #960:** leave a row out of figures when it was read too late for its window. That needs about 25 read paths, which have not all been traced, and each would need the windows' times. It also needs rules for rows with no source time and for late Starts. It is not built.

### Two limits the owner has not approved

They are local only, on their own branches, and must not be pushed or added to this PR or the block. Both use the shared commit `9ca9921e`, which changes nothing by itself. Each one was tested without the other, and they merge without a conflict. If one is approved, its decision notes still have to be written.

- **Boundary, for both:** in an event with more than one window, a run is refused when it begins **more than** `SNAPSHOT_WINDOW_MIN` (45 minutes) after its phase is due. Exactly 45 minutes is allowed. For window 1 that is 00:45 for the Before and 01:30 for the After; for window 2, 13:00 and 14:00. Only the run's start is checked, in the claim. A run that begins in time can keep reading for up to 100 s and store answers that arrive after the limit. They apply only to `POST /api/snapshot`, so to /admin's presses and `tick.yml`'s `before` and `after`. These always run window 1, so in practice window 2 is never refused and can't be recovered either. One-window events, manual rounds and rehearsals are not affected.
- **Ticks:** neither limit applies to a tick, so neither refuses one. A tick that GitHub delays past a phase's due period already finds nothing to run, so that reading is missed today too. A tick that found the phase due and reached the claim late still runs.
- **1. Retries and forced runs: `67997066`** on `fix/951-late-retry-limit-unapproved`. It refuses late retries, `stale=1` and forced runs of a Before or After, with its data complete, partial, failed or abandoned, so it changes D28, D62 and D63. If a live run holds the phase, the answer is still `snapshot_running`. D63's refusal of `stale=1` for a Before still comes first. It stops both of the reviewer's cases. A failed Start or End could then be retried only within the 45 minutes. It does not cover late first runs, answers that arrive late, window 2 on /admin or late rows already saved.
- **2. First runs: `000e391c`** on `fix/951-late-first-run-limit-unapproved`. It refuses a late first run by hand, of a Before or After. It refuses no scheduled first run. If the scheduler missed window 1's Start or End and nobody pressed it within the 45 minutes, that window has no reading, and nothing can recover it. It does not cover late retries, scheduled Starts that begin up to 45 minutes late but after the fight has begun, answers that arrive late or late rows already saved.
- **No double counting:** commit 1 of this PR already refuses a first End of window 1 from 12:15, and commit 2 refuses its retries and forced runs. For that End, the unapproved limits only add the time after 01:30 and until 12:15. From 12:15, this PR's answers (`window_over` and `window_closed`) come first.

## Next

1. Review and release this PR with its group, outside event and rehearsal times and with no run open. Follow D160's, D133's and, if it is in the same release, D43's steps. Use the longest wait: 5 minutes with #959.
   - **Mixed versions:** once the event has a list, either version's window 2 Before reads it. If it has none, the old version's Before reads nothing, and no tick runs it again. So don't release during an Origin of Chaos. First runs must still run during the release and after a rollback. There is no migration.
2. In the block's branch: the D62 note, the "Record again" text, the remaining cases above, and a test with #955, #959 and this PR.
3. Part 3, starting with the list of readers.

**Analytics plan:** no change. No event, property or funnel step was added or changed.

What was missing from the task prompt? It did not say that a window's readings between windows are on no page, so a partial one left blank changes with no reason.

PR: (added by the orchestrator)
