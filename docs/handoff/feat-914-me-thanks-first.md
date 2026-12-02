# feat/914-me-thanks-first — Me: thanks before forms, and a head like the player page (issue #914)

## Built
- The member's own page (`/w/[slug]/board/me`) now shows the public player page's head (`DossierHead`) under "Your page". It has:
  - the member's photo, through `/img/avatar/[uid]` for the link's uid only;
  - their name, as a level-2 heading one size smaller;
  - Might, Kills and "Quest points this week" from their newest roster row;
  - the as-of line, which is that row's `source_updated_at`.
- "Your progress" has the public growth card's 7d, 30d and 90d chips (`GrowthRanges`, exported from `app/_ui/GrowthCard.tsx`), with `?range=` in the address and 30 days by default. Its lead line names the chosen number of days.
- The new order is:
  1. Where you're needed (first on phones, in the margin column from 1024 px).
  2. Your progress, with the last KvK thanks (#1105) and its tracker times (#1034).
  3. This week.
  4. KvK roles.
  5. Caravan roles (#1130).
  6. "Tell your officers" and "Days you are away" as two rows. Each row has a one-line summary and opens its form in the sheet frame (`MeSheetRow.tsx`). Closing a sheet with unsaved changes asks first (`useSheetDirty`).
  7. Squads.
- "This week" opens its readout on the newest day a read listed the member, or on today when no day has one. Before, it opened on Sunday, which is empty for most of the week.
- New pure helpers:
  - `reportSummary` (`lib/private/self-report.ts`);
  - `headOf` and `ownPhoto` (`lib/private/me.ts`);
  - `seriesOf(…, range)` and `weekCard(…).initial` (`lib/private/me-parts.ts`).
- `ownDays` returns `at` and reads 100 rosters instead of 40.
- New words in EN, PT-BR, FR and RU: `self.summary.*` and `me.head.quests`. `me.progress.lead` now takes `{n}`. The stamps are updated.

## Decisions
- The head's labels come from the public copy (Might, Kills), so they read as they do on the player page. The exception is quest points: it reads "Quest points this week" on Me, because the daily bars below it showed a different number (panel).
- The photo is read by its own `ownPhoto`, outside `meView`. That keeps the view's answer free of any "avatar" key, which the isolation test in `me/route.test.ts` scans for.
- Charts use the public card's `inRange` window (one rule for both pages). Because both ends are included, 7d draws up to 8 points, as it does on the public page.
- The forms keep their own Send buttons inside the sheet. They do not move to the sheet's bar.
- The facts are compact strings formatted on the server. The page does not use the public `Num` component, because it needs the public LocaleProvider.

## Deviations
- The issue lists the order as "needed, then progress and thanks, then sheets". KvK roles and Caravan roles are not named in it. They are forms, so I placed them after This week and before the two sheet rows, with Squads last. The panel accepted this order.
- `me/route.test.ts` was already over the 400-line lint limit on dev, a leftover of #1105. Because this PR touches the file, I joined one approve call onto two lines to bring it back under the limit.

## Verified
- `pnpm vitest related --run` on the changed files and `pnpm check`: see the final report for exit codes.
- Deliberate breaks, each restored and checked by hash. Each break failed exactly its test:
  - head uid ≠ link uid;
  - photo of another uid;
  - readout opening on Sunday;
  - range ignored;
  - a field taken back counted as sent.
- e2e `board`, `self-report` and `isolation` (phone and wide): 44 passed and 1 skipped (self-report runs on phone only), exit 0, run twice.
- Screenshots at 360 px, light and dark, before and after, in `wt/_shots/914/` (outside the repo).
- Lean panel (designer, a member on a phone, adversarial privacy). The first verdict was "changes required" because D142 and D154 were stale. The should-fix items were also applied: the name's size, the chevron and the quest points label.

## Open issues
- In dark mode, the pressed range chip is hard to tell from the others. This is the shared `GrowthRanges`, so the public pages have it too.
- The shared `AsOf` line is small at 360 px.
- `ownPhoto` also runs for a member who left the alliance, whose page never shows the photo. That is one wasted read and leaks nothing.

## Next
- Follow-up: the dark-mode pressed state of `GrowthRanges`, on public pages and Me.
- Follow-up: skip `ownPhoto` when `meView` returns `left`.

Docs corrected (Docs stay true): dated amendments to `docs/decisions/D142-a-members-own-page-on-the-board.md` and `docs/decisions/D154-a-member-tells-their-officers-their-own-facts.md`.

What was missing from the task prompt? Where the KvK roles and Caravan roles cards go in the new order; the issue predates them.

PR: (added by the orchestrator)
