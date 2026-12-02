# feat/911-today-first: Calendar and roll call, today first (issue 911)

## Built
- `todayFirst(rows, monday, today)` in `lib/calendar-time.ts`: splits a week's rows into today and later (`ahead`) and earlier days (`earlier`). Only the week that holds today (the server's day, ST) has earlier rows; other weeks are all `ahead`.
- `TodayThenEarlier` in `app/(private)/_ui/Fold.tsx`: the `ahead` list, then the earlier rows in the same order in the desk's one fold (#975), closed, summary "Earlier this week (n)". When nothing is ahead, an optional `none` line shows above the fold.
- Roll call (`app/(private)/w/[slug]/roll-call/page.tsx`): this week lists today's and later cards first; today's card says "· today (ST)" in plum, as the Calendar's day heading does; earlier cards fold, n = cards; while m of them still have members to mark (Not set above zero, from the cards' existing tally, no new query), the summary reads "Earlier this week (n) · m to mark" (`earlierSummary` in `roll-call-data.ts`, panel decision). With nothing ahead: "No roll call today or later this week." Other weeks and the Archived list are unchanged. The actions row under the list has `mt-6` (was `mt-4`) so the fold summary does not read as part of it.
- Calendar (`CalendarAgenda.tsx`, new `Week`): this week starts at today's day card; earlier days that hold an entry fold, n = their entries. Days with no entry are left out of the fold, except the day of a pending Undo line. The page still opens at the top (issue 412); "Today ↓" is kept.
- Copy: `calendar.earlier` and `roll.noneAhead` in EN, PT-BR, FR, RU; desk stamps updated.
- e2e: `openEarlier(page)` in `e2e/fixtures/test.ts` opens the fold when the page has one; used after each `/roll-call` visit in `desk.spec.ts` and `desk-drilldown.spec.ts`, because which cards are folded depends on the run's weekday.

## Decisions
- "On a phone, the Calendar opens at today" is done by folding the earlier days, not by scrolling: the owner's issue 412 rule says the page opens at the top. The same behaviour at every width (one behaviour, simpler); from 640 px the month grid still shows the whole month.
- The fold sits after the upcoming items on both pages ("today and upcoming first").
- The Calendar's n counts entries, not days, and empty earlier days are left out (panel: "Earlier this week (0)" holding blank days was noise).

## Deviations
- "· m to mark" in the roll-call fold's summary goes beyond the issue's wording; the panel decided it (an officer marks a roll call after the event, often after the server midnight folds it).
- The panel also asked to make the fold's ▾ `inline-block` because it did not turn. It does turn: it is a flex item of the summary, and in the built app its computed `rotate` is 180deg once open (an element shot shows ▴). The earlier screenshot was taken during the 150 ms transition. `Fold.tsx` is not changed for this.

## Verified
- Tests: `app/(private)/_ui/roll-call-data.test.ts` (the fold counts the folded roll calls still to mark; a team nobody is on is not; none to mark leaves "· m to mark" out; break `notSet > 0` to `>= 0` failed it, file restored, hash checked), `lib/private/calendar-time.test.ts` (today first in ST across the server midnight: 23:59 ST keeps the day ahead, 00:00 ST folds it; another week has nothing earlier) and `app/(private)/_ui/Fold.test.ts` (an empty today says so above a closed "Earlier this week (2)"). Deliberate breaks: `<` to `<=` in `todayFirst` failed the first; dropping `none` failed the second; both files restored (hash checked).
- `pnpm vitest related --run <changed files>`: exit 0, 2,072 passed. vitest could not resolve `app/(private)/w/[slug]/roll-call/page.tsx` (the brackets read as a glob), so that file was left out of `related`; `pnpm check` covers it.
- `pnpm check`, the desk-calendar, roll-call (desk.spec.ts and desk-drilldown.spec.ts) and isolation e2e: see the report.
- Panel at 360 px (designer, officer on a phone, adversarial) on before/after shots in `wt/_shots/911/` (simulated Thursday 2026-12-03): all three APPROVE, no must-fix; should-fix items on empty earlier days, spacing and a comment were applied.

## Open issues
- A `#d-<day>` address into the closed fold relies on the browser opening `<details>` for a fragment (Chrome does; iOS Safari not checked). No link in the app points into the fold today ("Today ↓" points at today).

## Next
- Follow-up (designer): "Today ↓" now points at the first day card in this week; consider hiding it there.
- Follow-up (pre-existing): last Sunday's roll calls leave view on Monday because the week rolls over.

Docs corrected under "Docs stay true": `docs/DESIGN.md` (Fold and long lists: the week lists' today-first fold).

What was missing from the task prompt? Whether the Calendar should fold at every width or only on a phone, and where the fold goes (before or after today).

PR: (added by the orchestrator)
