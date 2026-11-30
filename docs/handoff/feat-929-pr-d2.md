# feat/929-pr-d2: more surfaces on D173's kills gained, switch still off (#929, PR D2)

Part of #929.

## Built

`D173_FIGURES_ON` (lib/kills-switch.ts) is still `false`. With it off, every figure is the same as on dev.

With it on, these surfaces take the same result as the ledger, `loadEventGains` (app/_ui/event-gains.ts) for the pages and `eventKills(start, end)` for the End's notifier:

| Surface | What changes | Where |
| --- | --- | --- |
| Biggest changes, alliances' Kills tab, at the End | the alliances with the most known kills gained, by place (`topOf`), with no percent | `allianceMovers(…, gains)` in lib/queries/movers.ts, called through `getEventPage`'s new `gains` argument (`loadEventPage` passes `loadEventGains`) |
| Biggest changes, alliances' Kills tab, so far | the same, to the newest sample | `allianceMoversSoFar(…, gains)` from `EventView` |
| End picture, "Kills ▲" block | the same list, with each place, or a range such as `1–3` | `topGains(…, gains)` in lib/notify.ts, read by lib/event-image.tsx |
| Discord End message, kills lines (sent when there is no picture) | the same list, with no percent | `topGains`, same function |
| Event page link preview | `comparisonRows` gets the same `gains` as the cards | `eventRouteMetadata` in app/_ui/event-route.tsx |

One new pure helper, `topAllianceGains` in lib/kills-shown.ts, builds every one of these lists from `topOf`. So all of them show the same alliances in the same order. It has no places, so no leader, when the range is not comparable (D173 point 3), and it shows nothing when there is no result (several windows, D173 point 6). `placeText` writes a place, or a range when unknown gains allow one.

The End's notifier reads `eventKills(db, id, "start", "end")` once (`endGains` in lib/run-notify.ts). It uses the result only when its `to` is `end`, so it never shows a sample as the End. If the read fails, it reports `notify.kills_failed` and sends no kills lines.

Review items from #945:
- Removed the unused `between` on sample slices in `readingsOf`, and its only helper `betweenSlices` (lib/queries/live.ts).
- Moved the `comparisonRows` doc comment above `comparisonRows`, and noted `gains` in it.
- Renamed the killed-windows test at line 146 to "stays the End once it has finished, while a run again leaves it running".

## Decisions

- **No percent on a kills gain.** The gain counts members who were in the alliance at both readings, while the old percent divided by the stored total at the Start. Mixing the two would give a misleading ratio.
- **The picture shows the kills place, not a counter.** Its row number was the order in the list. With D173 it is the place from `topOf`, so it can be a range.
- **The so-far Kills tab is empty while any listed alliance misses the newest reading.** This follows from D173 point 3: such a range is not comparable, so it has no places or leader. Today's rule still ranks the alliances in that case.
- **`getEventPage` takes `gains` as a function of the event id**, because `/` only learns the event id inside the call. The default returns undefined, so the tests and the other callers keep today's figures.

## Deviations

- Only the alliance-level surfaces moved. "Surfaces done fully, never half" meant leaving out everything that needs text we don't have yet (see Open issues).
- Biggest changes' **Members** tabs, on the event page and the alliance page, still use today's rule. So Biggest changes is switched only for alliances.

## Verified

All on `3e8fbd6b`, plus the handoff commit.

- `app/_ui/event-gains.test.ts`: 10 tests on PGlite with invented data. The 4 from PR D still pass. The 6 new ones:
  - At the End, Biggest changes ranks 1: +100, 2: +60, 3: +30, with no percent, equal to `topOf(eventKills)`. The data has a joiner with 5M lifetime kills, a leaver, a switcher and an unknown value.
  - The End's notifier gives the picture `eventKills`'s result. The picture's list and the Discord text match it, with places 1, 2 and 3.
  - With an unknown kills value and no later value, the places are ranges: `1–2`, `1–3`, `2–3`.
  - With an alliance missing from the newest sample, there is no so-far Kills list (today's rule still lists them). Across two windows, there is no Kills list at the End.
  - The link preview's text equals the cards' text.
  - With the switch off, Biggest changes keeps the stored totals' change and its percent base, and the picture gets no gains.
- **Deliberate breaks, one per rule: 7 of 8 caught.** Each file was restored and `git diff --quiet` checked.
  - Caught: the switch ignored on Biggest changes; the switch ignored in the End notifier; the event page dropping the gains; a leader without places; a range shown as one place (run on its own after Prettier moved the line); a percent kept; Discord and the picture ignoring the gains.
  - **Missed: the link preview without the gains.** The event card shows only Might (`eventCard` reads `metrics[0]`), and the gains don't change the ledger order. So its text cannot differ, and the change is there only so the rows come from one place (D173 point 7).
- `pnpm vitest related --run` on the changed files, `pnpm check` and e2e: in the report to the orchestrator.

## Open issues

- **Not tested:** the End notifier's `to === "end"` check. A finished End always resolves to `end` unless its only rows are from alliances off the list, and no test builds that case.
- **Still not switched, so the switch must stay off:**
  - Biggest changes' **Members** tabs. On the alliance page this is the alliance's own list, which needs the `both_lists` text when the range is not comparable. On the event page, switchers need a mark. Neither text is in lib/copy.ts.
  - Members list ± Kills and the Kills sort (`ownMembers`): same `both_lists` text.
  - Kills by time (`killsRange`): ranges other than Start to End, plus the shortcut rules in PR C's "D must".
  - War turnout (event page, End picture, Discord turnout line, merge simulator). `KillsAlliance` has what it needs: `counted`, `gainers`, `gain` and `top5`. But kill share vs might share (`whoCarried`) reads the same turnout inside the shared read, so switching turnout alone would make two figures disagree. Kill share isn't on PR D's list, and it needs to be.
  - The pulse and fight clock totals: they need `killsTotals` for each sample pair.
  - "Through the event" (`playerSteps`), compare, and the alliance and player histories.
  - Tracker times for the kills in the End picture and Discord message ("End · tracker data {from}–{to} ST"). Discord text is English only (D48), so it needs no translation.
- Every item of PR C's "D must" list that is still open (texts, pause flag, shortcuts, tracker times, `*` split, patch notes).

## Next

- Add the `both_lists`, status and reason texts, plus a switcher mark for member lists, to lib/copy.ts and run translate-copy. Then switch the member lists: Biggest changes' Members tabs, the Members list, Kills by time and "Through the event".
- Switch War turnout and kill share together.
- The pulse and fight clock through `killsTotals` and `serverGain`.
- Compare and the histories.
- Tracker times in the End picture and message.
- Add kill share vs might share to the list in docs/handoff/feat-931-live-event-pages.md § "PR D: what reads the new figures".

What was missing from the task prompt? Whether a surface that needs new public text (and a translation run) counts as small enough for this PR. I counted it as too big, and listed those surfaces.

PR: (added by the orchestrator)
