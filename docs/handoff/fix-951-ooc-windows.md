# fix/951-ooc-windows

Origin of Chaos on 2026-12-05 (issue #951), with `origin/dev` a568605e merged in (ba2a8c18). It has part 1 (#955) and does not need part 2 (#959). It has no migration. **The temporary re-run block isn't planned** for 2026-12-05 or 2026-12-12, so nothing here depends on it. The orchestrator decided that and told the owner. All times are server time.

## Built

The owner approved when runs may start: the limits in commits 2, 5 and 6, each in its own commit. Commit 2 also has the orchestrator's cut-off of answers, which the owner did not approve. Later tests and notes mention them, so if one is left out, edit those too.

1. **Base.**
   - If window 1's Start never set the event's list, a later window's Before sets it in the same conditional update. It does so only if the event has no list and no alliance row. A sample or an After never sets it.
   - From when window 2's Before is due (12:15), a **first** End of window 1 is refused with 409 `window_over`. The time comes from `event_windows`.
   - The event list, the event's detail, the public API and the pages say which window is missing. The public Discord message does too, for what was already missing when it was posted. /admin's "Needs you" names the event for two weeks.
2. **The owner's limit** ("ok pro origin of chaos", recorded on #951). From the same moment, retries and forced runs of window 1's End, `stale=1` included, are refused with 409 `window_closed`. **The rest of this commit is the orchestrator's rule, not the owner's**, so that late answers can't add kills from window 2. It can't happen with today's times, because this End can't start after 01:30. A run still reading then, the first one included, sends no more `/v1` calls. It stores no answer that arrives from that moment on, and closes `partial` with the error `window 2 was due`.
3. **Incomplete windows.** The same places name a window in which some alliances were not read. They also name window 2 when its End ran without its Before. The owner's approval says that the page says so when window 1 is incomplete, and the first commit only covered a missing window.
4. **Handoff and one comment fix** (bd89b312).
5. **The owner's 45-minute limit on retries and forced runs** (f23756dd; "1 sim, 2 sim", [recorded on #951](https://github.com/daniro-san/LAPTracker/issues/951#issuecomment-7249119101)). In an event with more than one window, a retry, forced run or `stale=1` of any window's Start or End that begins more than `SNAPSHOT_WINDOW_MIN` after its stored due time is refused with 409 `retry_too_late`.
6. **The owner's 45-minute limit on first runs** (4534f038; the same approval). It covers ticks and admins and answers 409 `run_too_late`. The error guide and the README now say "if that is still allowed" where they suggest another run.
7. **A correction** (659724ce): window 1's End never affects the public "Game data is delayed" banner. A comment, the D62 note and this file said that it could. The test of it could not fail, so commit 6 removed it.
8. **5e88451e:** a test of a first run that was killed before it read anything, the claim comment, and this file.
9. **The review's fixes** (after ba2a8c18). **No rule for which runs are allowed was added, removed or changed.** `lib/collector-claim.ts`, `lib/collector.ts`, `lib/run.ts` and `lib/tick.ts` are unchanged.
   - **A lost last window is now reported.** The note used the newest window with a saved row. It now uses the stored windows and `SNAPSHOT_WINDOW_MIN`, and needs both readings of every window, the last End too. The rules are in `lib/queries/window-gaps.ts` and D160, amendment 2026-11-29b.
   - **Time and the caches:** the shared list keeps only facts, and each page and response works out the answer. For 150 s after a reading closes, a page that would show a note reads the windows again, because the cached list may not know about a run that began in time. The API isn't stored in the CDN while time alone could change its answer. Pages left open refresh themselves.
   - **/admin warns before it deletes:** "Take it again?" and "Read them again?" say what is deleted first and that it may not be possible to recover it. The last commits below changed when they say to accept.
   - **Corrected:** who decided the cut-off at 12:15, what the recorded approvals say, late answers, and what a refused run stores (D28 and D63 needed no change).
   - **Tests** for the gaps that the review found.
10. **The second review's fixes** (after 05eb0d39). The run rules, limits and waits did not change. Nothing changed in `lib/collector-claim.ts`, `lib/collector.ts`, `lib/run.ts`, `lib/tick.ts` or `lib/repo`.
    - **A killed run that saved usable rows is now in `partialWindows`,** the event's End included. It was in `missingWindows`, although the final table uses its rows. Other readers leave them out, so a note stays. One sentence now covers incomplete and interrupted readings on pages, in "Needs you" and in Discord, with a line for each window. It is in all 17 languages. A killed run with no usable row is still missing.
    - **The cache:** a killed run never clears it. A list read before a reading closed, or before its 150 s ended, is no longer used for the windows. They come from a shared read whose key is that moment. In those 150 s, a view reads them again without keeping them, as before, and now also when that reading's run is still `running`.
    - **Database load:** in those 150 s, every view opened its own connection. Views at the same time now share a read that is on its way. It is never kept, can't be joined after 5 s, and can't be joined by a view that needs a later one.
    - **/admin advice:** it said not to accept if any data was usable. That could stop people recovering data. It now says when a re-read is worth it. What is deleted is unchanged. The Origin of Chaos rule stays: check with the orchestrator before accepting either question.
    - **Corrected in the README and D160:** a late Before, what "Take it again?" deletes, Discord for a lost End, runs that take longer than 150 s, killed runs and the cache. D160 now also has the rule about less than 45 minutes between windows.

## Decisions

- D160, amendment 2026-11-28c (orchestrator). D62 and D63 have dated notes of the owner's approval, with what it does not change. The collector rules and the README are updated.
- **The check is in the claim.** There, it is certain whether the run is the first one. A live run is checked first, so the answer is still `snapshot_running`. The windows are now read before the claim instead of after it, so a Start or End runs no extra statement.
- **An answer counts when it arrives, not when its call was sent** (the orchestrator's cut-off). An answer that arrived just before the limit and is still being checked when the run closes is dropped, as at the 100 s deadline (D25). The run's error is not `deadline`, because /admin would then say that the game's API was slow. The public banner never reads window 1's End.
- **A first End is limited only in window 1, and so are retries.** With three or four windows, the Ends of windows 2 and 3 have the same risk. No rule was made for them.
- **Window 2 on /admin is not built**, because it is neither small nor safe. A retry of its Before during the fight would save a late reading, and the fight's start (12:30) is not stored. Retries and forced runs still hide or delete rows first. Each window would need its own route option, checks, buttons and confirmation. The README says what an admin can do.
- **The 45-minute check is one rule in the claim,** so a tick, an admin and any later caller all get it. `Deps.lateAfterMs` is required, and `executeSnapshot` sets it from `SNAPSHOT_WINDOW_MIN`, so no caller can leave it out. Exactly 45 minutes is allowed. The time is this server's clock at the claim, before #959 makes `started_at` later than the one it replaces. Apart from the new `eventWindows` read moving before the claim (commit 2), no reader, writer or lock changed for these limits.
- **The order of the answers:** `snapshot_not_due`, `event_started` (D63), `snapshot_running`, the 12:15 rule (`window_over` or `window_closed`), then the 45-minute limits, then `snapshot_complete` and `snapshot_stale`. /admin answers those last two by offering another run, so the limits must come first. The stricter limit always applies.
- **A tick is idle (204) for `retry_too_late`,** because another caller has already claimed that reading. For `run_too_late` it answers 409, because the reading is lost and the scheduler must show it.
- **No page reader of #957 was changed.**

### What an admin can and can't do for window 2

- The scheduler runs window 2's Before from 12:15 until just before 13:00 and its After from 13:15 until just before 14:00, if that phase has no row. It never runs a phase again.
- /admin and `tick.yml`'s `before` and `after` always run window 1. A press during window 2 is refused and is never saved as window 2's reading. The refused claim stores nothing. If the event has no row yet, the press makes it first and clears the public cache, as on dev. A tick also writes its usual heartbeat row. If window 2's Before or After is missing, failed or refused, don't press either one: tell the maintainer. /admin can't recover it, and no other way was built.

## Deviations

- The `translate-copy` skill uses one subagent for each language. Agents were not allowed here, so the author followed its rules and wrote the two public strings in all 17 languages, with each language's existing words for "event window", "reading", "Start" and "End". The sentence for an incomplete or interrupted reading was translated again after the second review. **No native speaker checked them.**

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
  - **Ticks:** each reading is chosen until 1 ms before 45 minutes, and not at exactly 45, as before. A tick that is on time, or that arrives before 45 minutes and claims at exactly 45, runs. One that claims later answers 409 and changes no reading; it still writes its heartbeat row. One that finds the reading saved by another caller is idle.
  - A moved stored time and another `SNAPSHOT_WINDOW_MIN` both move the limit. A press during window 2 is never saved as its reading. A late answer of a run that began in time is stored. A KvK (2026-12-12, from the real schedule) and a manual round still allow first runs, retries and forced runs days later. In this schedule, every one-window Saturday is a KvK.
- **Deliberate breaks of the 45-minute limits, then restored exactly:** 12 (9 for commit 5 and 3 for commit 6), all caught. Commit 6 had made two older tests pass without checking anything, because their late first End was now refused. One got its setup back, and turning off the 12:15 read limit now fails it. The other was the banner test, which could never fail, so it was removed. The other older tests that begin late now run without the 45-minute limits, or with due times inside them.
- **Earlier deliberate breaks, then restored:** 28, on the commits before the 45-minute limits. They were not all run again after them. 24 were caught at first. The other 4 (the in-memory rule for rows, the last late answer, a late error and a missing Start) got better tests, and all 28 are now caught.
- **Real pages:** the real tick and collector filled Postgres 18 with two invented events, and the app ran on it. The event page, home, alliance page, its history, compare, the fight clock and the player page each showed the missing-window note in English, and the event page also showed it in Portuguese. `GET /api/events` and `GET /api/events/[id]` returned `missingWindows`. The incomplete-window note and /admin's row were checked only in tests, not in the app.
- **Old results:** the page checks, the 27, 26 and 22 of 23 breaks and the load results are on `f96e7ddb`/`9016a6d0`, before #957 was merged. Every combined test so far was made before the final #959 and #957, and before this branch's last commits. These merges must not be used as proof: c99ed9e1, the one with #957 at 6d5adef5, f76bc4c9, and 72b74fdc (05eb0d39, then #959 42b8fb66, then #957 455381f9).
- **dev with #957 is merged into this branch** (merge `037681a8`, dev `b2c29015`: #957 at `e5efc973` and #984). The 5 conflicts were the ones of step 4 below, resolved as it says. The event route also leaves out `several`, which #957 added to the event's detail. One more fix: #957's `app/_ui/member-history-windows.test.ts` mocked `next/navigation` without `useRouter`, which this branch's `LiveRefresh` needs on the member history page; 4 of its tests failed until the mock had it.
  - **New test** (`app/_ui/killed-windows.test.ts`): window 1's End killed after it saved every row, with each known member gaining 7 kills in window 1, 500 between the windows and 3 in window 2. The event page shows the "incomplete or was interrupted" note, every alliance's kills change is +20, and no figure counts the gap (1,006 to 1,020).
  - **Deliberate break:** the event route serving `several` fails `app/api/events/[id]/route.test.ts`. Restored with the same hash.
  - The related tests of the five resolved files passed (216 files) after the mock fix. The merge changed no claim code, so the 14 Postgres claim tests were not run again. `pnpm check` ran once, on the handoff's commit; its result is in the agent's report.
- **Final combined test merge, not made yet:** this branch, then the final #959. #957 is now in this branch. **After any change to either, repeat steps 1 to 3 and step 6 below.** The conflicts below were found with 42b8fb66 and 455381f9.
  1. `git worktree add --detach <dir> fix/951-ooc-windows`, then `pnpm install --frozen-lockfile` in it.
  2. `git merge --no-commit <final #959>`. With 42b8fb66 there were 11 conflicts: `.claude/rules/collector.md`, `lib/collector-claim.ts`, `lib/collector-ids.ts`, `lib/collector.ts`, `lib/copy-admin.ts`, `lib/event-list.test.ts`, `lib/repo/events.ts`, `lib/repo/index.ts`, `lib/repo/memory.ts`, `lib/run.ts` and `lib/tick.ts`. They are the same files as before. Both PRs' rules stay. The claim returns a `RunClaim` and takes the windows. `setFirstAllianceIds` takes the claim, then the window, and writes inside `claimedWrite`. The run sets `readsUntil`. A tick is idle for both `snapshot_taken_over` and `retry_too_late`. In `lib/event-list.test.ts`, the in-memory test passes `claim = { id, startedAt: START }` to `insertAllianceRow` and to both list calls.
  3. `pnpm exec prettier --write lib/repo/index.ts`, `pnpm typecheck`, then commit with the hooks on.
  4. `git merge --no-commit <final #957>`. With 455381f9 there were 5 conflicts: `app/api/events/[id]/route.ts`, D160, `lib/notify.ts`, `lib/queries/events.ts` and `lib/run-notify.ts`. Keep both sides, with these changes:
     - **`lib/queries/events.ts`:** ask for `several` once. Keep both imports and #957's two `several` lines, drop this branch's `windows` count, and use `...(several && { windowReads: … })`.
     - **The event route:** leave out `several`, `between` and `gapsChangeAt`.
  5. `pnpm typecheck` and `pnpm exec eslint .`, then commit with the hooks on.
  6. Run `pnpm check`, the related tests, the page checks, and the 14 tests of `lib/claimed-writes-postgres.test.ts` on a local Postgres 18, with `CLAIM_TEST_DATABASE_URL` and the local bridge.
  - The agent's scratch scripts for steps 2 and 4 are `fix970b/resolve959.py` and `fix970b/resolve957.py`. They stop if a conflict has changed. Still read every resolved hunk.
  - **What to check:** a lost window 2 is reported on every page and both API routes, and the kills between windows (900,000 for each member in the page data) never count in a figure.
- **Not tested:** part 3 with this branch (still to do); the real CDN; a late press in the app itself; Neon's pooler; production.
- **The first review's fixes (05eb0d39; these results are old):**
  - **27 new tests** (`app/_ui/MissingWindows.test.ts`) use the real tick, collector, cached event page, fight clock, "Needs you" and both API routes. All of these readers must agree. Two more checks are in `lib/late-run-limit.test.ts`.
  - **27 deliberate breaks:** all were caught, and every file was restored with the same hash. They include the old rule, one millisecond early and late, a live or killed run, stale rows, a running reading, and the old cache.
  - The runs of `pnpm check`, e2e, the pages, the combined merge and the query times were made on 05eb0d39 or 72b74fdc.
- **The second review's fixes:**
  - **Reproduced first on 05eb0d39:** a killed run that had saved every row was called missing for all four readings. Both old-cache cases were wrong once 150 s had passed. A key that changes only at the end of the 150 s still left a forced run that was killed before the limit wrong on cached pages until then.
  - **New tests:** `app/_ui/killed-windows.test.ts` tests every reading with no, some and all rows, finished, live and killed, through every reader, and from caches filled before a killed run. `app/_ui/MissingWindows.test.ts` now tests the note on the alliance-in-event, alliance history, player and fight clock pages too. `lib/public-cache.test.ts` tests shared reads that fail or are slow, and with other keys and caches. `app/_ui/admin/AdminActions.test.ts` fails if either deletion warning is removed.
  - **Load (150 views at once, local Postgres 18 with a 100-connection limit, invented data):** `05eb0d39` against `f96e7ddb`, whose app code is the same as `9016a6d0`'s. Not run again after the merge with #957. On `/events/2`, in the 150 s after a reading closed, 150 views made 300 window reads before and 11 after (one server), or 300 and 16 (two servers), with no refusals either way. With 300 views, before had 140 (one server) and 163 (two servers) answers of 500; after had none. Open pages that refresh together: other pages (compare, fight clock, alliance in the event, alliance history) reached the connection limit both before and after and showed "Data temporarily unavailable"; this branch did not change that. The real-app checks (`fix970b/real2.sh`, 41 lines) named a window 2 that never ran on the event page, compare and both APIs, with one and two servers, and open pages refreshed 150 s after the limit.

## Open issues

- **A forced run of window 1's End close to 12:15 can lose saved rows.** It deletes them before it reads, and the limit can then stop its reads. This is a risk when it starts less than about 100 s before 12:15. The README says not to take a saved After again in the last 5 minutes. Part 3 fixes it.
- **A forced run that fails can lose saved rows for good.** It deletes them before it reads. If it fails within the 45 minutes, it can be tried again only until the limit, and after that the deleted rows can't be recovered. The README warns about this. Until part 3 changes it, check with the orchestrator before accepting either question for these events.
- **The reviewer's two cases** (retries at 10:00 of a Start and an End with one failed alliance) are now refused, and so is the same retry when no alliance was read, a retry of an abandoned or killed first run, and a late first run. Before the limits, the two cases were accepted. The End retry was right in the gap (3) but gave 3,312 in window 2 for both alliances (right: 12). The Start retry gave −3,006 in the gap and 303 in window 2 for the retried alliance, and 3,312 in window 2 for the other.
- **Part 3 can't remove these limits.** As designed, it would not stop these late reads: a failed alliance has no data to protect, and an answer read at 10:00 is fresh when it arrives.
- **A Start can still count kills from its fight.** Window 1's fight starts at 00:10 and window 2's at 12:30, but a Start may begin until 00:45 or 13:00. The fight's start in window 2 is not stored, so there is no rule for it (#960). `stale=1` on a Start is refused from the event's own start (D63).
- **An answer can arrive after the limit** when its run began in time. No new rule was added.
  - **There is no guaranteed latest time.** If nothing is slow, a running process ends its `/v1` reads by about 46 min 40 s after the due time. #970 alone can't guarantee that: the 100 s start after the claim is written. In the review's test, a claim at exactly 45:00 whose write took 10 minutes read every alliance at 55 minutes.
  - **#959** counts the 100 s from the claim's time. A run that stalls past them before its reads sends no `/v1` call, and once another run has taken over, the old run's writes are refused. Each server still uses its own clock. A process that freezes just before or during a write can still store that row when it wakes, unless another run has taken over or the database ended its transaction. The platform's limits (120 s for `/api/snapshot`, 300 s for `/api/tick`) are function settings, not a guarantee of when an answer is read or stored. D160, "Late answers", has the details.
  - **Risk:** kills from after the limit. In the usual case, that is up to about 100 s more than the approved 45 minutes, but a slow write can add more. Cutting a run off at 45 minutes would lose more data.
  - **Recommendation:** keep it as it is. If the owner wants a strict limit, first ask whether losing the readings in progress is acceptable.
- **When window 2's End never ran, Discord says nothing.** No message is sent or edited, so the Start's message can't get a warning. If that End ran and failed, the usual failure messages are sent. If it was killed, the final messages may be missing. **For the owner to choose:** a new message, an edit of the Start's message, or nothing. Nothing was built.
- **The note covers only stored windows.** Missing times are never guessed. An event with no stored window, or only one, has no limit in the claim, so nothing is ever called lost. Its figures are still blank when a reading between its windows is missing. With two or more stored windows, a saved row of a window that isn't stored adds no note.
- **If the stored window times are changed directly in the database,** the shared list keeps the old times until the next run or other public data write, or for up to an hour and one more view. A note could then be early or late. Change them well before the event, then check **Schedule** on /admin and the event's stored times.
- **Small limits of the note:**
  - Between a claim's time and the moment its row is written, no reader can see that run. The note can then appear too early, until the row is written.
  - A tick's run that is still reading after 150 s is called missing or interrupted. If it then saves every alliance, the note goes away.
  - Readers don't agree about a killed run's saved rows. The note says that figures can leave out part of the event, but it doesn't say which ones. Making them all agree needs changes to many readers.
  - For up to 5 s, a view can share a read that began before it, but never before the last reading closed.
  - A page without JavaScript, or one that the browser restores with Back, can show the old state until it is refreshed.
  - If the database can't be reached, pages that need a new read (in the 150 s after a reading closes, or the first view after each change) say that the data is unavailable.
- **Follow-ups (not built):**
  - A test of the note on compare.
  - /admin help for the error `window 2 was due`. It now says to send the details to the maintainer, which is safe.
  - "Window 1, 2 has no usable Start or End" needs a plural. Its 17 languages make it a separate change.
  - Kills by time says "KvK" for Origin of Chaos.
  - #959's takeover text: "Check the newer run on the Runs page. Press again only if it's still needed and allowed."
  - A Discord update when window 2's End never ran (above). Not built: the owner hasn't decided.
  - When a whole event is lost, its page still says "Not updated yet" and "Nothing recorded yet" below the note.
  - The fight clock can scroll sideways at 360 px when readings are off the 15-minute grid (#964). It did so before this change too.
  - Old cached data in the other shared reads (D143).
  - #960.
  - A manual round's "Record again" confirmation says that the press replaces the snapshot. It doesn't say that the old data is deleted first.
  - "{count} alliances in this snapshot are stale" needs a singular, and its call count doesn't include alliances that failed or were never read. Both were there before.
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

- **Refused later than that:** retries, forced runs, `stale=1`, and first runs from ticks or admins. A refused claim changes no reading and sends nothing. (A press can still create a missing event row, and a tick writes its heartbeat row.) A tick that arrives before 45 minutes but claims after them used to run, and is now refused.
- **Still allowed:** early Ends of window 1, all runs up to and including exactly 45 minutes (a tick only chooses a reading before 45), and all late runs of KvK, other one-window events, manual rounds and rehearsals.
- **Not covered:** late rows already saved (#960), kills at the start of a fight, and answers that arrive late (both above).
- **What can be lost:** any reading that does not begin in time, and any failed or stale alliance not read again in time. Nothing on /admin recovers them, including in window 2 if its tick fails.
- **The old local drafts** (9ca9921e, 67997066 and 000e391c) are replaced by commits 5 and 6. Never use them: they let a late tick run.

## Next

1. **Before release:** the coordinator checks that production's `SNAPSHOT_WINDOW_MIN` is 45 (/admin → **Schedule** shows it). If it is not, the release waits for the owner. When the event's row exists, check its stored window times too: the owner may still change them. **If the owner sends times with less than 45 minutes between window 1's End and window 2's Start, stop and ask before using them.** In the review's test, with a 10-minute gap and no End for window 1, window 2's Start ran 35 minutes late. Today's gap is 11.5 hours, and no rule was built for this.
   - **While old and new versions run together, and after a rollback,** the old version still accepts late runs. Until production has served the new version for at least 5 minutes, don't press Before or After or run `tick.yml` with `before` or `after`. After a rollback, don't press them for such an event until the fix is live again and has served production for 5 minutes. First runs from the scheduler must still run.
2. Review and release this PR with its group, outside event and rehearsal times and with no run open. Follow D160's, D133's and, if it is in the same release, D43's steps. Use the longest wait: 5 minutes with #959.
   - **Mixed versions:** once the event has a list, either version's window 2 Before reads it. If it has none, the old version's Before reads nothing, and no tick runs it again. So don't release during an Origin of Chaos. First runs must still run during the release and after a rollback. There is no migration.
3. Part 3, starting with the list of readers. It must keep both 45-minute limits.

**Analytics plan:** no change. No event, property or funnel step was added or changed.

## Limits after the wait (merge of dev with #959 and #987, 2026-11-29)

Owner's answer on #951, point 2 of "1 sim 2 sim 3 sim": "for Origin of Chaos, forced and `stale=1` runs also check the approved limits again after the wait (45:00 for every window, and 12:15 for window 1's End)."

- **Merge of `origin/dev` at 0482e7b5** (#959, #987, #957, #984, #985), commit 782bd9fd. 13 conflicts; both sides kept in each: `.claude/rules/collector.md` (both rules), `app/_ui/public-reads.ts` (#984 dropped `searchPlayers`; the window-gaps import stays), `lib/collector-claim.ts` (all reasons: `lost`, `waited` and the four window reasons; the claim returns a `RunClaim` and takes the windows), `lib/collector.ts` (the windows read before the claim, then `newRun` with the claim), `lib/collector-ids.ts`, `lib/repo/events.ts`, `lib/repo/index.ts`, `lib/repo/memory.ts` (`setFirstAllianceIds` takes the claim, then the window, and writes inside `claimedWrite`), `lib/run.ts` and `lib/copy-admin.ts` (all codes and texts), `lib/tick.ts` (idle for `snapshot_taken_over` and `retry_too_late`), `lib/event-list.test.ts` (dev's new test, this branch's two window tests; the in-memory test passes a claim), `lib/public-cache.test.ts` (both imports). #987's two Postgres tests got `lateAfterMs` and `windows: []`.
- **The check** (`lib/repo/claim.ts` `guardedTakeoverLock(id, limits)`, called only for forced and `stale=1` re-runs). The limits are computed in `lib/collector-claim.ts` `lateLimits` from the stored windows, before the statement, and bound as parameters; a limit that does not apply is left out, so a one-window event gets #987's SQL unchanged:

  ```sql
  case when (select pg_advisory_xact_lock(951::int, $id::int)) is not null
    then clock_timestamp() - statement_timestamp() <= $40000::int * interval '1 millisecond'
     and clock_timestamp() <= $lateAfter::timestamptz   -- due time + SNAPSHOT_WINDOW_MIN; only with several windows
     and clock_timestamp() < $closesAt::timestamptz     -- window 2's Start; only for window 1's End
    else false end
  ```

- **Refusal reason:** `refusedClaim`'s extra read, when the row is unchanged, compares this server's clock with the same limits: `window_closed` from 12:15, `retry_too_late` after 45:00, else `snapshot_waited_too_long`. Existing /admin texts. The check before the statement now uses the same `lateRefusal`, with the same boundaries as before (exactly 45:00 allowed, 12:15 refused).
- **Tests** (`lib/claimed-writes-postgres-pauses.test.ts`, real clock, a write's shared lock held, the 40 s limit sent as 4 s): a forced re-run whose 45:00 falls 1.5 s after the claim and that gets the lock at 3 s is refused as `late-retry` and the snapshot row and saved row are deeply equal before and after; with 10 s left it claims and drops the rows; an event with one window, 5 hours after its End, with the same wait, claims. A `stale=1` re-run of window 1's End whose 12:15 falls 1.5 s after the claim is refused as `window-closed` and changes nothing; with 10 s left it claims.
- **Results:** the Postgres claim files on local Postgres 18 with the Neon driver through the bridge: 21 of 21 passed, none skipped (14 + 7, 3 of them new). Deliberate breaks, each restored and its SHA-256 checked: no 45:00 check in the statement (1 test failed), no 12:15 check in the statement (1 failed), the late refusal labelled `waited` (2 failed). Related tests: 1,970 passed, 21 skipped (the Postgres files, which need `CLAIM_TEST_DATABASE_URL`), 1 failed and then fixed: `lib/window-one-end-limit.test.ts` "decide nothing for a third window" forced a re-run on a fake clock of 2026-11-07 while PGlite's `clock_timestamp()` is real, so the new check saw it hours late. The test now starts its clock at the real time. Any later test that forces a re-run in an event with several windows on a fake clock needs the same. Local e2e not run (CI runs it).
- **Not proven:** the label uses this server's clock and the statement the database's; a clock difference larger than the statement's round trip can label a late refusal `snapshot_waited_too_long` (nothing stored differs). Neon and its pooler are not tested. Between this check and the reads there is still no new limit (#987's open issue), so a re-run that got the lock at 44:59 reads after 45:00.
- **PR #970 body lines that need changing:** line 5 and line 6 (add: forced and `stale=1` re-runs are checked again after the lock wait, in the takeover statement); line 10 ("one check in the claim" is now two for forced and `stale=1` re-runs); line 15 (the 40 s guard and the limits after the wait are in; deletion before reading remains); lines 20 to 23 and 25 (new results on the merge commit: the Postgres claim tests, the breaks and `pnpm check` below; the test merge with `42b8fb66` is replaced by the real merge of dev); line 28 (#959 and #966 are merged; only the merge order with nothing else remains). Add a line: "Part of #987's release condition: the limits joined the guard" and the merge commit.

What was missing from the task prompt? It did not say that a window's readings between windows are on no page, so a partial one left blank changes with no reason.

PR: (added by the orchestrator)
