# feat-902-903-fight-clock — one share for the busiest 30 minutes, and a readable fight clock

Closes #902. Closes #903.

## Built

- **#902, one denominator.** `killsSinceStart` in `lib/live.ts`: each alliance's change since Start at its latest usable reading (`standings`), added up. Its comment states the rule: every share of an event's kills divides by this number, on the event page and on the fight clock. It does not divide by the sum of the compared slots, because a missed reading would make every share too high.
  - `lib/queries/live.ts` (event page) uses it for `killsTotal`.
  - `lib/queries/fight-clock.ts` computes it from the same readings and passes it to `eventClock(pulse, everyMin, minuteOf, total)`.
  - `eventClock` divides every slot share and the busiest span by `total`. Each slot share is clamped to 0..1. `EventClock.kills` is now that total.
- **#903, fight clock page** (`app/(pages)/events/fight-clock/page.tsx`):
  - One headline per event (`clockHeadline` in `app/_ui/PulseStrip.tsx`): "Most fighting: 12:30–13:00 server time · 5.10M kills, 32% of the event's total." When no busiest span can be named yet, the old "Too few readings" line shows.
  - Each strip is drawn against its own busiest slot. That slot's kills are written in HTML above a dashed top line, and the hour ticks stay.
  - The readout line, the sr-only column text and the Details table say kills, not share. `readoutShare` was replaced by `readoutKills`, and `fightClockShare` was removed.
  - One style per highlight:
    - The busiest 30 minutes are the darker columns, with a legend chip "Busiest 30 minutes". `fightClockOutline` was replaced by `fightClockBusiestKey`, and the outline box was removed.
    - The chosen column has an ink underline (`aria-current`).
  - Opening a slot (`?event=&at=`) keeps the strip and puts the detail under it (D158 pattern a). The readout starts on the open column, so that column is underlined. The `DrillPath` breadcrumb ("Server fight clock › …") is gone. A 44 px "× Close" link returns to the row.
  - Slot detail (`app/_ui/PulseSplit.tsx`), in this order:
    - the total ("125K kills gained in 10:45–11:00");
    - "Biggest: [TAG] Name, 99.0K kills (79%)";
    - every alliance with its bar. On the fight clock each row is a 44 px link to `/events/<id>/alliances/<unionId>?sort=killsDelta#members`, built with `drillHref`. It does not use from/to params;
    - "4 of 5 alliances counted";
    - "No update at both times for: …".
- The same `PulseSplit` text change applies to the event page's interval split: the total and the biggest alliance on top, and the counted line. Its rows have no links, and its `DrillPath` stays.
- Copy, EN in `lib/copy-live.ts` and `lib/copy-tap.ts`:
  - new keys: `fightClockHeadline`, `fightClockBusiestKey`, `readoutKills`, `splitBiggest`, `splitCounted`, `splitClose`;
  - changed keys: `fightClockLead`, `comparePulseHelp` (kills on one scale with a top line, "darker columns" instead of "outlined"), `splitSum`, `splitLeftOut`;
  - removed keys: `fightClockShare`, `fightClockOutline`, `readoutShare`. They were also removed from every `lib/i18n/*.ts` and stamps file.
  - All 17 languages were translated with translate-copy and stamped.
- Tests:
  - `lib/fight-clock.test.ts`: the shares divide by the total, not by the slots' sum.
  - `lib/queries/fight-clock.test.ts`: an event with a missed reading gives the same `killsTotal`, busiest kills and share on the event page (`eventProgressOf`) and on the fight clock (`eventPulses`).
  - `app/_ui/PulseStrip.test.ts`: the headline's numbers.
  - `app/_ui/PulseSplit.test.ts`: the detail's total, biggest alliance, row order, links, counted line and left-out line.
  - `lib/copy.test.ts`: the counted and left-out wording, no "read" in the new keys, and columns labelled with kills.
  - `e2e/public.spec.ts`: the fight clock test now checks that the strip stays visible, that there is no breadcrumb, the alliance link, and the 44 px Close. The shared split helper was updated to the new wording.

## Decisions

- **Denominator:** I chose kills since Start (the standings' sum), not the sum of the slots. `busiestSpan` already documented why: a missed reading must not make the share bigger. The headline also says "of the event's total", which is this number. Result: the slot shares of an event with a missed reading add up to less than 1. The old invariant that they "sum to 1" was dropped, and the property test now uses the slots' own sum as the total.
- **Scale:** `PulseStrip` draws kills against a `peak` (`peakKills`), written in HTML on the dashed top line. Each fight-clock strip uses its own busiest slot as its peak: one scale for all strips would show the same label on every row and flatten small events. The compare page draws both events against one peak, the most kills either gained in a slot, so a taller column there always holds more kills (D158 rule 2, review fix on PR 921). `mostShare` is gone.
- **Busiest input (review fix on PR 921):** `busiestSpan` counts an interval with a net loss as 0 itself, and `eventClock` now passes it the same pulse as the event page, so both views give the same busiest span, kills and share.
- **D158:** a dated 2026-11-28 amendment records the per-strip scale and peak line, the compare page's shared kills scale, the slot detail under the kept strip without `DrillPath` (replacing the 2026-11-23 wording), and the #902 rules.
- **Tap flow:** opening a slot takes two taps. A tap on a column picks it in the readout and shows "12:30–12:45 by alliance ›". That link opens the detail under the strip.
  - Columns are about 8 px wide at 360 px, so they cannot be 44 px links. D158 pattern (a) puts the 44 px step in the readout.
  - Opening the detail in one tap with no page load would mean sending every slot's alliance list and every event's alliance names to the browser: 12 events × about 40 slots × about 20 alliances, plus 12 shared cache reads per view. I did not do that.

## Deviations

- The issue's example headline has "5.1M" and "about a third". The page prints `compact()` and a percentage ("5.10M", "33%"), because the site formats numbers this way everywhere and a percentage needs no extra words in 17 languages.
- `stripsReadout`, `PulseStrip` and `PulseDetails` are shared with `/events/compare`, so the compare page now also says kills in its readout and Details, draws kills on one scale with a top line, and shows the darker busiest columns with no outline. `comparePulseHelp` was updated to match.

## Verified

- `pnpm vitest related --run` on the changed files: pass, except the 17 translation placeholder tests before translate-copy. Those pass after it.
- `pnpm check`, after the stamps, in two rounds:
  - Round 1 failed on lint: `max-lines-per-function` in `PulseSplit` and `PulseStrip`. Fixed by moving the row, the notes and the top-line label into small components.
  - Round 2: prettier, eslint and tsc pass. vitest: 2443 passed and 3 failed, in `cross-workspace.test.ts`, `daily-jobs.test.ts` and `card-shield.test.ts`. This branch does not touch those files, and each failing test took 15–50 s under machine load. Run alone, all 3 files pass (18 tests). `check-drift` and `i18n-check` pass when run on their own ("17 languages up to date").
- Node: the late runs used Node 26.13.0 (the `.nvmrc` pick), put on PATH directly. The worktree guard refuses `source ~/.nvm/nvm.sh`.
- `pnpm exec playwright test e2e/public.spec.ts -g "fight clock|server pulse opens" --project=phone --project=wide`: 4 passed, on a production build with the e2e seed.
- Screenshots of the fight clock at 360 px and 1280 px, light and dark, with a slot open. They were taken from a temporary spec that was deleted afterwards. Seen: the headline, the peak label at the top line, the busiest chip, the underline on the open column, the detail under the strip with linked rows, "4 of 5 alliances counted", "No update at both times for: …", and no breadcrumb. Dark mode reads well.

## Open issues

- In several languages' glossaries (de, nl, sv, pl, ru, ja, es), the "Outlined" row still names the removed `fightClockOutline` and the old outline wording. The translators reported it but did not edit those rows.
- The event page's interval split still replaces its chart, under its `DrillPath`. Only the fight clock was asked to keep the chart.

## Next

- Follow-up: clean the stale "Outlined" glossary rows in `lib/i18n/glossary/*.md`.
- Follow-up (optional): the event page's server pulse split under the chart (pattern a), like the fight clock.

What was missing from the task prompt? Whether one tap on a column must open the slot detail with no page load. That would change the payload size. I kept the 44 px readout link (two taps).

PR: (added by the orchestrator)
