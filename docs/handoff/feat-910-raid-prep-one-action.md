# feat/910-raid-prep-one-action

Part of #910 (Raid prep: one count and one action).

## Built
- One count. `RemindBar` (`app/(private)/_ui/RaidPrepHead.tsx`) opens with one sentence from the grid chips' own counts: "7 not marked · 1 without a shield · 3 shielded" (`prepCount`, key `roll.prep.count`). It replaces "n of m marked" (Intro's progress line, now off on Raid prep), "To remind: n", and the tracker card's "Shield marks: 0 of 8 · ✓ 0 · ✗ 0 · 8 to mark" line.
- One action. "Remind n" (`roll.prep.remindAll`) copies the one ready message for the members to remind (the old "Copy one message"; same list, `toRemind`). It is the primary, full-width button below 640 px. After a tap it reads "Message copied" for 3 s. On a raid that has gone by, it is a plain chip.
- More. A `Fold` (the desk's shared `<details>`) with the summary "More" (`desk.more`, now passed through `rollWords`) holds "Show the n ›", "Copy n names" and "Show squads off the wall" (`MoreActions`).
- Day line. `raidHead` (`roll-call-data.ts`) now always returns "KvK {date} · raid at the reset", plus `ended`. `DayState` (`RollCallHead.tsx`) adds "· Today" in plum on the raid's day, or "· Ended" in muted ink after it, with the Calendar's words (`calendar.today`, `calendar.ended`). The Roll call list card uses the same `DayState`. The key `roll.prep.raid.past` ("Past raid · KvK {date}") is gone.
- Bottom bar. `RestBar` gets `inFlow`. Raid prep's bar now sits after the grid instead of sticking over it. It is gone when it would hold only the count, which removes the empty band at 1280. Other roll calls are unchanged.
- Copy in EN, PT-BR, FR and RU. I translated it by hand and stamped it with `scripts/i18n-check.ts --stamp`. Removed keys: `roll.prep.marks`, `roll.prep.marks.done`, `roll.prep.remind`, `roll.prep.remind.none`, `roll.prep.copyMessage`, `roll.prep.raid.past`. `roll.prep.copyHelp` now names "Remind".
- Tests:
  - `RaidPrepHead.test.ts` (new):
    - the sentence, Remind n, and the actions under More;
    - Remind n as a chip once the raid has ended.
  - `RollCallRest.test.ts`: the in-flow bar sits after the grid and goes when it holds only the count.
  - `roll-call-data.test.ts`: a past raid is `ended`, with no time.
  - e2e: `desk.spec.ts`, `desk-drilldown.spec.ts` and `isolation.spec.ts` read the new count, Remind n, More and "· Ended". The shared `prepCount` helper is in `e2e/fixtures/test.ts`.

## Decisions
- The "›" in the issue's "Remind n ›" was left off. The button copies a message and goes nowhere. In this app, "›" marks a tap that shows something.
- The filter chips (To mark 7 / ✓ 3 / ✗ 1 / All 11) stay. They are filters, and the sentence uses the same numbers.
- The tracker card keeps its own two actions: "Mark ✓ the n seen with a shield" and "To check by hand". Only its repeated counts line was removed.
- "Today" and "Ended" follow Me's words. Me's `Ended` component says "Started" while the day runs, and the Roll call list card already said "· Today", so the page says Today on the raid's day and Ended after it. This is decided by the server's day (`raidHead`), as the card does.
- "Sticky bar covering the grid" was read as Raid prep's bottom bar ("Mark the other n as No problem seen", or its count-only line). The sticky search row was not changed.

## Deviations
- None from the issue beyond the "›" above.

## Verified
- Through heavy.sh on 0ad2dc0b:
  - `pnpm vitest related --run` on the 16 changed source files: exit 0, 153 files, 1056 tests passed.
  - `pnpm check`: exit 0, with 3799 tests passed and 27 skipped, and i18n up to date (desk 3 languages).
  - e2e on a fresh build, using my own Postgres 18 and ports 3910/3911/54911: `desk.spec.ts`, `desk-drilldown.spec.ts` and `isolation.spec.ts`, filtered to Raid prep, the Roll call list and isolation. Exit 0, 46 passed, 1 skipped (the phone-only marking test on wide, by design).
- Deliberate breaks, one per behaviour. Each test failed, and each file was restored to its hash:
  - count fields swapped;
  - an action left outside More;
  - Remind kept primary when ended;
  - raidHead `ended` false;
  - the count-only bar kept;
  - a sticky class in flow.
- Before and after shots at 360 and 1280, light and dark: `/Users/danilordasilva/orca/workspaces/LAPTracker/wt/_shots/910/`.
- Panel (designer, officer on a phone, adversarial): APPROVED with no must-fix. Two should-fixes were applied: Remind becomes a chip on an ended raid, and RestBar's doc comment was moved back above it.

## Open issues
- When the tracker check is on, the counts do not obviously add up. For example, "8 not marked", "To check by hand: 5", "Mark ✓ the 3 seen" and "Remind 2". Remind leaves out the members the tracker saw with a shield, and nothing on the page says so. This was already true before this change (it showed "To remind: 2").

## Next
- Explain the remind count next to the tracker card, or make it add up with "To check by hand" (panel follow-up).
- Optional: leave out zero parts of the sentence ("0 without a shield · 0 shielded"). Consider "Copy reminder for n" if officers read "Remind" as a ping.
- Docs corrected: `docs/analytics/tracking-plan.md` (`remind` is "Show the n" under More, not beside "To remind: n"; the event is unchanged).

What was missing from the task prompt? What "Remind n ›" does on a tap (copy, or show the members), and which sticky bar "covering the grid" meant.

PR: (added by the orchestrator)
