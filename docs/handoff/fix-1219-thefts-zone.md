# fix/1219-thefts-zone — the thefts form's formatters on the shared zone module, and the DST rule

Issue #1219 (follow-ups of #1213).

## Built
- `lib/calendar-time.ts`: new `timeIn(zone, at)`, the time ("HH:MM", 24-hour) the clock of `zone` shows at `at`, beside the existing `dayIn(zone, at)`. Both are built on `lib/zone.ts` `wallClock`. `clockIn` now uses `timeIn` and `dayIn` instead of its own copy of the same steps.
- `app/(private)/w/[slug]/thefts/page.tsx`: the form's server day and time (`day`, `hhmm`) come from `dayIn` and `timeIn`. The page's own `Intl.DateTimeFormat("en-CA")` and `("en-GB", h23)` formatters are gone.
- `lib/zone.ts` `zonedToUtc`: a wall time skipped or repeated by a daylight-saving change resolves as `Temporal`'s default `"compatible"` (D186). A skipped time moves forward by the gap; a repeated time takes the earlier instant; in every zone. It uses `Temporal`'s own method: the offsets one day before and one day after are the candidates.
- `docs/decisions/D186-dst-skipped-and-repeated-wall-times.md` and its index line.
- `lib/zone.test.ts`: one new test (the thefts formatters' outputs); the spring and autumn tests' expected values changed for the three cases D186 changes.

## Decisions
- D186: "compatible" in every zone (options compared in the decision). It is implemented now on Intl, so the later switch to `Temporal` changes no output.
- `timeIn` sits in `lib/calendar-time.ts` beside `dayIn`, not in `lib/zone.ts`. The issue said `lib/zone.ts`, but the day formatter already existed as `dayIn` in `lib/calendar-time.ts` (the string layer on `lib/zone`, used by about 30 modules), and `hhmm(minute)` lives there too. Putting `timeIn` in `lib/zone.ts` would have needed a second "HH:MM" padding. `lib/zone.ts` stays the conversion module. The 1213 handoff named either place.

## Deviations
- None beyond the placement above.

## Verified
- Times shown today: unchanged. Every wall time the code converts is in `SERVER_TZ` (`Etc/GMT+2`, no daylight saving). The callers of `zonedInstant`, `serverInstant` and `zonedToUtc` all pass the server zone (the thefts form, calendar, roll call, board, insights, schedule, shield check).
- Thefts formatters: the new test compares `dayIn`/`timeIn` with the page's old `Intl` formatters every 37 min 13 s through 2026 in 5 zones (`Etc/GMT+2`, UTC, New York, Lord Howe, Kathmandu): 70,615 instants, all equal.
- DST rule, throwaway script (not committed): new `zonedToUtc` against Node 26's `Temporal.PlainDateTime#toZonedDateTime` over 420 zones from 2025-12-01 to 2027-01-31 (every 15 min on offset-change days, every 3 h on other days): 1,502,832 wall times, 0 differences. Against the old algorithm: 530 differ, all on offset-change days, 0 on other days.
- Deliberate breaks, each restored (sha256 prefixes before and after: `lib/calendar-time.ts` `5d0a5b3594487a80`, `lib/zone.ts` `3a46dc9fe01947de`, both before prettier reformatted `lib/zone.ts`):
  - `timeIn` on a 12-hour clock (`hh % 12`): 3 of 7 tests in `lib/zone.test.ts` fail, including the new thefts test.
  - `zonedToUtc` back to the old sign-dependent algorithm: 2 of 7 fail (the spring and autumn tests).
- `pnpm vitest related --run lib/zone.ts lib/calendar-time.ts 'app/(private)/w/[slug]/thefts/page.tsx' lib/zone.test.ts` (heavy.sh): exit 1. 383 files passed, 1 failed: 2 tests in `lib/late-run-limit.test.ts`, which also fail (3 of 57) with origin/dev's `lib/zone.ts` in place. Pre-existing; see Open issues.
- `pnpm check` (heavy.sh) on `adedb6ee`: exit 1. Prettier, ESLint and tsc passed; vitest: 593 files passed, 1 failed, 5 skipped; 4074 tests passed, 3 failed, 27 skipped. The 3 failures are all in `lib/late-run-limit.test.ts` and fail the same way with every file under `lib/` and `app/` identical to origin/dev (`git diff --quiet origin/dev -- lib app`, 2026-12-05 03:13 UTC). The first check run caught a type error in `zonedToUtc` (fixed in `adedb6ee`). The chain stops at vitest, so `scripts/check-drift.ts` and `scripts/i18n-check.ts` were run on their own: exit 0 and exit 0.

## Open issues
- `lib/late-run-limit.test.ts` "a retry or a forced run in an event with several windows" failed on 2026-12-05 around 03:00 UTC (Saturday, right after the 02:10 UTC Origin of the Curse) with origin/dev's code as well. It drives the real tick, and the failure count changed between runs (2, then 3), so it likely depends on the real clock. Not touched here.
- Other HH:MM-in-a-zone formatters, not touched: `app/_ui/format.ts` `makeClock` (`hhmm`), `lib/discord-format.ts` `discordClock` (`time`) and `lib/date-words.ts` (`time`). Each builds `Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone })`. They are display words in a locale, not the thefts form's machine values; for en, pt and fr they give the same "HH:MM" as `timeIn`.

## Docs corrected (Docs stay true)
- `docs/handoff/refactor-1213-time-zones.md`: dated note 2026-12-05 (the DST rule is decided by D186; the thefts formatters moved).
- `lib/zone.ts` header: names the `"compatible"` disambiguation and D186.

## Next
- Follow-up: route the three display "HH:MM" formatters above through one shared function (each keeps its own locale), or record why the locale makes them different.
- Follow-up: find out why `lib/late-run-limit.test.ts` depends on the real clock and pin its time.
- Follow-up (from 1213): switch `lib/zone.ts` to `Temporal` once every supported browser ships it; D186's tests must keep passing.

What was missing from the task prompt? Where the day formatter already lived: `dayIn` is in `lib/calendar-time.ts`, not `lib/zone.ts`, so "move into lib/zone" was read as "onto the lib/zone family".

PR: (added by the orchestrator)
