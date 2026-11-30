# feat/kvk-plan-opponent-squads

Closes #1030, closes #1032.

## Built
- **Opponent card (#1030).** `lib/private/kvk-opponent.ts` (`kvkOpponent`) reads, for the KvK on a server day:
  - the opponent the owner saved on /admin (`kvk_opponents`, by war time within that server day);
  - the 3 alliances with the most might from that server's ranks-board read (`kvk_suggestions`, status `read`, the saved server only), with the read's `read_at`;
  - our own alliance's might from its newest `alliance_board` row or usable daily roster, whichever is newer, with that read's time (`newestMight`, `lib/repo/alliances.ts`);
  - the owner's battle results against the same server in earlier KvKs, newest first (`opponentBetween`, `lib/repo/kvk.ts`).
  - `app/(private)/_ui/KvkOpponent.tsx` renders it: "Opponent", "Server N", the board's alliances with compact might, "Our might: …, read … ST", "Battle result, {day}: won/lost", and a note that reads can be days old. With no opponent saved it says "No opponent saved yet." It is shown at the top of the KvK plan page, and on Home on a KvK day (`isKvkDay(today)`), before "Today and tomorrow".
- **Picker lines (#1032).** `kvkPlanView` (`lib/private/kvk-plan.ts`) now takes `now` and gives each member `squad` (the top squad's power from the newest stored row of each squad number, `latestSquadSightings` + `mainSquad`) and `usual` (whether the KvK's hour is in the member's usual hours: `usualOf` and `bandHours` from `lib/private/usual-hours.ts`, fed by the same `endOfDayReads` + `lastSeenTimes` + `presenceTimes` as Insights). The page writes two lines under each name in "Add people": "Top squad 55.0M" or "Top squad: not known", and "12:00 ST: in their usual hours" / "outside their usual hours" / "usual hours not known". The squad line is left out while the Squads switch is off. Name order is unchanged.
- Copy in EN, PT-BR and FR in `lib/private/dictionary.kvk-plan.ts`.
- `mainSquad` (`lib/squads.ts`) now accepts any rows with `squad` and `power`, so the plan reuses it.
- Tests: `lib/private/kvk-opponent.test.ts` (4) and two new tests in `lib/private/kvk-plan.test.ts`.

## Decisions
- "Usual hours" is the presence-based one of issue 873 (`usualOf`, "Usual hours in game"), not the time-zone guess (`daytimeAt`, 08:00–22:59 on the member's clock) that Members' filter and the roll call use. The issue lists usual hours and time zones as separate things, and `usualOf` has a real "not known" (fewer than 7 readings).
- The hour checked is the KvK entry's own hour (12:00 ST for every KvK), not a fixed 12.
- "Top tags" is the board read's 3 strongest alliances (`OPPONENT_TOP`), in might order, whatever tags the owner saved. 3 fits a 360 px card.
- "Past battle result" means the owner's results for earlier KvKs against the same server. The current KvK's own result is not shown on its card.
- "Our might" is the workspace's own alliance only; the board and the daily read are both alliance totals, so the newer of the two is shown with its time.
- The read's time shown is `kvk_suggestions.read_at`, the time /admin's card shows.
- The card has no feature switch and no PostHog flag: desk only, and the orchestrator allowed the result on the desk (issue 1030).
- Decisions amended (dated 2026-11-30): D152 (the result on the desk as "battle result"), D155 (the board read on the desk), D161 (the plan page's card and the picker lines).

## Deviations
- None from the task. Home was not screenshotted: it shows the card only on a KvK day, and the server's clock cannot be moved in the e2e build.

## Verified
- `pnpm vitest run` on the three touched test files: 17 passed (`kvk-opponent.test.ts` 4, `kvk-plan.test.ts` 9, `me/kvk/route.test.ts` 4).
- Deliberate breaks, one per rule, each failing the expected test and restored with `git checkout` (hash checked equal to HEAD):
  - our might without the union filter → "never shows another alliance's might as ours" fails;
  - a board read of any server → "shows no board when only an old server's read…" fails;
  - results not limited to earlier KvKs → the first opponent test fails;
  - a card for a day with no opponent → "is null when no opponent is saved" fails;
  - unknown squad as 0 → the picker test fails;
  - too few readings as "outside" → the picker test fails;
  - members sorted by squad power → the picker test fails;
  - squads of every alliance → the picker test fails;
  - the opponent's server added to the message → "puts no squad, usual hours or opponent in the message that leaves the desk" fails.
- Screenshots at 360 px, EN, light and dark, from a production build on a private local Postgres 18 with the e2e seed plus invented rows (an opponent for the next KvK, its board read, a past result, squads and player reads), taken by a temporary spec that is not committed: the plan page with the Opponent card, and the "Add people" sheet with the lines. In the seed the Squads switch is off for the e2e workspace, so the shots turned it on to show the squad line.
- `pnpm check` (via heavy.sh): the first run failed one test, `lib/private/dictionary.test.ts`: the note said "daily read", and the desk's term is "daily update". Fixed in all three languages; `pnpm vitest related` on the dictionary then passed (137 files, 927 tests) and `pnpm check` passed on the final commit.

## Open issues
- Two "usual hours" rules exist: the presence-based `usualOf` (Insights card, member card, now the KvK plan) and the time-zone `daytimeAt` labelled "Within their usual hours" (Members' filter, roll call, Insights' time zones). The same words name two different figures. Follow-up: rename one of them, or decide which one the desk calls "usual hours".
- The roll call's Elixir team uses the officer-typed "Main squad might" fact, and the KvK plan uses the tracker's stored squads. Follow-up: say which is the source for "squad might" on the desk.

## Next
- Follow-up for the two "usual hours" rules (above).
- Once the opponent's Start read exists, the card could show the Start's might instead of the board's; not asked here.

What was missing from the task prompt? Which "usual hours" rule to use (there are two), how many of the opponent's tags to show, and whether "past battle result" includes the current KvK's own result.

PR: (added by the orchestrator)
