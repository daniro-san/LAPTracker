# fix: the player's growth charts put every reading in its real time order (issue 962)

For the PR body: Closes #962. Size S: it restores intended behaviour, with no new query, migration or decision. Analytics plan: no change, because no event or property changes.

## Built

- **Cause.** `dayDate` (`app/_ui/format.ts`) turns a server day into noon UTC so that its date can be written. On `dev`, `GrowthCard` (line 108) also used it as each daily read's place in time, and sorted the daily reads with the events' Start and End. Noon UTC is 10:00 ST, so a read taken at 23:37 ST was placed at the Start and before the 14:00 End. `playerGrowth` (`app/_ui/PlayerDossier.tsx`) had each reading's time and did not pass it on. No decision asks for noon.
- **Fix.**
  - `playerGrowth` passes each daily read's `at` (`source_updated_at`) and orders the reads by it, then by day when two times are equal.
  - `GrowthCard` places each daily read at that time.
  - `LineChart` points can have a separate `day`, which is what their date shows. A read from 23:37 ST keeps its own day on a viewer's clock where that time is already the next date. A daily read never shows a time.
- **Where the chart starts (second commit, after the review of `b172e18b`).** The chart now starts at the range's first daily read, where the change line starts. `GrowthCard` draws an event reading only when its data is from that read's time or later. Before, it drew them from 00:00 UTC of the first day. Once that day's read moved to its real time, the event's Start came first.
  - Event readings from before the first daily read are not drawn and are not steps. A window that began before that read starts there, and one that ended before it is not drawn.
  - Only the player page passes event readings (`marks`) and windows (`bands`).
- **The event note (third commit, after the second review).** The note under the might chart listed the player's last six events, whatever the chart drew. `GrowthCard` now gives `note` the windows it draws on that chart, each with its own Start and End, and the player page passes them to `EventNote`. A window cut at the chart's start keeps its real date. This is the reviewer's code; the prop's comment was updated too. Events outside the range leave the note, as dev also listed those. They stay in the player's history and Day by day. No copy or translation changes.
  - `note` is now a function. The player page, `GrowthCard`, `EventNote` and `LineChart` are server components, and `GrowthCard` calls it while it renders, so it is not passed to a client component. The alliance page, the only other caller, passes no `note`.
  - `changeLine` (`app/_ui/growth.ts`) leaves its line out when the last reading's day is not later than the first one's. Ordering by time could otherwise write "over -1 days".
- **Tests.** None depends on today's date. "Verified" lists what each one catches.

## Decisions

- **The time is `source_updated_at`**, when the game's data is from. The head, the 7-day summary, Day by day and the member history already use it (D67).
  - `daily_rosters.stored_at` and `daily_reads.started_at` say when we read or stored a roster. D67's retry moves `started_at` and can keep an older roster. A lookup can store data up to 60 minutes old (D133). `stored_at` is also empty on rows from before issue 625.
- **Missing times.** The column allows null. `isFresh` gives false for a null time, and the player query reads only fresh rows with no error and at least one member (`dailyFit`). The app's one insert into `daily_rosters` (`storeDailyRoster`) gets its rows from `dataRow`, which uses `isFresh`, and from error rows. No migration fills rows. So a usable row written by this code has a time. This comes from reading the code: production rows were not checked. The query already needed the time before this change. No time is guessed.
- **Cases.**
  - Stale rows stay out, as before.
  - A roster kept from an earlier read stays at its own time, even when that is before the End.
  - Events across midnight, and days with several events, use the same time order. An event across midnight is tested only at the chart's start; a day with several events has no test of its own.
  - When a daily read and an event reading have the same time, the event reading comes last, as in `playerProgress`.
- **The alliance growth chart is unchanged.** It has only daily reads, one per day, and the rest of its page also goes by `read_day`. Placing its points by data time while its head goes by day could make them disagree.
- **No decision changes**, so no decision note. D158 rule 4 does not set the order.

## Deviations

- Saturday and Monday used a temporary clock shift that is not committed (see Verified).

## Verified

All data is invented. No upstream call was made.

- **Reproduced on unchanged `dev` (`40ff8bb1`)** with a production build on the real date, Sunday 2026-11-29: `public.spec.ts:140` failed on phone and wide with the issue's values.
- **Before and after, player page, Sunday:**

| Place                         | Before                                                  | After                            |
| ----------------------------- | ------------------------------------------------------- | -------------------------------- |
| Might chart's newest reading  | 28 Nov, 14:00 · 37.0M · event reading                   | 28 Nov · 40.7M                   |
| Might steps, newest first     | End 37.0M, Start 40.0M, daily 40.7M                     | daily 40.7M, End 37.0M, Start 40.0M |
| Might chart's accessible name | ends with 37.0M on 28 Nov                               | ends with 40.7M on 28 Nov        |
| Kills chart's accessible name | ends with 1.09M on 28 Nov                               | ends with 1.04M on 28 Nov        |
| Head and Day by day           | 40.7M and 1.04M                                         | the same                         |
| Change lines (30d)            | +650K and +39.0K over 13 days                           | the same                         |
| Alliance chart                | 28 Nov · 297M                                           | the same                         |

- **Screenshots of `b172e18b`** were replaced by the second commit's, below.
- **The order test on `b172e18b`.** With noon put back, it failed on the read between the Start and the End, and the file's hash matched after it was restored. The second commit's checks, below, cover every test.
- On `b172e18b`, `pnpm vitest related --run <changed files>`: 26 passed. `pnpm check`: exit 0.
- **Full e2e, phone and wide, production build of `b172e18b`:**

| Server date  | Clock          | Result                             | `public.spec.ts:140` |
| ------------ | -------------- | ---------------------------------- | -------------------- |
| Sun 29 Nov   | real           | 128 passed, 11 skipped             | passes on both       |
| Mon 30 Nov   | moved +24 h    | 128 passed, 11 skipped             | passes on both       |
| Sat 28 Nov   | moved −24 h    | 126 passed, **2 failed**, 11 skipped | passes on both       |

- **The two Saturday failures**, both on phone: `public.spec.ts:367` and `self-report.spec.ts:21`. In each, the guard that checks answers for private fields could not read one answer ("unreadable answer"): `/events/1/alliances/900404?_rsc=…` and `/api/w/irt/members/9003032`. It found no private field.
  - Each passed when run alone on the Saturday clock with this fix.
  - The full Saturday suite on unchanged `dev` passed (128 passed, 11 skipped), so these failures were **not** seen on `dev`.
  - By import search, no file in `app` outside the player, alliance, balance and Me pages uses the changed components, and the two answers come from other routes. This was not traced further. The full Saturday run was not repeated by this agent.
  - **From the independent review, not repeated here:** leaving a page before its answer finishes gives the same "unreadable answer" error, on `dev` too (10 of 10 times). All 10 answers that had finished first could be read. In the reviewer's full Saturday runs, these two tests did not fail. This PR and `dev` each had the same single timeout ("a's desk"). It passed alone on this PR, and was not run alone on `dev`. `docs/handoff/feat-907-desk-header.md` (#948) records the first one: `public.spec.ts:367` could not read `/events/1/alliances/900404` once in its 600-test mixed run, and passed 10 of 10 alone.
  - The load average was about 28 in the failed run. The original traces were overwritten, so nothing proves what caused these two failures: neither load nor leaving the page early. The review found that they do not block the merge.
- **On unchanged `dev`, `public.spec.ts:140` also passes on the Saturday and Monday clocks**, so the old failure showed only on the Sunday run.
- **How the clocks were moved.** A preload moved `Date` in the Playwright runner, its workers and the seed, and in `next start`. A page script moved it in the browser. In this agent's own Postgres cluster, `public.now()` was placed ahead of `pg_catalog.now()`. A probe on the Monday clock found the runner, seed, browser and database within one minute of each other. A log written inside `next-server` showed the moved date on Monday and Saturday. The probe's first version failed on both clocks because it compared the HTTP `Date` header, which stayed on the real date. That check was replaced with the seed's time, and the server was checked with the log instead. The new probe was not run on Saturday. The moved runs used the same build as Sunday.
- **Cost:** no new query or column. The cached player entry already had each reading's `at`. Cache keys include the deployment id, so an old entry is not read by a new deployment.

### Second commit: the chart and its change line start together

- **Reproduced first.** On the `b172e18b` build on Sunday 2026-11-29, the 7-day player page had the values below. The new tests for Sunday's 7-day, Tuesday's 30-day and Saturday's 90-day pages also failed before the fix. The steps had the same difference as the accessible name.

| 7-day player page, Sunday     | `dev`                                    | `b172e18b`                               | Now                                      |
| ----------------------------- | ---------------------------------------- | ---------------------------------------- | ---------------------------------------- |
| Might chart's accessible name | 40.3M on 21 Nov, 37.0M on 28 Nov         | 40.0M on 21 Nov, 40.7M on 28 Nov         | 40.3M on 21 Nov, 40.7M on 28 Nov         |
| Might change line             | +350K over 7 days                        | +350K over 7 days                        | +350K over 7 days                        |
| Might chart's oldest step     | 21 Nov · 40.3M                           | 21 Nov, 10:00 · 40.0M · event reading    | 21 Nov · 40.3M                           |
| Kills chart's accessible name | 1.02M on 21 Nov, 1.09M on 28 Nov         | 1.00M on 21 Nov, 1.04M on 28 Nov         | 1.02M on 21 Nov, 1.04M on 28 Nov         |

  The 30-day page is the same as on `b172e18b`: its seeded range starts on 15 Nov, with a daily read.
- **All combinations.** A temporary test tried 7 weekdays, 3 ranges, Starts at 09:40, 10:00 and 10:20 ST, and 3 time zones (189 cases, with Saturday events). It compared the accessible name, the change line, the first date under the chart and the line's left end. With `b172e18b`'s rule, 27 did not match: every case whose range starts on an event day. With the fix, none. The oldest step was checked in the browser.
- **What each test catches.** Each rule was broken on its own, the three test files were run, and the file was restored. The SHA-256 matched every time.

| Rule broken                                             | Tests that failed                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------- |
| each read placed at noon                                | the order around an event; the chart's start                        |
| event readings from 00:00 UTC of the first day (`b172e18b`) | name and change line on all three days; the chart's start       |
| every event reading drawn                               | the same four                                                       |
| ended windows drawn                                     | the chart's start                                                   |
| an open window not cut at the chart's start             | the chart's start                                                   |
| day order instead of data time                          | daily reads by their data's time                                    |
| the daily read last on equal times                      | the event reading after a daily read of the same time               |
| a daily label with a time                               | the daily label (`LineChart.test.ts`)                               |
| a daily label from its data's date                      | the daily label; the order around an event; name and change line on all three days |
| a change line over -1 days                              | the omitted change line (`growth.test.ts`)                          |

  The third commit replaced the test called "the chart's start" in this table (see below). At first, no test failed when ended windows were drawn: the test did not read a negative width. The test was corrected, and all ten breaks were run again. The table is from that second run. The Saturday, Sunday and Tuesday tests use Starts at 09:59, 10:00 and 10:01 ST.
- `tsc` first failed on a type in the new `LineChart` test helper. It was corrected. Then `pnpm vitest related --run <changed files>` passed (33), and `pnpm check` exited 0 (2525 passed, 4 skipped).
- **Full e2e once, real date (Sunday 2026-11-29), phone and wide, a new production build:** 128 passed, 11 skipped, no timeouts. `public.spec.ts:113`, `:130` and `:140`, the player page's tests, passed on both. No e2e test changed, so none was run on its own. No Saturday or Monday run was made for this commit; its unit tests cover Saturday, Sunday and Tuesday. Before these runs, the `now()` override was removed from this agent's cluster.
- **Screenshots** of the player page's growth card, 7d and 30d, at 360, 640 and 1280 px, light and dark: all 12 were opened and looked at, and are drawn correctly. None of the 12 page views scrolls sideways. The recorded texts are the same at every width and theme.
- **Other charts.** On the `dev` (`40ff8bb1`) and new builds, with the same seed, the HTML of the alliance growth card (7d, 30d and 90d), the balance trend and the Me progress section is byte-identical. The balance page's flag (`server-balance`) was turned on through a temporary config, because the suite leaves it off. The first try stopped at that page's 404.
- `origin/dev` (`33fcf447`, docs only) was merged with a merge commit.

### Third commit: the event note lists only the events drawn

- **Reproduced first** on a production build of `5cc0ee51`, with an invented new player. Their first event (Start 39.0M, End 36.0M) and first daily read are on 21 Nov, and their reads end on 23 Nov. The values are the same at 360 and 1280 px, light and dark. `dev` was not built again for this table.

| Page                         | Dots and windows on each chart | Note on `5cc0ee51`            | Note now              |
| ---------------------------- | ------------------------------ | ----------------------------- | --------------------- |
| New player, 7d, 30d and 90d  | 0 and 0                        | "…as hollow dots: 21 Nov"     | no event line or symbol |
| Sunday's 7d page             | 2 and 1                        | "…as hollow dots: 21 Nov, 28 Nov" | "…as hollow dots: 28 Nov" |

  The sentence that war events cost might stays. The new player's Day by day still lists both event readings. The charts, names and change lines are the same on both builds.
- **What the tests catch.** Each rule was broken on its own, the three test files were run, and the file was restored. The SHA-256 matched every time. One test replaces "the chart's start". It covers the new player in all three ranges, an event that ends exactly at the first read, and one that crosses midnight and is cut. The second commit's ten breaks were run again, and at least one test failed for each.

| Rule broken                                             | Tests that failed                                     |
| ------------------------------------------------------- | ----------------------------------------------------- |
| the note gets every event                               | events drawn and noted; events inside the range       |
| the note gets the cut windows, not their own dates      | events drawn and noted                                |
| an event reading at the first read's time is left out   | events drawn and noted                                |
| a window that ends at the first read is left out        | events drawn and noted                                |
| equal times keep no day order                           | daily reads by their data's time, then by their days  |
| equal times in reverse day order                        | daily reads by their data's time, then by their days  |

  The unit tests render `GrowthCard` with the same kind of `note` as the player page, not the page itself. With the page passing every event again, ESLint failed (`drawn` is not used), so `pnpm check` would fail. The page was restored, and its hash matched.
- `pnpm vitest related --run <changed files>`: 16 passed. `pnpm check`: exit 0 (2526 passed, 4 skipped).
- **Full e2e once, real date (Sunday 2026-11-29), phone and wide, the suite's own new build:** 128 passed, 11 skipped, no timeouts. Then the player page's tests (`public.spec.ts:113`, `:130` and `:140`) on the same build: 6 passed. `next build` was never run on its own.
- **Screenshots** of the growth card for the new player (7d, 30d and 90d) and Sunday's 7d page, at 360 and 1280 px, light and dark: all 16 were looked at, on two contact sheets. The chart and the note agree. No page scrolled sideways, and the browser reported no console or page errors.
- **Other charts.** The HTML of the alliance growth card (7d, 30d and 90d), the balance trend and the Me progress section is byte-identical to the HTML saved from the `dev` build (`40ff8bb1`) for the second commit. `dev` was not run again. It was saved before the new player's rows were added.
- **Not checked:** Tuesday's 30-day page in a browser (the seed has 14 daily reads; the tests cover a range with an event outside it), Saturday and Monday e2e runs, and this commit together with #936, #945 or #957.

### Places checked

Except where "Verified" says so, these were checked by reading the code. They use `source_updated_at` unless a row says otherwise.

| Place                                                                                       | Order it uses                                         | Result                  |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------- |
| Player growth charts: line, dots, steps, `#at-growth-…` links, accessible names, peak date (`GrowthCard.tsx:101`, `PlayerDossier.tsx:105`) | noon UTC of the day before this fix | **fixed** |
| Player head, 7-day summary and Day by day (`player-progress.ts:159`)                        | data time                                             | not affected            |
| Member history list and cards (`member-history.ts:193`, `:233`)                             | data time                                             | not affected            |
| Merge simulator (`merge.ts:66`)                                                             | data time; the daily read on a tie                    | not affected            |
| Might unchanged, on /admin and in the Friday message (`might-unchanged.ts:131`)             | data time                                             | not affected            |
| Desk's newest roster of any kind (`workspace-any-roster.ts:111`)                            | data time                                             | not affected            |
| Desk recruit check (`recruit-check.ts:109`)                                                 | `playerProgress` readings' times, with the player's trail | not affected        |
| Insights KvK recovery and the debrief (`insights-kvk.ts:97`)                                | days after the KvK, and data time after the End's start | not the same cause; a follow-up below |
| Me recovery line (`me-parts.ts:143`)                                                        | day after the event's day                             | not the same cause; a follow-up below |
| Me charts (`MeSections.tsx:36`)                                                             | noon UTC, daily reads only, one per day               | not affected            |
| Alliance growth chart and head (`alliance-page.ts:129`, `:141`)                             | `read_day`, daily reads only                          | not affected            |
| Server balance trend (`lib/balance.ts:136`)                                                 | `read_day` order, placed at the day's newest data time; daily reads only | not affected |
| Statement, recruiting, joins and leaves, flow, server players (`lib/queries`)               | `read_day`, daily reads only                          | not affected            |
| Player link picture and its text (`link-card-facts.ts:74`)                                  | the newest event reading only                         | different cause; a follow-up below |

Files that use both `daily_rosters` and event snapshot tables were found with a search and opened where they order readings. Other places that use only one kind of reading, including `race.ts` and `standing.ts`, were found by search and were not read in full. Discord posts were covered through the functions above, such as `anyRoster`, not post by post.

## Open issues

- **The player link preview can show a different newest value from the page.** On the seeded Sunday, the page says Might 40.7M and Kills 1.04M, and its `og:description` says Might 37.0M and Kills 1.09M. It reads only event data (`history.current`), so this fix does not change it. D164 says the card shows "only what the page shows". The picture uses the same facts in the code, but was not opened. This is the most important follow-up.
- **Dates can look reversed.** A daily read shows only its server day. In some viewer time zones, an End labelled 29 Nov can come just before a daily read labelled 28 Nov. The order is right. No time was added to the label.
- **The End before that day's daily read arrives.** Until then, the End is the newest reading, so the accessible name and the steps end with it, while the change line ends at the last daily read. This PR does not change that.
- **A cut-off window's left edge.** A window that began before the chart's first reading is drawn from there. Its dashed left edge is the chart's start, not the event's Start.
- **The summary above the charts can start from another reading than the change line.** For the new player below, it says "+26.4% since 21 Nov" (from the event's Start), and the change line says "+200K over 2 days" (from the first daily read). The second review says that this PR does not change it.
- **An event can be in the note without its dots when its values are missing.** The window and its date come from the reading times, and a dot also needs a value. `dev` has this too. It comes from reading the code and was not reproduced.
- **Rare midnight cases.** A lookup just after midnight can store older data under the new day, which can put two daily reads in the opposite order to their days. They are drawn by data time, and the change line is left out when its last day is not later than its first. Other rare cases around midnight are unchanged.
- **e2e waits.** The guard's "unreadable answer" when a test leaves a page early is unchanged.

## Next

1. Make the player link preview use the page's newest reading, or say which event its figures are from (D164).
2. The orchestrator is opening an issue for the dates that can look reversed and the End before that day's daily read arrives. The other items in Open issues, with the two from the second review, have no issue yet.
3. `playerInAlliance` (`alliance-page.ts:211`) picks the newest row by `read_day`, but the head's newest reading goes by data time. A post-midnight lookup in one alliance with older data could make them disagree about a player who moved. This was found by reading, not reproduced.
4. The KvK recovery views leave out the KvK day's own read. The comment at `insights-kvk.ts` says it "only repeats the End read", but a read at 23:37 ST can have newer data. Check whether leaving it out is still wanted.
5. Make the e2e tests wait for an answer before they leave a page, if "unreadable answer" happens again.

What was missing from the task prompt? The e2e harness has no date option, and the seed's sessions use the database's `now()`, so moving only the app's clock is not enough.

PR: (added by the orchestrator)
