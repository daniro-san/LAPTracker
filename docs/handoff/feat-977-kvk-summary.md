# feat/977-kvk-summary — Public KvK summary: the results row links the KvK matchup and the mud (2026-12-03)

Issue #977. Decision: [D183](../decisions/D183-public-kvk-summary-is-the-results-row.md).

## Built

- Phase 1: one agent played five personas on a written brief of the event page: a war lead, a member of an alliance that did badly, a recruiter, a product strategist, and an adversarial reviewer for privacy and fairness. They chose option B (D183): no summary page, no summary sentence, no result.
- `app/_ui/EventResults.tsx`: `eventResultLinks` builds the event page's links. "KvK matchup" and "Mud fights" come first, then the D171 links in their order. Each link shows only when its section is on the page.
- `app/_ui/KvkMud.tsx`: `loadKvkMud` holds the section's condition and read: KvK day, `kvk-mud` on, the shared cache entry. `EventView` calls it once and passes the result to both the section and the link. `KvkMud` now takes `data`. The mud is still read once per view.
- `app/_ui/Matchup.tsx`: `MATCHUP_ID`. Both linked headings get `scroll-mt-header`.
- Copy: the matchup link reuses `kvk.title`. New key `ledger.resultsMud` = "Mud fights", in all 17 translated languages, stamped. pt-BR came back as "Mud: lutas" and was changed by hand to "Lutas mud", to match the other languages.
- Tests:
  - `app/_ui/EventResults.test.ts`: two unit tests. One checks each link shows only with its section. The other checks the order and the targets.
  - `e2e/public.spec.ts`: one test. On a KvK, the first link is the KvK matchup, and it lands clear of the sticky header.

## Decisions

D183 (new): the public KvK summary is the existing results row. No new feature flag. Each link follows its section's existing flag (`kvk-matchup`, `kvk-mud`), so a second flag could show a link with nothing behind it.

## Deviations

- No new PostHog flag, although the task prompt allows one for a new public feature. The panel judged this a navigation change to sections that already have flags.
- The panel ran as one agent playing five personas on a text brief, not on screenshots, to stay within the budget rule (at most one persona check).

## Verified

- `pnpm vitest related --run` on the 6 changed files, through heavy.sh: exit 0, 275 files, 2082 tests passed.
- Deliberate breaks, each restored, with the hash checked:
  - showing the mud link without its section failed "links … only when the page has those sections";
  - changing the matchup link's target failed "puts them first … each to its section's heading".
- `e2e/public.spec.ts`, through heavy.sh, on a local Postgres with password auth: exit 0, 56 passed. That includes the new test at phone and wide widths, and the D171 tests #939 (Kills by time is still on the first screen at 360 px) and #900.
- `pnpm check`, through heavy.sh, once on the code's final commit: exit 0, 572 test files and 3,927 tests passed (5 files and 27 tests skipped).
- Shots, invented e2e data, event 2: /Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/977/ (`event-top-360.png`, `event-top-1280.png`, `results-row-*.png`, `after-tap-matchup-*.png`).

## Open issues

- The "Mud fights" link was not seen in a browser: e2e runs with `kvk-mud` off and has no place data. It is covered by the unit test only.
- Shots are light theme only, at 360 and 1280 px. No 640 px or dark shots, and no designer review of the shots.

## Next

- When the public finished-KvK map ships (#928, D163), add its link to this row, after the End only.
- A public result needs its own decision, once "won" and "lost" have a defined meaning.
- After the 2026-12-12 check turns `kvk-mud` on, look at "Mud fights" in a browser and re-test the label with a member of an alliance that did badly.

Docs corrected under "Docs stay true": none. The DESIGN.md `result-links` entry is still accurate.

What was missing from the task prompt? Nothing blocking. The issue's design list (point 6: link previews, a missing End, several windows) is already covered by the existing page, which this change does not alter.

PR: (added by the orchestrator)
