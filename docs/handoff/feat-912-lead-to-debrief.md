# feat: Home and Insights lead to the KvK debrief (issue 912)

## Built

- `lib/private/kvk-debrief.ts`: `kvkDebriefLead` and `LEAD_DAYS = 7`. It returns the debrief's own KvK (`newestKvk`) and its Thanks figures (`counted`, `gainers`, `gained`). They come through the same `killsReader` and `thanksOf` the debrief uses (D173), so there is no second computation. It returns null from the 7th server day after the KvK's day (the next Saturday), and null with no debrief. While `kills-gained-paused` is on, the figures are null.
- `lib/private/kvk-debrief-card.tsx`: `thanksLine` takes only those figures. The debrief, Home and Insights now say the same sentence. With unknown or paused figures it says "No kills gained are known for this KvK.", never 0.
- `app/(private)/_ui/DebriefLead.tsx` (new): one card with "KvK of Sat, Nov 28", the Thanks line and "KvK debrief ›" (44 px). It is alliance-level only: no names, no ranking (D75).
- Home (`app/(private)/w/[slug]/page.tsx`): the card sits after the Opponent card and before Today and tomorrow. It is read only when Insights is on (D126).
- Home's Today: the KvK entry on the debrief's day links to the debrief instead of the Calendar (`nextItems` in `calendar-data.ts`, its 4th argument).
- Insights (`app/(private)/w/[slug]/insights/page.tsx`):
  - The same card sits under the page's lead line.
  - A `PageIndex` "On this page" lists the cards on the page. On a phone it is folded behind one row at the top of the main column. From 1024 px it is the first note in the margin. The cards were moved into `InsightsMain` to keep the page function under the lint limits.
- Copy: `debrief.lead.head` in EN, PT-BR, FR (`dictionary.insights-debrief.ts`) and RU (`dictionary.ru.ts`). The index title reuses "On this page" (`settings.index`).
- Tests:
  - `lib/private/kvk-debrief-lead.test.ts` (new, 2 tests, PGlite): the lead equals the debrief's Thanks figures from the KvK's day to the Friday after, and is null on the next Saturday. While paused, the figures are null and the line says no kills gained are known.
  - `app/(private)/_ui/calendar-data.test.ts` (1 test): the KvK on the debrief's day links to the debrief, and another KvK links to its Calendar day.

## Decisions

- "The days after a KvK" = 7 server days from the KvK's day. On the next Saturday, the next KvK or an Origin of the Curse takes over. Before a KvK's End is read, the previous KvK is already 7 days old, so no stale lead shows on KvK day.
- One card on both pages, placed under the head on Insights. The issue said "in its page head". `PageHead`'s meta line is muted text, which is not right for a figure and a link, so the card goes right under the head instead.
- The Insights index has labels only, no states. Its sections have no state that needs a look. It is folded on a phone because the review panel found the open list pushed the first chart below the first screen. On Insights the index is a table of contents, not Settings' checklist.
- Issue point 3 (the debrief's map card has the same empty state as Insights) was already met by issue 1088. Both pages render the same `KvkMapCard`, with the same `insights.map.none` / `event.empty` / `event.missing` lines. No change.

## Deviations

- The lead tests are in a new file. `kvk-debrief.test.ts` would pass the 400-line lint limit.

## Verified

- `pnpm vitest related --run` on the changed files: 149 files, 1049 tests passed, before the rebase.
- Deliberate breaks, one per rule, each failing its test, with files restored by hash: window off by a day; paused ignored; Thanks figures swapped; every KvK linked to the debrief.
- 360 px and 1280 px shots, light and dark, EN/PT-BR/FR/RU, on the e2e seed: `wt/_shots/912/`.
- Lean panel (designer, officer on a phone, adversarial): approved. One should-fix, folding the phone index, was applied and re-approved.
- `pnpm check` (heavy.sh): exit 0, 557 test files and 3794 tests passed, with the desk i18n check green after the translators kept the PT-BR, FR and RU values and `i18n:stamp`. An earlier run exited 1 only on those 3 unstamped keys.
- e2e `desk`, `desk-insights` and `isolation` on phone and wide (heavy.sh): exit 0, 64 passed and 1 skipped. The first run failed one wide test, the Time zones card's list of the headings after it. The margin's new "On this page" heading is intended from 1024, so `e2e/desk-insights.spec.ts` now expects it at that width. That spec change was linted and formatted; `pnpm check` ran before it.

## Open issues

- Home shows the Opponent card on any non-Origin-of-the-Curse day ("No opponent saved yet." on a Tuesday in the e2e seed): `isKvkDay(today)` checks the week, not that today is Saturday. This predates this change (issue 1030); it is a follow-up.
- The `kvk-map-a2` empty state on the debrief could not be seen in e2e: flags read as off there. It is the same component as on Insights.

## Next

- Follow-up: check that Home's Opponent card should only show on the KvK's Saturday (`isKvkDay` vs the weekday).
- Nice to have from the panel, not done: make the whole lead card the tap target; at 1280 px, put the lead card in the main column instead of across both columns.

Docs corrected (Docs stay true): `docs/DESIGN.md` (the PageIndex line now names Insights), and the header comment of `HomeNext.tsx`.

What was missing from the task prompt? How long "the days after a KvK" last (I chose 7 server days from the KvK's day).

PR: (added by the orchestrator)
