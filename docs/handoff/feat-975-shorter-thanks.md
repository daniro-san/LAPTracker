# feat/975-shorter-thanks

Part of #975 (PR B: Thanks on Members and Home; the owner chose A on 2026-11-29).

## Built
- Members → "Top this week" (`MembersThanks.tsx`, the strip the owner called "uma tripa gigantesca"):
  - Every list says how many people it holds. A list of more than 12 people starts as a closed fold on phones and computers. Its summary is the heading with the count, then the full reason: "Helped the alliance every day this week · 98 people / All 1,000 Alliance Help coins on every day with a read, at least 5 days.".
  - Short lists stay open with their count in the heading.
  - Names flow in name order in a real `<ul>` (inline items, ", " between them, `ph-no-capture`, `bdi translate="no"`). They wrap and are never cut. A fold never shows some names and hides others.
  - "Say thanks to · 35 people" keeps one person per line with their achievement, with the same fold above 12.
  - Donors are unchanged. "Share the thanks" stays outside every fold, with the same people and text.
- Home (`HomeMembers.tsx`): with more than 12 different people, "Say thanks to" keeps its heading, and its grouped lines are one fold, "People in this week’s thanks · 98". Share stays outside.
- `Fold.tsx`: the same move out of `InsightsMore.tsx` as PR A, byte for byte, so the two PRs merge cleanly in either order.
- Copy in EN, PT-BR and FR: `thanks.peopleOne`, `thanks.people`, `thanks.inThanks`.
- Tests: new `MembersThanks.test.ts` (a long list folds behind its heading, reason and count with every name in order; a short list stays open with its count; Share comes after the folds; no "of N" or %). `HomeMembers.test.ts` adds the Home fold above 12 with Share outside it, and no fold at 12. The e2e `desk.spec.ts` taps Home's fold before reading a name, because the seed thanks more than 12 people.

## Decisions
- "More than 12" counts the people in that list. On Home it counts the different people in the whole grouped list.
- Names flow inline, so a long name can wrap at its own spaces. The decided prototype did the same, and a name-per-line or whole-name layout went past 4.5 screens with all lists open.
- A folded list has the fold's 1 px rule. Open lists keep their 2 px rule.

## Deviations
- None from the owner's choice. The prototype's separate "See all 99 names" row was not used: the summary itself is the heading, reason and count, as the task says.

## Verified
Real pages (e2e harness, local Postgres, the audit's seed: lists of 98, 98, 30 and 35 people), 360 × 800 EN, before = dev code, after = final code.
- Members "Top this week": 7.30 → closed 0.68, one open 1.93, all open 4.50. Share's bottom edge is 7.28 screens below the top of Thanks before, 0.66 after. Dark: same numbers. PT-BR: 7.99 → 0.71 / 2.24 / 5.16. 1280: 7.22 → 0.54 / 1.44 / 2.97.
- Home "Members this week": 1.88 → closed 0.56 (PT-BR 0.57, 1280 0.52).
- No sideways scroll, no cut text, no summary or button < 44 px. Screenshots checked: Members 360 EN light open, 360 EN dark closed, Home 360 EN closed.
- Deliberate breaks, each restored with its hash checked: fold over 13 instead of 12, Share inside Home's fold, no count on a list. The related tests failed for each.
- `pnpm vitest run` on the two test files: passed. `pnpm check`: see the commit report.

## Open issues
- Home's height with its fold open was not measured. The harness opened the wrong element. It should be close to the old 1.88, because the fold adds only its summary.
- The all-open limit (4.5) is met exactly in EN. PT-BR is 5.16 because its reasons and names wrap longer.
- `desk.spec.ts` was not run locally (budget rule); CI runs it.

## Next
- Other desk views from the #975 audit come after these two PRs.
- The "Say thanks to" lists on Members and Home have no `ph-no-capture`; they didn't before either. Follow-up: decide whether they need it.

What was missing from the task prompt? Whether "more than 12" on Home counts different people or name mentions across groups (I used different people).

PR: (added by the orchestrator)
