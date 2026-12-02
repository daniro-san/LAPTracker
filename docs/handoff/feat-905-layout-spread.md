# feat/905-layout-spread

Part of #905 ("Public: D122 layout spread and full-row links"). Both points of the issue were still open on origin/dev at b6a77c71. None of #939, #900, #1161, #904, #906 or #901 had widened a public page or stretched these list links.

## Built
- Wider public pages (point 1):
  - `app/_ui/page-frame.ts`: `frameWidth(wide)` and `pageMain(wide)`. They give the public frame 960 px, or 1200 px (`--page-max`) for a page laid out for wide screens.
  - `SiteHeader` and `SiteFooter` take `wide`, so the bar, the navigation and the footer line up with the page.
- The ledger (`app/_ui/EventView.tsx`, which serves `/` and `/events/[id]`):
  - 1024 to 1279: one 1200 px column.
  - From 1280: a `Spread` with the new `wideMain` option. The main column holds the ledger and everything after it. A 16rem margin column on the right holds the status chips, the capture window, the legend and Jump to my alliance (`LedgerMargin` in `app/_ui/TopStatus.tsx`).
- The alliance page (`app/(pages)/alliances/[unionId]/page.tsx`): from 1024, a spread at 2/3 | 1/3. The main column holds the tabs and the members (or Joins & leaves). The margin column holds Joining, Growth and Where the week's kills came from.
- The event's alliance page (`app/(pages)/events/[id]/alliances/[unionId]/page.tsx`): from 1024, a spread at 2/3 | 1/3.
  - Main column: Members, Across events, Standing and Leadership.
  - Margin column: the capture window and the so-far line, the results' links, the legend, the names, the totals band and Biggest changes.
  - `Summary` moved, unchanged, to the sibling file `AllianceSummary.tsx`, because the page went over the 400-line lint limit.
- Phones: the HTML order is the old order, because the margin column comes first. The only change on a phone is 16 px of `Spread` gap.
- Full-row name links (point 2):
  - A name link in a list row is stretched over its row: the alliance list (`AllianceRows`), an alliance's members (`AllianceRoster`), Joins & leaves (`AllianceMoves`), Kills by time with its Not counted list (`KillsByTime`), `RangeMembers` with its Not counted list, and member history change rows (`MemberHistoryBody`).
  - `.text-link-stretch::after` now has `z-index: 1`. Before, the ledger tables' figure cells (`sm:relative`, the anchor for the `*` popover) were holes in the row's link from 640 px.
  - The row's own controls stay above the stretched link with `relative z-10`: Kills by time's alliance tag, Details, the counts' links and the `*`.
- `StatTable`'s joined and left links use `sm:my-0`. When "+1 joined · −1 left" wraps in a narrower column, each line is a full 44 px, so the second target can't cover the first.
- Two e2e tests in `e2e/public.spec.ts`:
  - "the ledger and alliance pages put a margin column beside the main one on a wide screen, first on a phone (#905)";
  - "a name link in a list opens its page from anywhere on its row (#905)".

## Decisions
- No new copy. The margin blocks keep their present look, with no ruled heads, so the 17 languages are unchanged. A first version used `MarginNote` heads ("Status", "Legend"). I dropped it: the heads added hidden `h2`s and a `bare` mode for two small blocks.
- The ledger differs from D122's "2/3 | 1/3 from 1024" (dated amendment added to D122). At 2/3, the ledger table was about 750 px at 1280 and 630 px at 1024 (912 before). Names, percents and the joined/left counts wrapped, and the e2e tap on "+1 joined" was taken by "−1 left". The persona review marked this as must fix.
- The ledger's margin is not sticky. `MarginPane` sticks at `top-4`, and the public site header is sticky, so the pane would slide under the header.
- Next update stays under the ledger, not in the margin as D122's page list says, so a phone's order does not change.

## Deviations
- D122's ledger spread starts at 1280 with a 16rem margin, not at 1024 with 1/3 (see Decisions). The orchestrator should confirm the D122 amendment.

## Verified
- Measured before building (local production build, e2e seed): every list's first row, hit-tested at five points across its width at 360 and 1280. Gaps found:
  - `/alliances`: rank and figures;
  - the alliance members: the whole row except the name;
  - Joins & leaves: the right part;
  - Kills by time: rank and figures;
  - the event's alliance members and Across events at 1280: the figure cells.
- Page heights, before → after:

  | Page | 1024 | 1280 / 1440 | 360 |
  | --- | --- | --- | --- |
  | Alliance page | 2879 → 1977 | 2879 → 1857 | 3521 → 3537 |
  | Event's alliance page | 2798 → 2052 | 2798 → 1810 | 4720 → 4736 |
  | Ledger | 3557 → 3577 | 3557 → 3442 | 4670 → 4686 |

- Deliberate breaks, both in one build, then restored with `git checkout`; shasum matched:
  - the ledger's `<main>` back to `pageMain()` (960 px): the spread test fails on wide ("Expected > 1100, Received 960");
  - `z-index: 1` removed from the stretch: the full-row test fails on wide at `/events/2/alliances/900101` (two of the three tap points hit no link).
- `pnpm vitest related --run <changed files>` on the final code: exit 0, 7 test files, 101 tests passed.
- `e2e/public.spec.ts` (phone and wide) on a fresh build of the final code: 42 passed, exit 0. A run before the `sm:my-0` fix failed one test ("tapping a ledger row's joined count…", wide): its tap on "+1 joined" was taken by "−1 left".
- `pnpm check` on the final code: exit 0 (Vitest 3822 passed, 27 skipped; i18n: 17 languages up to date).
- Persona review (a phone visitor, a designer, an adversarial reviewer) on 360/768/1024/1280/1440, light, plus dark at 360 and 1280, in `wt/_shots/905/`. Verdict: pass with changes. The two alliance pages passed. The ledger's must-fix items (names, percents and counts wrapping in the 2/3 column) were fixed by `wideMain`. I checked the result on new 1280 shots myself: one line each. The panel did not review it again.

## Open issues
- Should fix, from the review:
  - the event's alliance page totals band in the margin wraps "(−15.0%)" and leaves the `*` on its own line, as on a phone;
  - Across events in the 2/3 main column wraps "14:00 server time" and "−1 left".
- Nice to have: the alliance page's Joining box with only "As of 1 Dec" reads as empty; Kills by time's card (`max-w-2xl`) does not fill the ledger's main column.
- About 15 public pages still repeat the literal `scroll-mt-header mx-auto max-w-[960px] px-4 py-4 sm:px-6`. They could use `pageMain()`.
- `UpstreamBanner` and `AnalyticsConsent` stay at 960 px on the wide pages.
- With `-my-3 sm:my-0`, a ledger row that shows joined or left counts is about 24 px taller from 640 px (the counts' line is 44 px tall).

## Next
- Confirm or change the D122 amendment for the ledger (16rem margin from 1280).
- Follow-ups: the totals band's wrap in the margin; `pageMain()` for the other public pages; the banner width.

What was missing from the task prompt? Whether "the ledger and alliance pages" meant both alliance pages (I did `/alliances/[id]` and `/events/[id]/alliances/[id]`), and whether D122's 2/3 | 1/3 split is binding when the ledger table cannot fit it.

PR: (added by the orchestrator)
