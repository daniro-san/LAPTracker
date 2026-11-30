# feat/1059-caravan-standby — caravan standby and blended suggestions (issue #1059)

## Built

- **Standby per caravan.** New column `calendar_occurrences.standby` (jsonb list of `{uid, name}`, default `[]`), migration `drizzle/0103_caravan_standby.sql`. A new edit field `standby` (`lib/private/calendar-model.ts`) holds the whole list: at most `STANDBY` (2) members, each once, all on the newest roster. It uses the same field versions and 409 as the seats. `PICKS` (coach, second, standby) is the one list the edit and the calendar route's Caravans-off check (D126) both read.
- **Never seated.** In `write()` (`lib/private/calendar.ts`), picking a standby member for a seat takes them off standby and moves the standby field's version on. Sending a standby list that holds a seated member is refused with `same_person`.
- **Suggestions blend the week's signals** (`lib/private/caravan-suggest.ts`). The signals are quest points, tech, Alliance Help coins, might lost at the last KvK (only 1 to 7 days after it) and the wait since a caravan role. Each is a percentile within the alliance, then a weighted average over the signals the member has. `WEIGHTS` holds one weight set per pick (coach, second, standby); might lost weighs 3 for the Coachman and 1 for the others. A missing signal is skipped. Standby puts members whose usual hours hold the caravan's hour first. Each suggestion carries its top one or two reasons (`Reason`), never a score. Kills gained (#929) join as a new `Signal` and a `WEIGHTS` entry.
- **The data** (`lib/private/caravans.ts`): `caravanSuggestions` now takes `now` and returns per caravan `{coach, second, standby}`. Sources:
  - week totals: `weekQuestPoints`, and `weekDonations`, which now also reads `dailyHonor`;
  - might lost: `kvkMightLost`, split out of the KvK debrief so that both use one read (`newestKvk`, `mightChange` in `lib/private/kvk-debrief.ts`);
  - usual hours: `presenceOf` (moved from `kvk-plan.ts` to the new `lib/private/presence.ts`) and `usualAt` (moved to `lib/private/usual-hours.ts`); the KvK plan uses the same two.
- **UI** (`CaravanBoard.tsx`, `RosterPicker.tsx`): a Standby block under the seats with two rows (Choose / Change / Remove, like the seats). The picker shows each pick's own suggestions and help line. `taken` is now a list: a seat picker blocks the other seat, and a standby picker blocks both seats and the other standby.
- **The message**: the calendar's roles line (`rolesLine` in `calendar-data.ts`) ends with "Standby: A, B" (`standbyText`), names only. It also names standby in the 409 sentence.
- **Members' board**: `ownSeats` (`lib/repo/me.ts`) also finds the member on a standby list (jsonb `@>`), and `second` is now the kind only when the member holds that seat. `neededLines` says "Alliance Caravan, {day}: you are on standby, ready to step in for a seat."
- **Copy**: 11 desk keys in EN, PT-BR, FR and RU through the translate-copy flow, stamped. Glossary rows: Standby (pt-BR: Standby, fr: Remplaçant, ru: Резерв).

## Decisions

- D178 (new): the blend, the weights, missing signals, reasons, standby and the 7-day rule. D127 got a dated amendment (the caravan help line no longer says "most daily quest points").
- The weights are my reading of the owner's comment ("weighted more for the Coachman"): quests 2, tech 1, coins 1, wait 2, might lost 3 for the Coachman and 1 for the others.
- A reason for tech, coins or might lost needs percentile 0.75 or more ("a lot", "the most"). "Did daily quests this week" needs only a value above 0, as before. The wait reason is the fallback, so every suggestion has at least one reason.
- A member that a read of the game week lists with nothing has 0 for quests, tech and coins (known). Only a member that no read of the week lists has them missing. Without this, a member with no quests would rise on the other signals alone.
- The caravan's "message" is the roles line on the Calendar (the only caravan text with names). No Discord post carries seats (`catalog-posts.ts` says no person), so none was added.

## Deviations

- The issue first asked for "KvK might lost first" for the Coachman. The owner's last comment replaced it with the blend. The blend is built; might lost is one weighted signal.
- `lib/repo/full-answers.test.ts`: `calendar_occurrences.standby` added to the approved jsonb columns. It holds officer picks (uid and public name), no upstream answer.
- The orchestrator asked for "Standby: A, B" in the message. The roles line says "Standby: A, B" after the seats, with names wrapped in direction isolates as the seats are.

## Verified

- `pnpm vitest related --run <changed .ts/.tsx>`: 3,572 passed, 1 failed on the first run (the jsonb approval list above). Fixed; that file then passed 4/4.
- New tests, one per behaviour (invented data):
  - `caravan-suggest.test.ts`: 5 tests.
  - `calendar.test.ts`: 1 (the standby edit).
  - `caravans.test.ts`: 1 (the 7-day rule).
  - `me.test.ts`: 1 (`ownSeats`).
  - `me-parts.test.ts`: 1 (the board line).
  - `calendar-data.test.ts`: 1 (the roles line).
- Deliberate breaks, each restored and hash-checked: 12 of 12 caught. They covered: the 7-day exclusion, percentile (one figure dominates), a missing signal counted as zero, the Coachman's weight on might lost, the 7-day KvK window, standby usual hours first, a seated standby leaving standby, standby counted as a role, a seat counting from then, the board's standby query, the board line, and the roles line's names.
- e2e (`heavy.sh`, phone): `desk-calendar.spec.ts` + `board.spec.ts`, 4 passed, exit 0. The first attempt failed 4/4 on 08P01 because my local cluster used scram auth; the project's clusters use `password`. No e2e spec opens the Caravans page.
- Screenshots at 360 px, light and dark, from a temporary spec on the e2e harness (not committed): the Caravans page, the standby picker, the Calendar roles line, and the member's own page.
- `pnpm check` (`heavy.sh`) after the rebase onto #1057: exit 0. 3,579 tests passed, 27 skipped; drift clean; i18n: 17 public and 3 desk languages up to date, no new stamps. The first run after the rebase failed only at prettier on `lib/i18n/glossary/ru.md` (the table merged by hand); formatted and run again.
- e2e after the rebase (`heavy.sh`, phone, fresh build): `desk-calendar.spec.ts` + `board.spec.ts`, 4 passed, exit 0.

Note 2026-11-30: PR #1057 merged first with `0102_alliance_links` and D177. This branch was rebased onto it: the migration was regenerated as `0103_caravan_standby` (one statement, the `standby` column), and the decision renamed to D178 with every reference fixed.

## Open issues

- No e2e spec covers the Caravans page itself (picking a seat or standby in the browser). Only unit and PGlite tests cover it.
- The standby picker's "Standby 1" or "2" row label uses a number after the role word in every language ("Remplaçant 1").

## Next

- #929: when its switch is on, add `kills` to `Signal` and `WEIGHTS` and its value in `caravans.ts`.
- The owner may want to tune `WEIGHTS` and the 0.75 reason threshold after officers use it.
- Consider an e2e flow for the Caravans page (pick, standby, move a standby into a seat).

Docs corrected under "Docs stay true": D127 (dated amendment), `docs/decisions/README.md` (D178 index line), `docs/GLOSSARY.md` (standby row).

What was missing from the task prompt? Where "the caravan's message" lives (I took the Calendar's roles line) and the exact weights for the blend.

PR: (added by the orchestrator)
