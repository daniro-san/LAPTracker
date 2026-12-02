# feat/909-members-first-screen (issue #909)

## Built
- Members thanks box (`app/(private)/_ui/MembersThanks.tsx`) is now one closed fold. Its line is "Top this week · N people", where N counts each person once across top donors, the week's people (progress, help and quests every day) and the most improved. Everything that was in the box (intro, donors, name lists with their own folds over 12 names, progress, Share the thanks) is inside it.
- A list that names every member says "Everyone (n)" instead of "n people" (new key `thanks.everyone` in EN, PT-BR, FR, RU, stamped).
- `MasterDetail` (`lib/brand/components/layout/MasterDetail.tsx`) has an optional `margin` slot. It comes first in the HTML (first on a phone). From 1024 px it sits at the top of the detail column, above the pane. Members passes the thanks line there. With an item open, the aside is the window's height less 40 px. The `Sheet` pane fills it, and the bar sits at the pane's foot. Follow-up and Former members get the same full-height pane.
- Table name cells (`MemberCell`) are at least 44 px tall (they were 36 px).
- From 1024 px the thanks line sits under a 2 px ink rule, as a margin note's head does.
- The shared `Fold` turns its arrow only when its own `<details>` is open (`[details[open]>summary>&]:rotate-180`). Before this, a closed fold inside an open one showed as open. That bug became visible because the thanks lists' folds now sit inside the thanks fold.

## Decisions
- The thanks line goes first on a phone, above the read's source line. It is no longer between the alliance week line and the check-in line. This follows the HTML-order rule (phone order = HTML order; the margin column moves right by grid placement) and "thanks first" (D75).
- The closed line always says a plain count. Only a list title says "Everyone (n)" (panel round 1: an officer read "Top this week · Everyone (60)" as "nothing special").
- Lists over 12 names keep starting folded inside the thanks fold (#975, owner's choice A).

## Deviations
- None from the issue's three items.

## Verified
- `pnpm vitest related --run <changed files>`: exit 0 (157 files / 1073 tests on the first commit; 41 files / 219 tests after the round-1 fixes).
- `pnpm check` on 0b294535 (the last code commit): exit 0 (556 test files passed, 5 skipped; 3795 tests passed, 27 skipped; i18n up to date). Panel round 2: designer, officer and adversarial all APPROVE.
- e2e on a fresh build: desk Members test, phone and wide, exit 0. `desk.spec.ts` plus `desk-flows.spec.ts`: 17 passed, exit 0. `isolation.spec.ts`: 37 passed, exit 0.
- Deliberate breaks, each restored with a matching hash:
  - Pane without the fixed height: e2e fails with 215 px instead of 760.
  - Row without `min-h-11`: e2e fails with 36 instead of 44 or more.
  - Thanks back in the lead: e2e fails, thanks x 248 instead of more than 654.
  - Without the "Everyone" branch, the unit test fails.
  - Without the outer fold, 3 unit tests fail.
- Measured on the e2e seed (11 members, top donors only):
  - At 360 px the first member row moved from y 1098 to 1003.
  - At 1280 × 800 the open pane is 758 px whatever the card's length.
  - Rows are at least 44 px.
  - With an invented 60-member alliance, the thanks box is 46 px closed. At 360 px it is 605 to 645 px open, depending on the language.
- Review panel at 360, 768 and 1280 px, light and dark (designer, officer on a phone, adversarial). Shots are in `wt/_shots/909/`.

## Open issues
- At the very end of a page the open pane is pushed up about 80 px, so its title leaves the window. The desk's Feedback footer under `<main>`'s content is below the master-detail grid, and a sticky item cannot leave its grid area. This was the same before the change (-82 px). Now it also happens with short cards, because every pane is full height. DESIGN.md and the Sheet comment now say so.
- On a phone the member list still starts below the first screen at 360 × 780 with the e2e seed. The source line, week line, alliance week line, Follow-up line, legend link and search sit above it. The issue's three items are done; going further needs a decision on those lines.
- "Top this week" is no longer a heading. The short lists inside keep their `h3` with no `h2` above them.
- `thanked()` counts people by name, because the most-improved list holds names only. Two members with the same name count once (this can only undercount).
- Pre-existing, seen in RU at 360 px: the card list's column labels ("Мощь / Вклад") sit above the count row and the copy button, away from the rows they label.

## Next
- Follow-up: keep the open pane's title in view at the very end of a page. For example, move the Feedback footer out of the flow under master-detail pages, or make the pane's height account for it.
- Follow-up: decide whether the lead lines above the Members list (source, week, alliance week, Follow-up, legend) fold or move to the margin column, so the list starts in the first phone screen.
- Follow-up: label the card list's column labels next to the rows (RU at 360 px).

Docs corrected under "Docs stay true": `docs/DESIGN.md` (Master-detail paragraph: full-height pane, margin slot, footer push; `MasterDetail` component entry), and the `Sheet` pane comment in `lib/brand/components/Sheet.tsx` (it claimed the pane is never pushed up past its title).

What was missing from the task prompt? Which "margin column" Members should use at 1024 px and up (it is a master-detail page with no ledger spread). I read it as the top of the detail column.

PR: (added by the orchestrator)
