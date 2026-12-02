# feat/913-insights-shorter: a shorter pulse, and a map that says which toggles are on and keeps its how-to in a fold

Closes #913. Built on 2026-12-02 from `origin/dev` and rebased onto #1175 (the mark spacing of #1081). No new flag.

## Built
I checked each point of the issue against `origin/dev` (the Now map of #1088, the KvK map on the debrief, the mark spacing, Find at Scale 2).
- **Point 1: one weeks table for the pulse (was open, now done).**
  - Each measure keeps its heading, its latest line and this week's day columns.
  - The weeks come once, under the three measures (`PulseWeeks` in `InsightsSections.tsx`, data `pulse.weeks` and `pulse.columns` in `lib/private/insights-words.ts`).
  - The table is a real `<table>` with a row per week and a column per measure. Each column has a short visible head and the full measure name for a screen reader.
  - Each number has its bar under it. Each column keeps its measure's scale.
  - A week with no daily update has the NoData mark in each column. An earlier week's label is the link to its days (D158 rule 7 (b)), at least 44 px.
  - Words and numbers never split: `overflow-wrap: normal` and `whitespace-nowrap`. Where 200% text leaves no room (RU), the table scrolls sideways inside the card.
  - At 360 px on the e2e seed the card is 887 px instead of 1294 px. With 8 weeks of data it saves more.
  - The unused week drill path of `Bars` and `BarRow.drill` are gone (`InsightsBars.tsx`).
- **Point 2: the map's controls.**
  - Already done before this branch:
    - Fit frames most of our own members, the castle and every other alliance's centre (D163 amendment 2026-11-30f, `fitOf`).
    - The controls are 44 px (`BUTTON_LOOK`).
    - The toggles have `aria-pressed`.
  - Done now: a pressed toggle shows ✓ before its word, so its state is never only the fill's colour. One component, `Toggle` (`MapToggle.tsx`), serves the Names, Kills and Shields layers, the band and shield filters, and the Now view's trail range (3, 7 or 14 days).
  - Names stays in the control row at 360 px in EN, PT-BR, FR and RU. The dense chip is 66–68 px wide in 70 px of room (measured with `orchestrator-tools/design/insights-913/measure.mjs`).
  - The trail range row now wraps, so at 200% text each chip stays on one line.
- **Point 3: the map's instructions behind a fold (was open, now done).**
  - "How to use the map" (`HowTo` in `KvkMapBody.tsx`) sits right under the map on both maps (the Now view and the KvK map). It holds Fit's and a tap's line (`insights.map.tap`, which left the lines under the map) and, at true scale, the zoom hint (which left `KvkMapTrueScale.tsx`).
  - The legend stays open, as the approved A2 design shows it.
- **Copy:** six new desk keys, written in EN, PT-BR, FR and RU and stamped:
  - `insights.map.how`;
  - `insights.pulse.col.week`, `.quests`, `.coins` and `.tech`.

## Decisions
- The fold is a plain `<details>` with the map's own summary and Caret style, like the note fold above the map. It is not `app/_ui/Disclosure`, which is a menu that closes on a tap outside it.
- The coin column's short head names the cap in every language ("Coin cap", "Limite", "Plafond", "Лимит"), as the full headings do.
- The RU donations head is "Пожертв." on screen, with the full name for screen readers.

## Deviations
- I wrote the 6 keys × 3 languages by hand and stamped them (`pnpm i18n:stamp`), instead of running translator subagents for so few short words.
- `pnpm vitest related` finds no tests for any path under `app/(private)`, because the parentheses defeat it (with or without escaping or wildcards). So I ran `related` on the changed `lib/` files and the whole `app/(private)/_ui` test folder instead.

## Verified
- Unit tests, one per behaviour, each broken on purpose and restored (file hash checked):
  - `lib/private/insights.test.ts`, "shows the pulse's weeks as one table". Break: two cells instead of three, and it fails.
  - `app/(private)/_ui/map-now.test.ts`, "keeps how to use the map behind one fold". Break: the tap line put back under the map, and it fails.
  - `app/(private)/_ui/map-now.test.ts`, "shows a ✓ on a pressed toggle". Break: the ✓ removed, and it fails.
- Two existing tests were updated for the moved markup: `KvkMapScene.test.ts` (the pressed chip's ✓) and `kvk-map-true-scale.test.ts` (the zoom hint is no longer over the plot).
- The e2e pulse test now expects one link per week and a row with three cells.
- Checks, each through `heavy.sh`:
  - `vitest related` (lib files), exit 0: 153 files, 1073 tests.
  - `vitest run app/(private)/_ui`, exit 0: 75 files, 385 tests.
  - `pnpm check`, exit 0: 562 files, 3840 tests; i18n up to date.
  - e2e `desk-insights.spec.ts` and `isolation.spec.ts`, phone and wide, exit 0: 55 passed. The first run had 2 failures from the new row locator; after the locator fix the rerun used the same build (`E2E_NO_BUILD=1`, the app code unchanged).
- Design panel (designer, game artist, war lead on a phone, adversarial) on shots at 360 and 1280 px, light and dark, in all four languages and at 200% text, in `orchestrator-tools/design/insights-913/`:
  - Round 1: CHANGES. The must-fix was the weeks table's heads and week lines splitting mid-word at 200% text.
  - Round 2: APPROVE from all four, with no must-fix left. The game artist found the A2 map art unchanged.

## Open issues
- The seed has no member places, so the shots show the maps empty. The filter chips' ✓ is covered by the shared `Toggle` and its unit test, not by a shot.
- At 200% text in RU the weeks table scrolls sideways. A fade on the scroll edge would show that more plainly (designer, should fix, not blocking).

## Next
Follow-ups the panel found that this change did not cause:
- The RU legend's "Mud:" is untranslated.
- The readout carousel's text breaks mid-word at 200% text.
- The RU day-bar labels are cut to "100…" at 200% text.
- The open fold's band could become an ink rule for all of the map's folds (game artist, nice to have).
- Fit's sentence could add that it also zooms out to hold most of our members (adversarial, nice to have).
- `vitest related` cannot resolve `app/(private)` paths; CLAUDE.md's first verification step does nothing for those files.

Docs corrected under "Docs stay true": `docs/decisions/D139-officers-insights-page.md` (amendment 2026-12-02: the pulse's weeks are one table).

What was missing from the task prompt? Nothing blocking. The seed has no places from the last 14 days or from its KvK, so no map shot shows members.

PR: (added by the orchestrator)
