# fix: the player growth chart's summary and its event windows (issue 969, comment items 6 and 7)

For the PR body: Part of #969 (comment items 6 and 7; item 5, the e2e waits, is still open). Size S: no migration, index or decision change; the player query reads up to two more daily rosters per uid, once per write (D143). Analytics plan: no change.

## Built

- **The summary starts from the chart's readings (item 6).** The line above the chart ("You: +2.0% since Nov 22. Typical [OGs] member: +1.8%.") used to choose its own readings in `summaryOf`: the newest reading of any kind, and the newest one at least 6.5 days older, else the oldest. So it could start from an event's Start while the chart and its change line start from the first daily update. Now:
  - `lib/queries/player-progress.ts`: `progressDays(readings)` gives one reading per daily update's server day. This is the loop that was in `playerGrowth`, moved here. `playerGrowth` (`app/_ui/PlayerDossier.tsx`) now uses it. `summaryOf` builds one summary per growth range: `inRange(progressDays(...) with a might, range)`, from its first to its last daily update. These are the readings the might chart and its change line use. The typical member compares the same two daily rosters. A roster that more than one range starts from is read only once.
  - `lib/growth-range.ts` (new): `GROWTH_RANGES`, `GrowthRange` and `inRange` were moved out of `app/_ui/growth.ts`, which re-exports them. The query and the chart now use one implementation (lib must not import app).
  - `app/_ui/GrowthCard.tsx`: the `lead` is now a function. It gets the same `toDaily` flag that sets the change line's "up to the last daily update" (the chart's newest reading is an event reading). `summaryText` (`app/_ui/PlayerProgress.tsx`) takes the page's range and that flag. With the flag it uses the new key `ledger.progressMightToDaily`: "You: {change} since {date}, up to the last daily update." Its date is the first daily update's server day, the date the chart gives that point.
  - Result: the summary, the change line, the accessible name and the readout begin with the same reading. The summary and the change line end with the same daily update, and both say so when the head and the name end with a newer event reading.
- **An event is noted only with its dots (item 7).** `bandsOf` makes a window from any Start and End reading, but a reading with a null value has no dot. A chart now draws a window, and the note under the might chart lists it, only when its Start and End both have a dot on that chart. A Start before the chart's first reading (a cut window) does not need one. Each chart decides this for itself, so a kills chart can leave out a window that the might chart shows.

## Decisions

- **The summary follows the range on screen; it is no longer always 7 days.** "Start from the same reading as the chart" is read as the chart's first reading. On the 30-day and 90-day charts the summary now covers 30 or 90 days, like the change line under it. A 7-day summary over a 30-day chart would start from a reading in the middle of the chart. With fewer than two daily updates in the range there is no chart, and there is also no summary (before, it fell back to the oldest reading, an event Start included).
- **Daily updates only, as the change line (D158 rule 4, item 1 of this issue).** The summary does not end at a newer End. It says that it stops at the last daily update. Comparing a daily update with an event reading would mix the two kinds, and so would comparing a daily roster with an event roster for the typical member.
- **A window needs every dot that falls on the chart.** If only one of its readings has a value, that dot stays (its readout says "event reading") and no window is drawn around it. A window around a single dot would still note the event without its readings.

## Deviations

- None. The screenshots render the card's real markup with the app's compiled CSS, not the whole page from a database (same method as PR 1011).

## Verified

All data is invented. No upstream or `/api/quota` call was made.

- Tests:
  - `lib/queries/player-progress.test.ts`: each range compares its first and last daily updates. A new player (player 10, first read at an event's Start, then two daily updates) starts from the first daily update, not from the Start. A move between alliances has no 7-day summary but has a 30-day one. With fewer days, the summary starts from the oldest daily update.
  - `app/_ui/PlayerProgress.test.ts`: the "up to the last daily update" sentence, and no summary for a range without one.
  - `app/_ui/PlayerDossier.test.ts`: the lead gets the same flag as the change line. No window and no note when the Start, the End, or both have no value.
- **Deliberate breaks**, one per rule. Each file was restored and its SHA-256 matched:

| Rule broken | Tests that failed |
| --- | --- |
| summary starts from the oldest reading with a might (the Start) | new player starts from the first daily update; move between alliances |
| lead always told `toDaily = false` | the lead gets the change line's flag |
| summary never says "up to the last daily update" | the summary sentence with the flag |
| window drawn without checking its dots | no window or note without dots |

- `pnpm vitest related --run` on the changed files: 240 files, 1716 tests passed (before the rebase; the rebase base had the same tree as `origin/dev` dfa081f5). `pnpm check` on the final commit: see the report.
- Screenshots at 360 px (EN, UTC viewer, a new player whose first reading is Sat 21 Nov's Start, with daily updates from 22 Nov and Sat 28 Nov's event): light after the End ("You: +2.0% since Nov 22, up to the last daily update." above "+600K over 5 days, up to the last daily update"), dark after that night's daily update ("You: +2.4% since Nov 22." above "+720K over 6 days"). Both percentages match the change line (600K of 30.0M; 720K of 30.0M). No sideways scroll (`scrollWidth` 360). Files: `a-after-end-en-360-light.png` and `b-after-daily-en-360-dark.png` in the orchestrator's `shots/969b/`.
- Translations: one key in 17 languages, from the translate-copy skill, then stamped. Each new line was checked against the file's own `progressMight` and its term for "daily update" (for example Polish "do ostatniej aktualizacji dziennej", as `toDaily`).

## Open issues

- **Reviewer follow-ups from PR 1011, checked; neither gives a wrong figure:**
  - The peak date under the chart ("↑ Nov 29") can sit left of a later daily update's date for viewers east of the server. `PeakDate` dates a reading with the chart's own `dateOf`, so the date is right, but the order can look reversed. Not changed.
  - The shared `readings.at(-1)`: since #1012 the head, the breadcrumb, the metadata and the link preview all use `playerNewest`, so it is shared. One edge remains: when the newest reading has no might, the head shows `history.current.power` under that reading's "As of" time, and the chart ends at its own newest reading that has a value. That needs a null might in the newest reading, which has not been seen. Not changed.
- The summary's typical member is the median over the members in both daily rosters, as before. Only the choice of the two rosters changed.

## Next

1. Issue 969 item 5 (e2e waits): another PR.
2. If wanted: decide whether a null might in the newest reading should keep the head's "As of" time with the figure it shows (above).
3. The designer's earlier ideas from PR 1011 (a fade or chevron on a cut window; the peak date) are still open.

What was missing from the task prompt? Whether the summary should stay a 7-day line or follow the chart's range. I followed the range (see Decisions).

https://github.com/daniro-san/LAPTracker/pull/1015
