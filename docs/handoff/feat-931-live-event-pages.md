# feat-931-live-event-pages — public event pages are readable while a KvK is running

Closes #931.

## Built

Until the End has finished once, the public pages of an event use its latest stored readings. There are no upstream calls, no scheduled work, and no changes to the tick, collector, quota or reserve code.

### The audit: what each surface shows

States: **S1** only the Start; **S2** mid-KvK with a partial latest sample; **S3** after the last sample, before the End; **S4** the End run early from /admin.

| Surface | Before | After |
| --- | --- | --- |
| Live strip (`/`, event page) | S1 and S2 worked. The top three mixed readings with no times. S3: gone 2 minutes after the End was due. S4: correct, but an open page saw it only at the next slot (up to 15 min). | An older figure in the top three has its time. S3: stays and says the reading is due. A link to Kills by time. S4: within about a minute. |
| Pulse and standings | S2 worked, with each older reading's time. S3: moved under "During the event" and "At the last reading" 2 minutes after the End was due. S4 worked. Two windows: the standings counted the gap. | They carry the "So far" line and stay above the ledger until the End has a row. No gap counted. |
| Ledger | S1 to S3: the Start's figures with no change, and "Next update" named the End, not the next reading. S4 worked. | S2 and S3: latest figures and change since Start, with the time of an older one. An alliance with no reading keeps the Start's figures with the Start's time. Ranks stay the Start's and the page says so. "Next update" is the next reading. |
| Biggest changes | S1 to S3: "—" in every list. S4 worked. | S1: "No readings yet". S2 and S3: alliances and members, with the time of an older figure. No Rank tab until the End. |
| Alliance page: summary | S1 to S3: the Start only. S4 worked. | S2 and S3: the alliance's latest usable reading. The change is the one the event page's standings show. |
| Alliance page: Members | S1 to S3: the Start's list, no ± sorts, so the range worked only under Kills. S4 worked. Two windows: ± counted the gap. | S2 and S3: ± Might, ± Kills, Joined and Left against the latest reading. Level stays the Start's, with no change, because a sample has none. No gap counted, before or after the End. |
| Kills by time, server and alliance | S1: not shown. S2: worked to the newest sample, with no "So far". An alliance missing from it had no figures. The shortcuts said "→ End". A failed read counted as "Members: 0". S3 worked, with no "So far". S4: the End had its scheduled time, so "Last hour" went back from the wrong time. | S2 and S3: "So far", and shortcuts to the latest reading. The server list leaves out and lists the alliances the reading lacks, with no invented 0. One alliance uses its own latest reading, with its time. S4: the End has the time it ran. |
| War turnout so far (flag) | S2 and S3: worked with no times. Two windows: counted the gap. S4 worked. | Times on older rows, the "So far" line, no gap counted. |
| Fight clock | S1: "readings come in while this event runs". S2 and S3: the slots, with no "So far", and its link's `#live-during` target did not exist. S4 worked. It never refreshed. | S2 and S3: the "So far" line. The link's target exists, and the page refreshes. |
| Player, "Through the event" | S1: not offered (no sample). S2 and S3: the samples, then an End "no reading" that was not due yet. S4: the End had its scheduled time. Two windows: the first reading of window 2 counted the gap. It never refreshed. | S2 and S3: the "So far" line and no End row. S4: the End's own time. No change on the first reading of a new window. The page refreshes. |

Kill share vs might share still needs an End (D83). The KvK map is another PR.

### How a new reading reaches an open page

1. A run (a sample, or an End from the tick or /admin) finishes its row and invalidates the event cache and the `reads` tag (`lib/run.ts`, unchanged). Next applies this after the route has answered.
2. A visible tab asks `GET /api/events/[id]/latest` every 45 s, and again when it is shown. After each failed answer it waits longer, up to 5 minutes. Between two windows it asks only from 2 minutes before the next one. The route answers from the shared cache, so asking again reads no database, and its answer is `no-store`. Pages were already `private, no-cache, no-store`, so the CDN keeps neither.
3. If the key differs from the one the page was rendered with, `router.refresh()` updates the page in place after a random wait of 0 to 10 s. The slot timers use the same wait, and only one refresh is on its way at a time.

The Members list no longer remounts on a refresh. Its Might range used positions in the list of values, so new figures would have hidden members; `keepRange` keeps the values. A link to another filter still starts the list over. A new reading does not change a chosen range: `kills_to=end` keeps its value, and a time still ahead stays an option.

### After the review of PR 945

| Item | What changed | Test |
| --- | --- | --- |
| 2. A running End | INVARIANT `queries.end-finished-once` (`lib/queries/visibility.ts`). The End's rows show only once a run of it has finished. Until then the figures so far stay, and the page keeps asking. A finished End that is run again stays the End. | `lib/queries/end-run.test.ts` |
| 3. Load, polling only | Random refresh wait, longer waits after failures, one refresh when a tab is shown, no polling between windows, one report of an outage in 10 minutes per instance | `app/_ui/live-poll.test.ts`, `app/api/events/[id]/latest/route.test.ts` |
| 5. Manual rounds | No next reading and no polling for one. The e2e event is a scheduled one. | `lib/queries/live.test.ts`, `e2e/public.spec.ts` |
| 6. A failed sample | A slot that failed or was killed is not due any more. | `lib/queries/live.test.ts` |
| 7. Reads that disagree | The key is read before the figures, and `LivePage` compares the keys and whether each read has the End. `loadAlliance` moved to `app/_ui/alliance-page.ts`, so a test can run it. | `app/_ui/event-page.test.ts` runs a real tick between the reads |
| Player page | A player who switched, or whom only the samples list, is found in any tracked alliance. "Not in the … reading" shows only when no alliance in that reading lists them. | `lib/queries/end-run.test.ts`; the page's own note has no test |
| Early End, run again | Its time is the figures' own data time. | `lib/queries/end-run.test.ts`, `app/_ui/end-time.test.ts` |
| Late End | One text for what is next (`waitText`), never a time that has passed | `app/_ui/SoFar.test.ts` |
| Filters | The Might range never inverts. Joined and Left clear when empty. A link's `sort` applies once its figures are there. | `app/_ui/member-views.test.ts` |

Items 1 and 4, caching the alliance page's figures (the rest of item 3) and the two-window list are in PR D of the kills plan (D173). No kills rule changed.

### After the UX review

| Item | Cause and change | Commit and test |
| --- | --- | --- |
| A live page replaced by the browser's error page | Next loads the whole page when `router.refresh()` cannot reach the server. A refresh now starts only in the step that got an answer, and the random wait is before the question. Without answers the page stays, says so and recovers. | `99172697`, `48b5ca72`, `live-poll.test.ts`, `net.cjs` |
| An End that never finishes | Pages ask as usual until 60 minutes after the End's time (`SNAPSHOT_WINDOW_MIN` plus one tick, the time `/` also waits). Then they ask every 5 minutes for 60 more minutes, then stop. They say "the End has not been read". | `8ebd384c`, `6abd027b`, `end-run.test.ts`, `SoFar.test.ts`, `event-rows.test.ts`, 360 px |
| A missing alliance that is not named | The lists used the rows found, so an alliance with no row was not missing. `expectedAlliances` uses `events.alliance_ids`. One warning comes before the first name of each ranking. | `291d9907`, `coverage.test.ts`, `CoverageNote.test.ts`. **PR C replaces this one commit.** |
| Labels cut off at 360 px | The time is first in each option, in every language. | `ec79db86`, `kills-range-choice.test.ts` |
| The pulse said 12 alliances while its newest bar covered 11 | It used the highest count. It now says "11–12". | `10a10d8b`, `LivePulse.test.ts` |
| Two-window totals that do not add up | A note at the standings, the ledger and the alliance summary. | `80d50b9a`, `a3b30edc`, `so-far.test.ts`; 360 px for the pages |
| Lost place when a page updates | Three causes. (1) `1ac72211` named a field `key`, and the event pages spread it into `EventView`, where React took it as the element's key. So each new reading replaced the whole page, and each open event page refreshed at each poll. (2) The live sections moved below the ledger at the End, so they were built again. (3) Scroll anchoring does not hold in every case. `LivePlaces` and `KeepPlace` fix 2 and 3. | `c9e35c6c` with `event-page.test.ts`; `12280648` with `place.cjs` and `scroll.cjs` |

The new strings are in 17 languages (`1601f057`).

## Decisions

Recorded as dated amendments to D53, D69, D143 and D160.

- **Rankings that mix readings show the time; they do not leave the older alliance out.** The standings already worked this way. On the day's real event one sample missed 11 of 20 alliances, and leaving those out would hide half of the server. "Server kills by time" compares two named readings and never mixes, so it lists the alliances it leaves out.
- **`kills_to=end` is the live form.** The same address means the newest reading, then the End. "10:45 → 14:00" links to 14:00 while that is ahead. "Last hour" and "Last 2 hours" keep fixed times, so a shared link keeps its hour.
- **An event without an End keeps its figures so far.** The page stops polling at `SNAPSHOT_WINDOW_MIN` after the End is due.
- **A small poll instead of a page refresh every minute.** The alliance page reads the database on every view, so refreshing it every minute would add those reads for each open tab.
- **The link preview cards keep the stored figures.** They have no room for "So far".

## Deviations

- **The member list after the End changed for two-window events.** Its ± counted the gap. Without this change the figures would have jumped when the End replaced them.
- **The public API.** `/api/events` and `/api/events/[id]` no longer list an End before it has finished once.
- **`/` during an End's first run.** `homeEvent` no longer sees that End. A failed or killed first End keeps the event on `/` with its figures so far until `SNAPSHOT_WINDOW_MIN` plus one tick after its time. Before, `/` went back to the last finished event at once (PD-3).
- **Existing tests changed:**
  - `app/api/events/[id]/route.test.ts`: the two-window event's runs are now finished. Its End was still running, so it would not be served.
  - `app/api/events/[id]/latest/route.test.ts`: the key names a run and its time.
  - `lib/queries/so-far.test.ts`: its seed moved to `lib/so-far.test-helpers.ts`.
  - `lib/windows.test.ts`: between windows the event is now live and waits for window 2's Before. Before, nothing was waited for.
  - `app/_ui/event-page.test.ts`: the first load makes 3 selects, not 1, because it also reads the stored windows. The second still makes none.
  - `live`, `fight-clock` and `kills-range-choice` tests pass the new arguments. Their expected values are unchanged.
- **The e2e event is a scheduled one whose Start is `partial`.** `/` needs a `complete` Start or End (D28), so it keeps the last finished event. Workspace reads use the workspace's own alliance, and these alliances belong to none. `recapKills` takes any scheduled event in its date range, so the first full e2e run must confirm the desk specs. The suite uses the real clock, so the test picks a seeded reading, not 12:00. The unit tests and the walkthrough cover the 12:00 and 10:45 shortcuts.

## Verified

The results under "Before the reviews" are from before both reviews. The full e2e suite and the load measurements come after the kills rule (PR D).

**After the UX review**: a production build, my own Postgres and ports, a local stand-in for the tracker, invented data and the real clock, in Chrome and WebKit. The scripts are not in the repo.

- **Place.** The tests track the row someone reads in Kills by time (with and without a search), the standings with open details, the ledger, and the alliance list after typing in its search. Each was measured with and without scroll anchoring.
  - **End, before** (one run, with the `key` bug fixed): up to −1,519 px in Kills by time, about +5,660 px in the standings (their details closed), and −116 px in the alliance list.
  - **End, after:** 0 or 1 px in 60 of 60 measurements (3 runs). Details, focus and rows were kept.
  - **New sample, after:** 0 px in 40 of 40 (2 runs). I did not repeat the review's 107 px before-measurement.
  - **Scrolled 700 px down or 500 px up while the End's update was on its way:** 1 px in 8 of 8.
- **Connection**, for each of four page types and both engines. I ran it twice: once before and once after `48b5ca72`, which stopped using the browser's connection event. The results below are from the second run; the first gave the same counts. In the first run, the test also sent that event.
  - **Offline for 20 s:** kept, said so and recovered in 8 of 8. Each page made 1 or 2 polls, with no refresh or page load.
  - **Lost after the answer:** the time from the answer to the refresh's own request was 2 to 24 ms (32 measurements in the two runs, including the cut-off ones). If the connection drops then, Chromium shows its error page (4 of 4), and WebKit keeps the page (4 of 4). This limit is accepted for now. `experimental.useOffline` would cover it, but it is experimental, changes the whole app and sends a request up to every 3 s while offline. A Server Action that refreshes would be the app's first, and Next gives it the default scroll behaviour. Check again when Next has a stable option.
  - **Response cut off part of the way:** kept in 7 of 8. Chromium's fight clock was replaced.
- **Pages** at 360 px (light and dark), 640 and 1280 px in Chrome: a missing leader, a failed End, an unknown alliance list, two windows and a finished event. No sideways scroll. The missing-leader warning was 4.6 screens below the section's title and is now 0.6, above the first name, also with a search and on page 2.
- **Checks.** The first `pnpm check` failed on one test: the private-field guard found the browser event's name, which is also a protected field's. `48b5ca72` removes it from the code, and the guard is unchanged. The second `pnpm check` passed: 463 test files and 2,592 tests, with 2 files and 4 tests skipped.
- **e2e.** Only the running-event test of `e2e/public.spec.ts` was run, with the scheduled event: it passed on phone and wide. `next build` logged a database error when it refreshed an old local cache entry, because a build does not use the local database bridge. The build worked.
- **Not tested:** real phones, and the notice together with the analytics question. I did not open every screenshot.

**Before the reviews:**


- **`lib/queries/so-far.test.ts`** (PGlite, fixed times): the four states, a partial sample, a member missing from one side, two windows, an early End, live and final figures agreeing, and no private keys or map columns. Other tests cover the live shortcuts, the kept Might range, the poll route and a failed read's member count.
- **Browser walkthrough.** A production build, my own Postgres and ports, a local stand-in for the tracker and invented data. The server's clock was set to 2026-11-28, and the no-network preload logged no outside host. Playwright-core with system Chrome opened 10 pages in each of the 4 states, at 360, 640 and 1280 px, light and dark (240 screenshots). I opened 8 images (some of them crops). A script checked every page for its status, "So far" lines, sideways scrolling and console errors. It found no sideways scrolling. The only console errors were 404s; Vercel's analytics scripts and the sample badge and frame images I requested separately return 404 locally.
- **The walkthrough found two bugs, both fixed:** "Members: 0" for a failed read, and a "Next update" time that disagreed with the "So far" line.
- **Refresh.** One sample was stored by a real `POST /api/tick` 6 minutes after its slot, past the slot timers. An open event page showed it after 60 s. An End from a real `POST /api/snapshot?phase=after` at 13:37 showed after 57 s. Neither page loaded a new document. After the sample, the member search, sort, open details, scroll position and address were kept. After the End, the range's search and address were kept, and the same link showed "End · 13:37". I did not measure scroll or open details after the End. Locally, this does not include Vercel's tag propagation.
- **War-room question, answered by me from the screens.** "Who is fighting now?": the pulse shows kills per 15 minutes and opens each interval by alliance. "Who leads in kills since 12:00?": Server kills by time, then "KvK (12:00 → 13:15)", shows Ada of ELM with +743K. It also says OAK, RIV and WIL were not in that reading. No separate persona agents were run.
- **Translations:** the 12 new keys were translated into 17 languages with translate-copy. I sent 5 strings back (it 2, sv, id, fr), then stamped them.
- **e2e:** the new test passes on phone and wide. In the full run, 107 passed, 11 were skipped and 1 failed: the phone run of `desk-calendar.spec.ts`. The privacy guard could not read a desk calendar prefetch that a navigation cut off. The test passes alone (2 of 2), and this branch does not change the desk.
- **`pnpm vitest related` and `pnpm check`:** the results are in the report to the orchestrator.

## Open issues

- **A finished End has two times on its page** ("END 14:02" and "14:00 · End"), as before. Kills by time uses the scheduled time, and the owner's "10:45 → 14:00" shortcut needs it. Section 2.6 of the kills spec settles this in PR D.
- **Where this branch differs from the kills spec, for PR D.** None of this is changed here:
  - A stored row that is not on the list makes the whole list unknown. Spec 2.1 ignores that row.
  - Rankings stay when an alliance is missing, with the warning above them. Spec 2.4 removes the places.
  - `completeRange` links one latest range and does not check the 5 minutes between alliances. Spec 2.5 links the nearest ranges and checks them.
  - Standings, the strip's top three and Biggest changes mix the alliances' reading times, and the first-reading rule is still there. Spec 2.6 and section 4 remove both.
  - Unknown kills still count as 0 (D15) in the standings, turnout and Kills sort order.
  - A crashed End with `calls_used = 0` is not an End, even with usable rows. Spec 2.6 goes by a finished After with a usable row.
  - Between windows, `end` is the newest sample. Spec 2.6 makes it window 1's After.
  - Kills add up across windows. Spec 2.7 shows each window by itself, so `skipsGap` must then be about might only.
  - `kills_to` uses an earlier reading for one that is missing. Spec 2.7 gives the reason and picks nothing.
  - "The End has not been read" becomes `endFailed` for an After with no usable row. The spec has no words for an End that never ran.
  - The player timeline's change is null after a missing value or at a new window, but it still picks one row when two alliances list the player. Spec 2.3 marks those as listed twice.

- **A run again cannot keep the whole old End.** `startSnapshot` reuses the End's row, and `claim` deletes rows before the new ones are read: the failed ones (D62), the stale ones with `stale=1` (D63), all of them with `force` (D28). The pages show the rows that are left. Keeping the old End needs a change to the collector or to how an End is stored, which this PR must not make.
- **Some runs cannot be told apart.** After a first run that finished but failed, a run again looks like a finished End's, so its first rows can show. A run again after a crash that stored no calls looks like a first run.
- **An End that failed for good keeps an open page asking** every 45 s, from the shared cache.
- When the End arrives, the pulse and standings move below the ledger. I did not check scroll anchoring in Safari.

## For PR B (windows only)

The code is in `64d590fa` and `e02c82c6`. Take the parts named here, not the whole commits, because both also change live pages. Keep today's other kills rules.

| Figure | Code | Depends on |
| --- | --- | --- |
| Live standings | `64d590fa`: `Slice.between` and `windowedStart` in `standings` (`lib/live.ts`); in `lib/queries/live.ts`, `between` and `window` on the rows, `betweenSlices`, `readingsOf`, the window part of `memberGains`' SQL, and the rows between windows in `progressRows`. The call must leave between-window rows out of the Start and the End (`isBetween`). | `windowedStart` (on dev) and `betweenPairs` |
| Live turnout | `64d590fa`: `memberTurnoutSoFar` with `windowedKills` (`lib/queries/turnout.ts`) | `latestSamples` and `gapsBefore` (`lib/queries/so-far.ts`, new in the same commit) |
| Alliance page, member changes | `64d590fa`: `MemberGaps` and `memberGaps` (`lib/queries/windows.ts`), `endGaps` and `gaps` (`lib/queries/alliances.ts`). `e02c82c6`: `gap`, `viewsOf`, `inWindows`, `change` and `killsOrder` (`app/_ui/member-views.ts`), and `gaps` in `app/_ui/EventMembers.tsx`'s `Detail` type | `betweenMembers` and `betweenSlots` (on dev) |
| Player timeline | `64d590fa`: `window` on the reading, and `sameWindow` in `throughEvent` (`lib/queries/player-event.ts`). `1ac72211` later rewrote `playerEventReadings` in that file, so take the first version. | none |

Tests: "never counts what changed between the windows, in any figure so far" in `lib/queries/so-far.test.ts` (`e02c82c6`). It also tests Biggest changes, Kills by time, the alliance page's stand-in End, the wait for window 2 and, since `80d50b9a`, `skipsGap`. PR B needs only its standings, turnout, alliance `gaps` and timeline lines. Its seed is in the same file at `e02c82c6`, and in `lib/so-far.test-helpers.ts` since `1ac72211`. `lib/windows.test.ts` changed in `64d590fa` only for `dueReading` (the wait between windows), which PR B does not need. No test checks the displayed member change or its order (`inWindows`), so PR B needs one.

## Next

Follow-ups, not built:

- `/` takes an event as the home event only when one of its readings is `complete`. A KvK whose Start is `partial` does not become the home page (D28).
- The fight clock's sentence says "of the event's total" while the event runs. The "So far" line above it gives the time.
- #929 moves the alliance totals to the members basis.
- #939 (results nearer the top, filters without a reload) is built on top of this branch.

What was missing from the task prompt? That an early End was shown at its scheduled time, and that the live figures disappeared 2 minutes after a late End was due; the issue's known gaps named neither.

## Note 2026-11-29: merge of dev and PR D of D173 (#929)

A new agent took over after the stop. The branch's worktree was clean, with no running process, so nothing was restored.

### Merge (`6f390781`)

`origin/dev` (`6705d063`) merged in, not rebased. 34 files had conflicts. They were resolved to dev's window rules (#957, #970, #951) plus this branch's live pages:

- **Window figures** use dev's code: `memberGap`, `readingsOf`, `pulseOf`, the window SQL in `memberGains`, `turnoutOf` and `WindowsNote`. This branch's `memberGaps`, `GapNote` and `ledger.skipsGap` are removed (one implementation each). `lib/queries/so-far.ts` gives the alliance page's stand-in End dev's gap shape and `windows`.
- **Live pages** keep this branch's rules: the unfinished End (`queries.end-finished-once`), the End wait, `pollPlan`, `readingKey` and coverage.
- **"Through the event"** keeps this branch's reads (any tracked alliance while there is no End) and adds dev's window Befores as `base`. So window 2's first reading now changes from window 2's Before, not "no change".
- **The alliance page's loader** (`app/_ui/alliance-page.ts`) takes dev's roster change with the rows between windows.
- **`MissingWindows`** uses `RefreshAt`: dev's time-only refresh, as its own component, because `LiveRefresh` now polls an event.
- **Lint limits:** `lib/queries/progress-rows.ts` (the row reader of `lib/queries/live.ts`), `app/_ui/LedgerRow.tsx` (the ledger row of `EventView.tsx`), `NoKillShare` in `WarSections.tsx`, and `RowStatus` in the fight clock page.
- **One test expectation changed on purpose:** `app/_ui/killed-windows.test.ts` expected Kills by time to drop an End left running after it had finished once. This branch's rule (D173 point 5: a finished End never becomes a sample) keeps it as the End. Dev's `partialWindows` note for it still shows.
- **`totalsMetrics`:** an unknown kills change so far stays unknown. Before the merge, `??` showed the stored totals' change in its place.

### PR D: what reads the new figures

The switch is `D173_FIGURES_ON` in `lib/kills-switch.ts`, **off**. Neither D173 nor PR C's handoff names a switch: D173's `kills-gained-paused` is the pause after release, and PR C's handoff gives release conditions, not a mechanism. So this is the one constant the task asked for. While it is off, no page reads `lib/queries/kills.ts` and every figure is today's.

With it on, `app/_ui/event-gains.ts` (`loadEventGains`) reads `cachedEventKills(start, end)` once per event, and `lib/kills-shown.ts` applies it:

| Surface | What changes | Where |
| --- | --- | --- |
| Ledger, final and so far | Kills change = the alliance's `gain` | `comparisonRows` (`event-rows.ts`), and the live rows through the standings |
| Link cards (event and alliance) | Same rows as the page | `eventCardRows` (`event-page.ts`) |
| Live strip, standings, alliance page so far | Each standing's kills = `gain`, sorted by known gain; `killsTotal` = `server.gain` (null when the times don't allow a total); no busiest-time share | `loadProgress` → `progressWithGains` |
| Alliance page at the End | Summary kills change = `gain` | `shownOf` |

A null result (no comparable range: several windows, nothing after the Start, or an End being read again) leaves every kills change unknown, never 0. `/api/events/[id]` serves stored totals only, so it needs no change. `lib/queries/kills-callers.test.ts` is deleted, as planned.

Note 2026-11-30 (issue 1005 phase 1b, branch feat/1005-mud-1b-public): two more readers sit behind the same switch. `stepGainers` (`lib/queries/kills-steps.ts`) gives who gained kills in each sample-to-sample step, for Fighting in the mud's "fighting outside" and "fighting, place unknown" counts on the desk debrief (`kvkMudView`) and on the public event page (`publicKvkMud`, also behind the `kvk-mud` flag). While the switch is off both say the step's kills are not known. Turning it on lights them with the rest.

Note 2026-11-30 (PR D2, branch feat/929-pr-d2, docs/handoff/feat-929-pr-d2.md): the alliances' Kills tab of Biggest changes (at the End and so far), the End picture's kills block, the Discord End message's kills lines and the event page's link preview now follow the switch too. In the list below, Biggest changes means its Members tabs only. Kill share vs might share (`whoCarried`) belongs on the list as well, because it reads the turnout.

Note 2026-11-30 (PR D3, branch feat/929-pr-d3, docs/handoff/feat-929-pr-d3.md): Biggest changes' Members tabs, War turnout with kill share vs might share (event page, End picture and message, merge simulator), and the End's tracker times now follow the switch too. Still not switched: the Members list's ± Kills and Kills sort, Kills by time and its shortcuts, "Through the event", the pulse and fight clock, compare, and the alliance and player histories.

Note 2026-11-30 (PR D4, branch feat/929-pr-d4, docs/handoff/feat-929-pr-d4.md): the Members list's ± Kills and its ± Kills sort, the pulse and fight clock intervals (and the compare page's server pulse), and "Through the event" now follow the switch too. Still not switched: Kills by time and its shortcuts, the rest of compare, and the alliance and player histories.

Note 2026-11-30 (PR D5, branch feat/929-pr-d5, docs/handoff/feat-929-pr-d5.md): Kills by time (the event page's server list and the alliance page's Members list for a range other than Start to End) and its quick ranges now follow the switch too. Still not switched: the rest of compare, the alliance and player histories, and the End line on "Through the event".

Note 2026-11-30 (PR D6, branch feat/929-pr-d6, docs/handoff/feat-929-pr-d6.md): compare (alliance figures, member figures, totals and the player view), the alliance and player histories' change inside each event, and the End line on "Through the event" now follow the switch too. Every surface on this list now follows it; the switch stays off until PR C's release conditions hold.

**Not switched yet, so the switch must stay off until they are:**

- Biggest changes (`allianceMovers`, `memberMovers`), the Members list's ± Kills and Kills sort (`ownMembers` with the `both_lists` text), Kills by time (`killsRange`), War turnout, the pulse and fight clock totals (`serverGain`), "Through the event" (`playerSteps`), compare, the alliance and player histories, the event and alliance pictures' kills lines, and the End's Discord message and image.
- Per-window figures for events with several windows (D173 point 6): today a null result hides the whole-event change, and nothing shows each window's.
- The texts for statuses and reasons (`not_newer`, `times_apart`, `overlap`, `both_lists`, no finished End). PR C's handoff has EN, PT-BR and FR; none is in `lib/copy.ts` yet, so none needed translate-copy.
- The `*` split still uses the stored totals' change. D173 keeps it, labelled as explaining the total, which needs `alliances[].split` and new words.
- The `kills-gained-paused` flag and its outage setting (D173 point 8).
- Patch notes: none, because nothing people see changes while the switch is off.

### Verified

- **Merge:** `pnpm typecheck` passed. `pnpm vitest related --run` on the 42 files I edited: 2,370 passed, 23 skipped, 4 failed. The 4 were merge expectations (a mock of the old `LiveRefresh`, the gap shape, window 2's first change, the killed End above), fixed, and their files passed. The files changed after that (the lint splits): 632 passed, 23 skipped.
- **PR D:** `app/_ui/event-gains.test.ts`, 4 tests on PGlite with invented data, through the pages' own loaders and the D143 cache. At the End, the cards' and alliance page's kills equal `eventKills` (+100, +60, +30): a stayer counts, a leaver takes nothing away, a joiner's 5M lifetime kills, a switcher and an unknown value add nothing. While live, the standings equal `eventKills` to the newest sample, the alliance it missed has no gain, not 0, and `killsTotal` equals `server.gain`. Across two windows there is no kills change. With the switch off the stored totals' change stays.
- **Deliberate breaks, one per rule, 7 of 7 caught** by an assertion: the switch ignored, the ledger keeping the totals' change, standings keeping their kills, the server total on the old rule, an unknown gain as 0, the alliance page without the gains, and the live view without them. Each file was restored and its hash checked.
- **PR C's cases** (`lib/kills*.test.ts`, `lib/kills-reference.jsonl`): no file of the calculation or the reader changed except the reader's header comment, so they were not run separately. `pnpm check` runs them.
- `pnpm check` and the running-event e2e: in the report to the orchestrator.

### Next

- Switch the surfaces listed above to the same `loadEventGains` result, with the texts translated, then the pause flag.
- Turn `D173_FIGURES_ON` on only when PR C's handoff § "D can be released only when all of this is true" holds: V2 has passed, and the report proves every End.
- The shortcut and time rules of PR C's "D must" list (fixed-time shortcuts never use the End; tracker times instead of run times) are not built.

What was missing from the task prompt? Whether "finish PR D" meant every surface in PR C's "D must" list in this PR, or the event pages first behind the switch. I built the second, and listed the rest.

**Note 2026-11-30 (feat/941-side-and-kvk-preset):** the KvK quick range is now 12:00 → 16:00 ST, from `event_at_utc` and `KVK_EVENT_MIN` (D69 amendment 2026-11-30); `KVK_WINDOW` is gone.

PR: (added by the orchestrator)

**Note 2026-12-01 (feat/929-d173-switch-on, docs/handoff/feat-929-d173-switch-on.md):** `D173_FIGURES_ON` is now true, with the `kills-gained-paused` pause, the `*` split of Total kills' change and the KvK matchup on D173. The "Not switched yet" list above is out of date: every item on it is switched.
