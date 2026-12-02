# feat/wide-layout-followups

Closes #1172 ("Wide layout follow-ups: wrapped totals, a fuller ledger side column, and the remaining 960 px pages"). Started from origin/dev after #905 (PR 1173) merged, rebased onto origin/dev at cb4d161e (#1174).

## Built
- Should fix 1, the event's alliance page totals band: the split's tappable `*` stays on its percent's line. `Delta` (`app/_ui/Num.tsx`) takes a `mark` that it puts inside its last unbroken piece; `Summary` (`AllianceSummary.tsx`) passes `SplitMark` there. The percent still goes under the change in a narrow cell, as designed.
- Should fix 2, Across events:
  - `EventLead`: the day and the tracker time are each one piece. From 768 the time is under the day in every row; on a phone card it stays beside the day.
  - `joinedText` and `leftText` (`app/_ui/format.ts`) put a no-break space between the count and its word, so "−1 left" never splits (Across events, member history, the ledger's counts, Event vs event).
- The remaining public pages use `app/_ui/page-frame.ts`:
  - `pageMain()` on alliances, alliance history, balance, flow, merge, events, compare, fight clock, players and the player page;
  - `frameWidth()` on /brand, `EmptyEvents` and `ErrorPage`, whose padding differs.
  - /admin's `AdminShell` keeps its own 960 px: it is not a public page.
- The banner and the cookie bar take the page's frame width:
  - `frameWidth(true)` adds a `frame-wide` marker;
  - `globals.css` sets `--frame-max` to 960 px, or to `--page-max` (1200) while the page has a `frame-wide`;
  - `UpstreamBanner` and `AnalyticsConsent` use `barWidth` (`max-w-(--frame-max)`).
- The ledger's side column from 1280 (`/`, `/events/[id]`), the panel's choice:
  - The KvK matchup sits under the status, the legend and Jump to my alliance, beside the ledger.
  - `Spread wideMain` takes `beside` and `after` slots. At xl the grid areas are `main margin / main beside / after beside`, with rows `auto 1fr auto`, so the matchup starts under the notes and neither column gets a gap. On a phone, the HTML order and the spacing are as before.
  - `LivePlaces` is now a provider with two `LiveSlot`s (above, below). The live sections are passed once, so the server renders them once even though the main column is split in two.
  - `LedgerMain` (new file `app/_ui/LedgerMain.tsx`) holds the ledger down to Next update. `EventView.tsx` was over the 400-line lint limit.
  - Matchup switches between its tables and its cards at its own width (`@container`, `@xl` = 36rem), not at the window's 640 px. In the tables, the heads hold only the server name, and each side's note is a line under the table. In the notes and in "Alliance by alliance", each " · " part is unbreakable (`Parts`).
- Kills by time (server, `ServerKillsByTime`): from 1280 the card fills the main column (`max-w-2xl xl:max-w-none`). Its two forms stay within `--form-max` (`Measure form`), and from 1280 its intro is held to the 65ch measure. Below 1280 nothing changes.
- 5 new e2e tests in `e2e/public.spec.ts`, each marked (#1172): the split `*` on its percent's line; Across events' time and left count on one line; the bars' width variable equals the page frame's; the matchup beside the ledger at 1280 and after Next update on a phone; Kills by time's card as wide as the ledger. The D152 matchup test now expects the tables at 1280 as well, with the notes under them.

## Decisions
- Side column: the panel (designer, war lead, adversarial) chose the KvK matchup over Kills by time, which is a form plus a long list and would not sit beside the ledger without changing the phone order. Its conditions were met:
  - the matchup starts under the notes, and the main column has no gap;
  - below 1280 the pages match the before shots;
  - a non-KvK event keeps today's margin;
  - no extra reads, no frame in the margin, the margin is not sticky.
- The matchup's phone tables changed with the margin's, as round 1 asked: the notes moved under the table and the heads are one line. The ledger at 360 is 53 px shorter.
- Banner and cookie bar: the root layouts that draw them don't know the page, so the page's frame sets a CSS variable (`:root:has(.frame-wide)`), rather than threading a prop through both layouts.
- The no-break space lives in `joinedText` and `leftText` rather than at one call site, because every user of those helpers shows them as text.

## Deviations
- None from the task. Beyond the issue's list, the panel asked for the matchup's compact-table notes to move under the table, and for Across events' time to sit under the day from 768. Both are done.

## Verified
- Page heights before → after (seed data, light):

  | Page | 360 | 1024 | 1280 |
  | --- | --- | --- | --- |
  | Ledger `/` | 4686 → 4633 | 3577 → 3577 | 3442 → 2919 |
  | `/events/2` | 4734 → 4681 | 3625 → 3625 | 3490 → 2967 |
  | Event's alliance page | 4736 → 4716 | 2052 → 1992 | 1810 → 1810 |
  | Alliance page, events, players | same | same | same |

  - The events and players shots are unchanged by the frame helper; the panel found them identical before and after.
- Deliberate breaks, all five in one build:
  - the split mark outside the percent;
  - the tracker time allowed to wrap;
  - `:root:has(.frame-wide)` renamed;
  - the matchup moved back into `after`;
  - Kills by time's `max-w-2xl` put back.

  Each matching test failed on wide (7 failures over both projects; the matchup and Kills by time breaks change nothing on a phone, so those tests passed there). The files were then restored with `git checkout` and their shasums matched.
- `pnpm vitest related --run <changed files>`: exit 0, 77 test files, 524 tests passed.
- `e2e/public.spec.ts`, phone and wide, on a fresh build of the final code: 52 passed, exit 0.
- `pnpm check` on the final code: exit 0 (Vitest 3830 passed, 27 skipped; i18n: 17 languages up to date).
- Panel (designer, war lead, adversarial):
  - Round 1: CHANGES. The must-fix was Kills by time widening at 1024. The should-fix items were the matchup heads' notes and Across events' rhythm.
  - Round 2: APPROVE. Its nice-to-have, "2 of 2" splitting in a note, is fixed.
- Screenshots: `wt/_shots/wide-fu/` (`before-*`, `after-*`, 360/1024/1280 and 1280 dark, plus `after-event1-*` and `after-matchup-opened-1280.png`).

## Open issues
- Nice to have, from the panel:
  - The split `*`'s 44 px target is centred on the star, so the star sits about 20 px right of its percent.
  - In "Alliance by alliance", the change line may break at its " · ". The parts stay whole.
- Found while reviewing, not changed: on `/events/1`, Server pulse reads "Busiest 30 minutes: 10:45–11:15 server time · — of the kills". The share shows "—" although the server's kills are known.
- The alliance page's Joining box reads as empty (a nice-to-have in the issue, outside this task's scope).
- The banner and cookie bar width has no visual check: the seed has no outage and analytics is off in e2e. The test checks the variable they read.

## Next
- Follow-ups: the split `*` target position; Server pulse's "—" share on `/events/1`; the alliance page's Joining box.

Docs corrected under "Docs stay true":
- `docs/DESIGN.md` "Layout components": the ledger's margin, every public page on `page-frame.ts`, the bars' width. `AppShell` no longer says the public pages keep their own 960 px copies. `Spread` gains `beside` and `after`.
- Dated amendments: `docs/decisions/D122-responsive-layout-system.md` (the ledger's margin holds the matchup) and `docs/decisions/D158-charts-honest-scales-and-tap-to-read.md` (rule 6 switches on the matchup's own width).

What was missing from the task prompt? Whether "the remaining 960 px pages" included /admin (taken as no: the task says public pages) and whether they should go wide (taken as no: they move to the helper at 960 px).

PR: (added by the orchestrator)
