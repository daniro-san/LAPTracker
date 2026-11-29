# fix/999-same-people-share

Issue #999, based on `origin/fix/963-kill-share` 20b1bdd8 (PR #998, not merged yet). Rebase onto `origin/dev` once #998 merges.

## Built

- **Rule: the bars count only the people in the total.** `memberGains` (lib/queries/live.ts) now counts a member in an alliance's `step` only if they are also in that alliance's latest fresh row of the window. Those are the members whose `gained` makes the alliance's total. Each bar still needs the member at both readings of its pair, which is D173 rule 1. Someone who leaves or switches alliance takes their earlier kills out of the bars, as they are out of the total. In the alliance they join, they count from their first reading there.
- `sure` keeps only the unknown and falling check (D173 rule 2), now limited to the counted members. The leaver check (the `carried` and `gone` CTEs and their self-join) is removed, because a leaver is now in neither part.
- `sameKillers` and `pulseOf` are unchanged. They remain the single decision point. The event page (live and final), the fight clock (busiest share and each slot's share), compare's pulse, the text versions and `/api/events/[id]` all read the same `pulse` and `shares`, so they agree as before.
- D69: a new amendment of 2026-11-29 (issue 999), after the 963 one.

## Decisions

- **Rule choice: the bars count the total's people, and the total is not changed.** The alternative was to add leavers' kills up to their last reading to the total. That would change the kills gained that the standings and other pages show, and D173 rule 1 counts only members who are in the alliance at both readings. The real question, "what part of our kills happened in the busiest time", is about the people the page's total is about.
- **"Latest" means the alliance's latest fresh row,** the same row `standings` uses for `at`. A stale row after it does not change who is counted.
- **A leaver's unknown or falling kills no longer hide the share,** because those kills are in neither part.
- **The same filter applies to events with several windows,** per window. Their shares stay hidden (D69). Their bars lose a leaver's kills too, so one rule covers all events.
- D173 was not edited, because this branch does not touch D173's code (`lib/kills.ts`). The issue asks for the rule in D173 too. Whether to add a line there is the orchestrator's call.

## Deviations

- Changed expectations in `app/_ui/kill-share.test.ts` (from #998):
  - leaver with kills, the 963 case: "—" before, now shown. Bars 85 × 6, 170 of 510, 33%.
  - leaver with kills outside the busiest time: "—" before, now shown. 1000 of 1040, 96%.
  - switcher: "—" before, now shown. 300 of 700, from 12:45.
  - Each case's bars no longer include the leaver's kills.
- All other #998 expectations are unchanged, including the 902 case in `lib/queries/fight-clock.test.ts`.

## Verified
- Production (read-only, orchestrator, 2026-11-29): the set-based proof SQL on event 354 gave a total of 17,757,743, a busiest span of 14:30–15:00 UTC with 5,105,842 kills, and a share of 28.75%. odd_values = 0, alliances_outside_total = 0, members_not_in_latest = 1. #998's rule would have counted 5,105,862 kills (20 more, from the one leaver) and shown "—". After the release, the event page for 354 should show 29% (rounded) for 14:30–15:00 UTC.

All data is invented. No upstream call, no `/api/quota` request and no Neon connection was made.

- `app/_ui/kill-share.test.ts`, 13 tests. Each checks the live page, the final page and the fight clock, and requires them to agree. The cases:
  - shown: nobody moves (53%), leaver with kills (33%), leaver outside the busiest time (96%), switcher, joiner, returner (missing from one reading), leaver who gained nothing;
  - new: a stale last reading does not decide who is counted (62.5%);
  - new: a leaver whose kills went unknown, shown (60%);
  - still "—": an alliance in the bars but not in the total, kills going unknown and back, kills going down, rows cached without `sure`.
- Deliberate breaks, one per new rule, run against `kill-share`, `fight-clock` and `live` tests (33 tests). The file was restored after each one, hash checked:
  - step counts leavers again: 4 failed;
  - unknown check over every member: 1 failed;
  - latest row even if stale: 1 failed.
- The independent proof SQL, written from the rule, was run on PGlite against all 12 seeded scenarios. Its total, busiest kills and share (null included) matched the module in every case. That was a temporary check and is not committed.
- Cost, on PGlite with an invented event of 20 alliances × 150 members × 26 readings, members leaving over time, 5 runs each:
  - this branch: median 317 ms, then 324 ms on a repeat;
  - #998: median 454 ms.
  - This is relative only (load average about 10). The Neon figure is the orchestrator's run.
- `pnpm vitest related --run` on the changed files, and `pnpm check` on the final commit: see the agent's report.

## Open issues

- On a live page, an earlier bar can go down when someone leaves later. D173 rule 5 allows this, and the help copy (`ledger.livePulseHelp`) does not mention it.
- Someone who goes A to B to A is in A's total with the kills they gained while in B, because `gained` starts at their first reading in A. A's bars skip that period. The share is then lower than the true figure, never higher, as with a missed reading. D173's own reader (#945) treats this case as `switched`.

## Next

- When D173's readers replace these ones (#945), they should count the bars over the same people as here.
- Follow-up: say in `ledger.livePulseHelp` that the bars count today's members.

What was missing from the task prompt? Whether events with several windows should get the same bar filter (I applied it per window), and whether D173's text should change when its code does not.

PR: (added by the orchestrator after open)
