# feat/975-desk-shorter-on-phones

Part of #975 (the KvK debrief, after the Thanks PR #995 and the Posts PR #994).

## Built
- `Fold.tsx`: `FirstThenFold`, the desk's existing native `<details>` fold under a long list. It shows the first N rows, then a closed fold whose 44 px summary says "Show all (n)", n every row, and "Show less" while open. The rest of the rows are inside it, in the same order. A list of N rows or fewer shows whole. Fold's group is now named (`group/fold`), so a fold inside another open `details.group` (HowTo, FactsEditorParts) does not turn its caret or swap its text. No other caller used the unnamed group.
- KvK debrief (`/w/[slug]/insights/debrief`):
  - Thanks shows the first 8 members (`THANKS_FIRST`), in name order. Each row keeps its gain, might change, mud line and place line as text. The place note and the support line stay outside the fold.
  - Last KvKs shows 2 of at most 4 (`LAST_FIRST`): this KvK and the one before it, each with its tracker and late-Start lines.
  - Fighting in the mud shows its first 8 readings (`MUD_FIRST`), in time order. Each reading still opens to its names.
- Thanks moved from the page to `app/(private)/_ui/DebriefThanks.tsx` (with `Line` and `ROW`, which the page imports). The page was at the 400-line lint limit, and the test needs to render Thanks. Nothing else changed in Thanks.
- Copy: `fold.showAll` and `fold.showLess` in EN, PT-BR, FR and RU, stamped.
- Tests: `Fold.test.ts` checks the first rows, the closed fold with its count and the rest in order, and that a short list shows whole. `DebriefThanks.test.ts` checks that every name stays in name order, split at 8, with gains as text, `ph-no-capture` on both lists, and the support line after the fold.

## Decisions
- **First N rows on the debrief, not a whole-list fold.** The task asked for "first N plus Show all (n)". Members' and Home's weekly thanks fold a whole list above 12 people (owner's choice A, #995), and that stays unchanged. The debrief is different. It is a meeting page read top to bottom, and its rows carry figures, not only names. Its lead line already says "Members with kills gained: 72 of 80", and the page lead says names are in name order. With the count in the summary, the first rows do not read as a top list (panel, below). The risk that remains is that the first names in alphabetical order can, by chance, have rising gains. The officer persona noticed this on invented data.
- **One pattern.** The #1127 panel's idea of a separate tap for the place line alone was not built. Folding the rows already makes Thanks short (12.08 → 1.93 screens), and a second tap would be a second pattern.
- **Every width.** The fold applies on computers too, as Members' thanks does since #995. On 1280 the long lists are still many rows of figures.
- **Roll call, Recovery, Opponent unchanged.** Roll call is two flowing name lists of about 1.1 screens with 67 names. The others are short.
- PT-BR uses "Mostrar tudo ({n})", which is neutral, because the lists hold members, KvKs and readings.

## Deviations
- None from the task.

## Verified
- Heights at 360 × 800 (screens). The method was a throwaway harness, never committed: the debrief's `Sections` rendered with an invented KvK (72 thanked members with mud and place lines, 4 Last KvKs with late-Start lines, 17 mud readings, a 67-name roll call), the app's compiled CSS and fonts, and Chrome. The app's top bar is not included.

  | | before | after |
  |---|---|---|
  | EN page | 16.51 | 5.51 |
  | EN Thanks | 12.08 | 1.93 |
  | EN mud card starts at | 13.16 | 2.71 |
  | EN Roll call starts at | 14.87 | 3.87 |
  | PT-BR page | 18.44 | 6.00 |
  | FR page | 18.97 | 6.26 |
  | RU page | 14.76 | 5.39 |

  - With everything open, the page is 24.13 screens, against 23.95 before.
  - Light and dark give the same numbers.
  - No sideways scroll, and no summary, button or link under 44 px.
- Shots are in `orchestrator-tools/design/desk-975/`: full pages `before-360-*`, `after-360-*` (EN, PT-BR, FR, RU, light and dark, EN open), and one image per phone screen in `screens/`.
- Each deliberate break was restored, with its hash checked:
  - The summary counting only the hidden rows failed `Fold.test.ts`.
  - Thanks rows reversed failed `DebriefThanks.test.ts`.
  - Thanks never folding failed `DebriefThanks.test.ts`.
- All run through `heavy.sh`:
  - `pnpm vitest related --run` on the changed files: exit 0, 151 files, 1048 tests.
  - `pnpm check`: exit 2 the first time, on strict index types in the new tests. After the fix, exit 0: 3781 tests, i18n up to date.
  - e2e `desk.spec.ts`, `desk-insights.spec.ts` and `isolation.spec.ts`, on the phone project, against a fresh build and a private Postgres: exit 0, 51 passed. The isolation spec opens the debrief.
- Design panel on the shots:
  - Designer: APPROVED, no must-fix items.
  - Officer on a phone: APPROVED.
  - Adversarial: CHANGES REQUIRED for the missing handoff and for recording the decisions above; no code bugs.
  - Fixes from the panel: the neutral PT-BR wording, the mud comment no longer assumes 15-minute readings, the named fold group, the DESIGN.md entry, and shots retaken as true phone screens with the caret settled.

## Open issues
- "Show less" sits above the opened rows. With Thanks open, closing it means scrolling back up past about 64 rows. A second control at the bottom would need JavaScript.
- The contrast of the plum summary in dark mode was not measured. It is the same token as every other desk fold.
- The e2e ran on the phone project only (budget rule). The wide project was not run.

## Next
- Follow-up (officer persona): a name search or A–Z jump in the debrief's Thanks, if officers ask.
- Follow-up (officer persona, pre-existing): the Fighting in the mud lead is about 14 lines before the first reading, and "Download the card" reads as plain text at 360 px.
- Follow-up: `app/_ui/ShowFirst.tsx` (public, client state), `MemberHistoryBody.tsx` and `LiveStandings.tsx` show first rows with their own code. Consider sharing one pattern across public pages and the desk.
- The rest of the #975 audit: measure the other desk views at 360 px.

Docs corrected: `docs/DESIGN.md` gains a "Fold and long lists" entry in the desk components. It had no entry for the desk fold.

What was missing from the task prompt? How the debrief's first-N pattern relates to the whole-list fold chosen for Members' and Home's thanks (#995). I kept both and recorded why.

PR: (added by the orchestrator)
