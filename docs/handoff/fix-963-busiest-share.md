# fix/963-busiest-share (2026-12-01)

Issue #963: in a one-window event, the busiest time's share of kills could be false (100% with 3,220 kills in the bars against a total of 510).

## Built

- No code change. On current dev the bug does not reproduce, so this PR adds the regression tests only.
- `app/_ui/event-gains-pulse.test.ts`: two tests on D173's figures (`D173_FIGURES_ON` on), using the issue's case with invented data. Member 11 gains 1,525 in each of the first two intervals and leaves at 12:45. Member 12 gains 85 in each of six intervals.
  - Live and after the End: the bars are `[1610, 1610, 85, 85, 85, 85]` and the total is 510. The event page and the fight clock (compare reads the same `eventPulses`) both name the busiest time with 3,220 kills and share `null`. Every fight-clock slot's share is null, and the sentence reads "· — of the kills".
  - Paused (`KILLS_GAINS_PAUSED`): every bar is unknown, the total is null, there is no busiest time and no slot share.
- The test file's `kills-switch` mock now has a `KILLS_GAINS_PAUSED` getter, so a test can pause the gains.

## Decisions

- Where the share comes from on dev: `progressWithGains` (lib/kills-shown.ts) sets `busiest: busiestOf(pulse, null)` for the event page, live and final. `onGains` (lib/queries/fight-clock.ts) sets `shares: false` for the fight clock and compare. Every public reader goes through one of these two: `loadProgress`, `loadFightClock` and `loadComparePulses` in app/_ui/event-page.ts. While paused, `loadEventGains` returns null and `loadPulseGains` returns all nulls, so both still give no share. The issue's item 2 ("—" until a correct share is ready) holds on every view.
- The pre-D173 path (`sameKillers` in lib/queries/live.ts, issues 963 and 999) is already covered by `app/_ui/kill-share.test.ts`, which includes the 3,220-against-510 case. I did not touch it.

## Deviations

- The task asked for a failing test first, then a fix. The bug no longer reproduces, so as the task allows, I added the regression tests only. The deliberate break below shows the tests catch the original symptom.

## Verified

- The new tests pass on dev (6 of 6 in the file).
- Deliberate break: `progressWithGains` given `result?.server.gain` as the share's total, and `onGains` given `shares: true`. The new live/final test failed with `"share": 1` (the issue's 100%), and the existing pulse test failed with slot shares 0.55 and 0.48. I restored both files with `git checkout` and checked their hashes match the originals.
- `pnpm vitest related --run app/_ui/event-gains-pulse.test.ts`: exit 0. `pnpm check`: exit 1. Prettier, ESLint and tsc passed. In vitest, 22 tests in 18 files failed, none of them in files this PR touches; 21 of the 22 were timeouts (10 s or 60 s) on the shared machine. Rerun alone, those files passed: 21 files, 180 tests, exit 0. Then `scripts/check-drift.ts` (exit 0) and `scripts/i18n-check.ts` (exit 0) were run on their own, because `pnpm check` stops before them. e2e was not run because no page changed.

## Open issues

- On D173's figures, the share is "—" in every event, not only when people move. It can come back once each interval's bars count only the members the total counts: members in the alliance at both readings of the interval, and also at the Start and at the latest reading. `killsTotals` adds members in SQL per pair, so this needs a third reading in that pair query, under D173 point 7's "one result" and its check. That is new work, not part of this fix. Issue #963 can stay open for it, or move to a new issue.

## Next

- Bring the share back on D173's figures: per-interval gains limited to the range's people (above), proven against `eventKills` for the whole range. The bars of every interval inside the range should then add up to the total, as D173 point 3 asks of parts.

Docs corrected under "Docs stay true": docs/decisions/D69-event-samples.md (dated amendment 2026-12-01: no busiest-time share on D173's figures; the 963 and 999 amendments apply only while the switch is off), docs/DESIGN.md (`server-pulse`: the share is "—" on D173's figures).

What was missing from the task prompt? That #1101 had already switched D173 on and made the share "—" on every view, so the remaining open part of #963 is bringing the share back, not stopping a false share.

PR: (added by the orchestrator)
