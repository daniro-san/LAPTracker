# fix/1150-desk-panel-members-header (issue #1150)

## Built
- **Desk frame: the open pane keeps its title at the page end.** `SignedInFrame` (`app/(private)/_ui/Frame.tsx`) wraps the page in a `display: contents` element that sets `--page-foot` to `FEEDBACK_FOOT` (8rem, in `Feedback.tsx`). That is the height of the Feedback footer plus the page's bottom padding, rounded up. A read-only seat has no footer, so it gets no value. `MasterDetail`'s sticky aside has a negative bottom margin of `--page-foot` from 1024 px, so the pane may reach over the footer instead of being pushed up to the grid's end. Every desk page with a master-detail pane gets it: Members, Follow-up and Former members.
- **Members lead lines in one fold.** The new `app/(private)/_ui/MembersLead.tsx` is one closed shared `Fold` right above the search.
  - Its summary is the week and the read's "as of" time: "Week: Nov 30 – Dec 6 · As of Dec 3, 23:31 ST". The dates are short (`dateWords().dayMonth`).
  - Inside, in order:
    1. the read's source sentence and its "from the game" badge;
    2. the alliance week line;
    3. the check-in / Follow-up line;
    4. "What the labels mean" as a bold label over its three lines. This was the separate `Legend` fold; it is no longer nested.
  - Before the first end-of-day read, the source sentence (the "early" one) stays visible above the fold.
  - Nothing was removed. The page's `Legend` was folded into `MembersLead`.
- Tests:
  - `MembersLead.test.ts`: 2 tests (the fold and its summary; the early state).
  - `e2e/desk.spec.ts` Members test: on a phone, the search field is above the bottom tabs. From 1024 px, after scrolling to the page end, the pane's top is 8 px.

## Decisions
- Panel round 0 (designer, officer on a phone, adversarial) chose option A′ over three others:
  - B (keep the Follow-up line visible) was rejected because the line is already reachable twice: the list's "This week's list: Follow-up ›" and the tab.
  - C (move the legend after the list) was rejected because nobody looks there.
  - The as-of time stays in the summary as real text, so how fresh the list is never hides.
- The acceptance is "the search field is above the bottom tabs at 360 × 780", not "a member row is". The list's own chrome (filters, column labels, count row, group heading) is about 270 px and out of scope. With the five lines fully folded, the first row is at y 795 (the tabs start at 723).
- The fold is closed at every width. The lines are short and the wide layout has room, but a native `<details>` cannot open by width without JavaScript, and one design keeps the phone order equal to the HTML order.
- The footer allowance is a constant (8rem), not a measured height. Too much is harmless: the pane only overlaps the footer area, and the footer's button sits under the list column. Too little brings the push back by the difference.

## Deviations
- None from the task. No new copy: the summary and the label reuse `members.week`, the as-of words and `members.more`, so EN, PT-BR, FR and RU are covered by existing translations (i18n check: up to date).

## Verified
- `pnpm vitest related --run <8 changed files>`: exit 0, 39 files / 237 tests.
- `pnpm check` on the final code: exit 0, 572 files passed / 5 skipped, 3927 tests passed / 27 skipped, i18n up to date.
- e2e on a fresh build: `desk.spec.ts`, `desk-flows.spec.ts`, `isolation.spec.ts` and `feedback.spec.ts`: 58 passed, 7 skipped, exit 0. The Members test passed on phone and wide.
- Measured on the e2e seed:
  - Pane top at the page end: -81 before, 8 after. Checked on Members and Follow-up, at 1024 × 768 and 1280 × 800, light and dark.
  - At 360 × 780: the search field moved from y 731 to 522, and the first member row from 1003 to 795 (PT 799, FR 803, RU 823).
- Deliberate breaks, each restored with a matching shasum:
  - Without the negative margin, the wide e2e fails: pane top -81 instead of 8.
  - With the lead unfolded, the phone e2e fails (search bottom 901, tabs at 723) and both unit tests fail.
- Review panel (designer, officer on a phone, adversarial) on 360 px and 1024/1280 before/after shots in `wt/_shots/1150/`:
  - Round 1: the officer approved. The designer and the adversarial asked for the DESIGN.md and Sheet comment corrections, which are done.
  - Round 2: designer, officer and adversarial all APPROVE.

- CI follow-up (2026-12-04): `e2e/desk-kvk.spec.ts` "Members' head says Follow-up's numbers" read the Follow-up line, now inside the closed fold, so it found no link. It now opens the fold first with a new fixture helper, `openMembersLead` (`e2e/fixtures/test.ts`). No other spec reads the folded lines (the "Alliance Help" and "Everyone looks fine" checks in `desk.spec.ts` are on Home). After that: `pnpm check` exit 0 (3927 tests); e2e `desk-kvk`, `desk` and `isolation` at both widths: 51 passed, 2 skipped, exit 0.

## Open issues
- From 1024 to 1279 px the open pane covers the right end of the footer's hairline at the page end (documented in DESIGN.md).
- At 360 px there is about 50 px between the closed fold and "Search members". It comes from the list's own top spacing, out of scope here.
- Not shot (seed limits): Follow-up turned off, a long thanks list, the early state. The code paths are covered by the unit test (early state) and by `CheckInLine`'s existing branch.
- Officer copy note (panel round 2): the Follow-up count now sits inside a fold labelled with the week; officers reach Follow-up through its tab and the link under the list.
- `FEEDBACK_FOOT` must change with `FeedbackButton`'s classes; a comment in both says so.

## Next
- Follow-up: tighten the list's top spacing under the lead fold at 360 px (about 24 px saved), and look at the list chrome before the first row (filters, column labels, count row, group heading) if the first member row should also be on the first phone screen.
- Follow-up (from #909, still open): label the card list's column labels next to the rows (RU at 360 px).

Docs corrected under "Docs stay true":
- `docs/DESIGN.md`: the Master-detail paragraph (the footer no longer pushes the pane), the `MasterDetail` entry (`--page-foot`), and the Fold entry (the Members exception).
- The `Sheet` pane comment in `lib/brand/components/Sheet.tsx`.

What was missing from the task prompt? Where "the list starts" is measured: the search field or the first member row. I read it as the search field, because the list's own chrome is out of scope.

PR: (added by the orchestrator)
