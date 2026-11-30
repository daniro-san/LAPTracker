# fix: player growth charts, the End before the daily update, server days and cut-off bands (issue 969)

For the PR body: Part of #969 (items 1–4; item 5, the e2e waits, is another PR). Size S: no query, migration or decision change. Analytics plan: no change.

## Built

- **The End before that day's daily update (item 1).** The growth card sorts one list of readings (daily updates and event readings). The accessible name, the readout, its ‹ › steps and its `#at-growth-…` links already used that list. The change line now uses it too: when the list's newest reading is an event reading, the line says it stops before it: "+300K over 6 days, up to the last daily update" (`alliancePage.toDaily`, `app/_ui/GrowthCard.tsx`). The line still compares daily updates only (D158 rule 4), so no daily reading is compared with an event reading.
  - The newest reading is the same one the head shows (`progress.readings.at(-1)`). The chart keeps every event reading after its first daily update, so the newest reading is always drawn.
- **Dates that look reversed (item 2).** The readout and the accessible name add "server time" to a daily update's date when its data falls on another date of the viewer's clock (`dateOf`, `app/_ui/charts/LineChart.tsx`). In Manila, the steps now read "Nov 29, 00:00 · 37.0M · event reading", then "Nov 28 server time · 40.7M". The dates under the chart stay short. No time is shown for a daily update. "server time" was already translated in every language.
- **A cut-off band (item 3).** A window that began before the chart's first reading is drawn without a dashed edge on its cut side. A wide one has no Start tick there.
- **Midnight cases (item 4).** Measured and reported (below). No rule changed.

## Decisions

- **The page says that the readings differ; it does not change which readings it uses.** Ending the chart at the last daily update would hide a just-finished End for about 9.5 hours every Saturday, and the head and the #967 preview would disagree with it. Comparing the first daily update with the End would mix the two kinds of reading. The change line names its end only when they differ.
- **One designer-persona check** (360 px, EN light and dark, a Manila and a São Paulo viewer). It recommended "up to" over "to", and "server time" only in the readout and the accessible name, not under the chart: there, two long labels crowd at 360 px and could collide in longer languages. Both were applied. It kept the cut band without its edge. Its other ideas are listed under Open issues.
- **The midnight cases are rare, and they don't show two answers.** A model with invented times (D72: daily update 23:37 ST, data at most 20 minutes old, retry 23:52, never after midnight; D133: one lookup per alliance per server day, data up to 60 minutes old; 2 million day pairs per case) measured how often the next server day holds older data than the day before:

| Case | Day pairs crossed |
| --- | --- |
| Alliance in the daily update on both days | 0 |
| Lookups on both days, at any time | 0.007 % (about 1 in 13,600) |
| Daily update, then the player moved and a lookup came the next day | 0.5 % of such nights |
| Worst case: a lookup in the last hour, then one in the first hour | 4.2 % |

  For a crossed pair at a range's start, `inRange` keeps the newer day's older data and leaves out the older day's newer data. At a range's end, the chart's last date is the earlier day. In both cases the range still follows server days. `changeLine` already leaves its line out when its last day is not later than its first. The page gives no second figure for the same question, so the rule stays as it is.

## Deviations

- Comment item 6 (the summary above the chart starts from another reading than the change line) and item 7 (an event noted without its dots) are not in this PR's scope (items 1–4). See Next.
- The screenshots render the card's real markup with the app's compiled CSS, not the whole page from a database (`shots/969/` in the build agent's scratchpad).

## Verified

All data is invented. No upstream or `/api/quota` call was made.

- Tests: `LineChart.test.ts` (a daily update's date with and without "server time"; a cut band without its Start edge or tick) and `PlayerDossier.test.ts` (the change line says "up to the last daily update" while the End is newest, and not after that day's daily update). The existing name tests now include "server time": their viewer is on UTC, where a 23:31 ST update falls on the next date.
- **Deliberate breaks**, one per rule. Each was restored, and its SHA-256 matched:

| Rule broken | Tests that failed |
| --- | --- |
| the change line never names its end | the order around an event |
| a daily date never says "server time" | the daily label; the order around an event; name and change line on Sunday, Tuesday and Saturday |
| a cut band keeps its Start edge | the cut band |
| a cut wide band keeps its Start tick | the cut band |

- `pnpm vitest related --run` on the changed files: 1652 passed. `pnpm check`: on the final commit (see the report).
- Screenshots of the final code at 360 px, Manila viewer: EN light after the End, EN dark after that day's daily update, PL light after the End. All 3 match the code (the change line, plain dates under the chart, "server time" in the readout) and have no sideways scroll (`scrollWidth` 360). The designer check used earlier screenshots, which showed "to" and "server time" under the chart before its advice was applied.
- Translations: 17 languages, one key each, stamped. Each one's placeholder and glossary word were checked. The first Polish text, "{line} · ostatnia Aktualizacja dzienna", lost "up to". The review of PR 1011 found this. It was translated again with the glossary's declined form, which the glossary allows: "{line}, do ostatniej aktualizacji dziennej".

## Open issues

- The peak date under the chart ("↑ Nov 29") can still sit left of a later daily date ("Nov 28") for viewers east of the server, because the dates under the chart stay short. The readout and the name say "server time".
- The designer suggested a fade or chevron on a cut band, and found the peak date cryptic. Neither was built.
- The page head and the player page compute `progress.readings.at(-1)` separately (`Head` and `PlayerPage`). #967 may share it. This PR does not touch those lines.

## Next

1. Issue 969 item 6: the summary above the chart ("You: +26.4% since 21 Nov") can start from an event Start while the change line starts from the first daily update (`summaryOf`, `lib/queries/player-progress.ts`, fallback `readings[0]`). Also check the "Typical member" comparison. The same rule as item 1 fits here: compare readings of one kind, or name the kind.
2. Issue 969 item 7: an event can be noted without its dots when its values are missing (not reproduced).
3. Issue 969 item 5 (e2e waits): another PR.

What was missing from the task prompt? Whether comment item 6 (the summary) belonged to item 1; I kept to items 1–4.

https://github.com/daniro-san/LAPTracker/pull/1011
