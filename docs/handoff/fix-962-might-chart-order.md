# fix: the player's growth charts put every reading in its real time order (issue 962)

For the PR body: Closes #962. Size S: it restores intended behaviour, with no new query, migration or decision. Analytics plan: no change, because no event or property changes.

## Built

- **Cause.** `dayDate` (`app/_ui/format.ts`) turns a server day into noon UTC so that its date can be written. On `dev`, `GrowthCard` (line 108) also used it as each daily read's place in time, and sorted the daily reads with the events' Start and End. Noon UTC is 10:00 ST, so a read taken at 23:37 ST was placed at the Start and before the 14:00 End. `playerGrowth` (`app/_ui/PlayerDossier.tsx`) had each reading's time and did not pass it on. No decision asks for noon.
- **Fix.**
  - `playerGrowth` passes each daily read's `at` (`source_updated_at`) and orders the reads by it, then by day when two times are equal.
  - `GrowthCard` places each daily read at that time.
  - `LineChart` points can have a separate `day`, which is what their date shows. A read from 23:37 ST keeps its own day on a viewer's clock where that time is already the next date. A daily read never shows a time.
- **Effects of the new places.**
  - The first reading in a range can now be an event's reading from the first day. An event window that starts before the first reading is drawn from that reading, so it does not go past the chart's left edge. A window that ends before the first reading is not drawn.
  - `changeLine` (`app/_ui/growth.ts`) leaves its line out when the last reading's day is not later than the first one's. Ordering by time could otherwise write "over -1 days".
- **Tests.** `PlayerDossier.test.ts` draws a daily read before the Start, between the Start and the End, and after the End. It checks the drawn order, the readout, the accessible name and the day label. `growth.test.ts` checks the omitted change line.

## Decisions

- **The time is `source_updated_at`**, when the game's data is from. The head, the 7-day summary, Day by day and the member history already use it (D67).
  - `daily_rosters.stored_at` and `daily_reads.started_at` say when we read or stored a roster. D67's retry moves `started_at` and can keep an older roster. A lookup can store data up to 60 minutes old (D133). `stored_at` is also empty on rows from before issue 625.
- **Missing times.** The column allows null. `isFresh` gives false for a null time, and the player query reads only fresh rows with no error and at least one member (`dailyFit`). The app's one insert into `daily_rosters` (`storeDailyRoster`) gets its rows from `dataRow`, which uses `isFresh`, and from error rows. No migration fills rows. So a usable row written by this code has a time. This comes from reading the code: production rows were not checked. The query already needed the time before this change. No time is guessed.
- **Cases.**
  - Stale rows stay out, as before.
  - A roster kept from an earlier read stays at its own time, even when that is before the End.
  - Events across midnight, and days with several events, use the same time order. They have no test of their own.
  - When a daily read and an event reading have the same time, the event reading comes last, as in `playerProgress`.
- **The alliance growth chart is unchanged.** It has only daily reads, one per day, and the rest of its page also goes by `read_day`. Placing its points by data time while its head goes by day could make them disagree.
- **No decision changes**, so no decision note. D158 rule 4 does not set the order.

## Deviations

- The handoff reports the 7-day range below instead of changing which event readings it includes.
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

- **Screenshots** were taken on production builds at 360 and 1280 px, light and dark, for the player page (30d and 7d) and the alliance page. The after run measured no sideways scroll on any of its 12 page views. Five player images were opened and looked at: before at 360 light; after at 360 light, 1280 light, 360 dark (7d) and 1280 dark (7d). The charts are drawn correctly. The four alliance images are byte-identical before and after. They were compared by hash, not looked at.
- **The new test catches the old order.** With noon put back in `GrowthCard`, the new `PlayerDossier` test failed on the read between the Start and the End. The test stops at its first failed check, so the case after the End was not reached in that run; the e2e failure on `dev` covers it. The file was restored, and its SHA-256 matched (`fb982076…`). The `growth.test.ts` test was not checked this way.
- `pnpm vitest related --run <changed files>`: 26 passed. `pnpm check`: exit 0.
- **Full e2e, phone and wide, production build of this fix:**

| Server date  | Clock          | Result                             | `public.spec.ts:140` |
| ------------ | -------------- | ---------------------------------- | -------------------- |
| Sun 29 Nov   | real           | 128 passed, 11 skipped             | passes on both       |
| Mon 30 Nov   | moved +24 h    | 128 passed, 11 skipped             | passes on both       |
| Sat 28 Nov   | moved −24 h    | 126 passed, **2 failed**, 11 skipped | passes on both       |

- **The two Saturday failures**, both on phone: `public.spec.ts:367` and `self-report.spec.ts:21`. In each, the guard that checks answers for private fields could not read one answer ("unreadable answer"): `/events/1/alliances/900404?_rsc=…` and `/api/w/irt/members/9003032`. It found no private field.
  - Each passed when run alone on the Saturday clock with this fix.
  - The full Saturday suite on unchanged `dev` passed (128 passed, 11 skipped), so these failures were **not** seen on `dev`.
  - By import search, no file in `app` outside the player, alliance, balance and Me pages uses the changed components, and the two answers come from other routes. This was not traced further. The load average was about 28, but load is not proven to be the cause: the traces were overwritten by later runs. The full Saturday run was not repeated with the fix.
- **On unchanged `dev`, `public.spec.ts:140` also passes on the Saturday and Monday clocks**, so the old failure showed only on the Sunday run.
- **How the clocks were moved.** A preload moved `Date` in the Playwright runner, its workers and the seed, and in `next start`. A page script moved it in the browser. In this agent's own Postgres cluster, `public.now()` was placed ahead of `pg_catalog.now()`. A probe on the Monday clock found the runner, seed, browser and database within one minute of each other. A log written inside `next-server` showed the moved date on Monday and Saturday. The probe's first version failed on both clocks because it compared the HTTP `Date` header, which stayed on the real date. That check was replaced with the seed's time, and the server was checked with the log instead. The new probe was not run on Saturday. The moved runs used the same build as Sunday.
- **Cost:** no new query or column. The cached player entry already had each reading's `at`. Cache keys include the deployment id, so an old entry is not read by a new deployment.

### Places checked

Except where "Verified" says so, these were checked by reading the code. They use `source_updated_at` unless a row says otherwise.

| Place                                                                                       | Order it uses                                         | Result                  |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------- |
| Player growth charts: line, dots, steps, `#at-growth-…` links, accessible names, peak date (`GrowthCard.tsx:103`, `PlayerDossier.tsx:105`) | noon UTC of the day before this fix | **fixed** |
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
- **The 7-day range can start with an event reading.** When its first day is an event day, the first point is now that day's Start, and the accessible name starts with it (before: 40.3M, the daily read; after: 40.0M, the Start). The change line still compares daily reads (+350K over 7 days). Both follow their own rules, but they start from different readings.
- **A date may need a time.** A daily read shows only its server day. In some viewer time zones, an End labelled 29 Nov can come just before a daily read labelled 28 Nov. Their order is right, but the dates look reversed. No time was added to the label.

## Next

1. Make the player link preview use the page's newest reading, or say which event its figures are from (D164).
2. Decide whether a daily read's label needs a time, and whether the 7-day range should include event readings from before its first daily read.
3. `playerInAlliance` (`alliance-page.ts:211`) picks the newest row by `read_day`, but the head's newest reading goes by data time. A post-midnight lookup in one alliance with older data could make them disagree about a player who moved. This was found by reading, not reproduced.
4. The KvK recovery views leave out the KvK day's own read. The comment at `insights-kvk.ts` says it "only repeats the End read", but a read at 23:37 ST can have newer data. Check whether leaving it out is still wanted.
5. Find out why the two phone tests could not read an answer in the Saturday run, if it happens again.

What was missing from the task prompt? The e2e harness has no date option, and the seed's sessions use the database's `now()`, so moving only the app's clock is not enough.

PR: (added by the orchestrator)
