# fix/963-kill-share

Issue #963, based on `origin/dev` fe0901f6. D173's calculation (#929, PR #993) is not in `origin/dev` yet, so this branch does not include it or depend on it.

## Built

- **Step 1 of the issue: D173 does not fix the share.** No page uses `lib/kills.ts`, and the guard test in PR #993 fails if any production code other than the tick imports it. Also, D173's rule 1 counts the members who are in the alliance at both readings of each pair. A bar compares two readings next to each other, and the total compares the Start (or the member's first reading) with the latest reading. So someone who gains kills and then leaves is still counted in the bars and left out of the total, under D173 as well. This branch follows D173 where the two agree: it shows a share only when both parts count the same people, and an unknown kills value makes the share unknown rather than counting it as 0.
- `memberGains` (lib/queries/live.ts) returns a third value for each alliance row, `sure`. It is true when two things hold. First, nobody who left the alliance before this row took kills that the bars counted. Second, at this row or an earlier one, nobody's kills went from known to unknown or back, and nobody's kills went down. The same SQL statement computes it, so no extra query runs.
- `pulseOf` decides `shares` (`sameKillers`). There must be one window. Every alliance with kills in a bar must be in the total, and every alliance that adds kills to either part must be `sure` at the reading where its change stops. An alliance that adds nothing to either part is not checked, for example an alliance with no members.
- The event page (`progressOf`) and the fight clock (`eventPulses`, which compare's pulse also reads) use `shares`. Without it, the busiest 30 minutes' share and each slot's share are null, and the text shows "—". The bars, the busiest time and its kills do not change.
- New tests: `app/_ui/kill-share.test.ts`, 11 tests on PGlite with the real readers. In `lib/queries/fight-clock.test.ts`, the seed now has one member holding the alliance's kills, like real samples. The 902 test's expected share changes from 50/140 to null, because its net loss is a member's kills going down.

## Decisions

- **A share needs proof (issue step 2).** Rows that carry only alliance totals, with no member data, can't prove who the kills belong to, so their share is "—". The same goes for rows cached before this change, which have no `sure`. Those show "—" until their cache entry is read again: `LIVE_MAX_AGE_S` for a live event, and `DONE_MAX_AGE_S`, or the next write, for a finished one.
- **Someone who returns doesn't hide the share.** A member who is missing from one reading and then comes back is in the total and in the bars. The total also includes kills from the reading the bars missed, as with a missed reading (issue 902). So the share is a share of the total the page shows.
- **Someone who leaves without gaining kills doesn't hide the share.** Their bars add 0, so both parts still count the same people.
- **Kills that go down, or kills that are unknown, hide the share.** In one window a null counts as 0 (D15). So a value that goes known, unknown, known makes the bars fall and then rise by that member's lifetime kills, and the busiest span can include the rise without the fall. A kills value that goes down can do the same on a smaller scale. D173 rule 2 also treats such values as unusable.
- **Discord doesn't use this share.** Its only shares are war turnout's, from `lib/notify.ts`, so nothing changed there. The text versions (`liveBusiest`, `liveBusiestDone`, `fightClockHeadline`), the Details table, `/api/events/[id]` and compare's pulse all read the same `busiest.share` or `clock.busiest.share`.

## Deviations

- None from the task. The 902 test in `lib/queries/fight-clock.test.ts` changed its expected share, as explained above. The busiest 30 minutes' kills and position in that test stay the same.

## Verified

All data is invented. No upstream call and no `/api/quota` request was made.

- `app/_ui/kill-share.test.ts`: each test checks the live page, the final page after the End, and the fight clock, and requires them to agree. Each slot's share must be present exactly when the busiest time's share is. The tests cover:
  - nobody moves, with a missed reading and an empty alliance: share 100/190, "53%" in both sentences;
  - the issue's case: someone leaves with kills, 3,220 kills in the bars against a total of 510 (dev shows 100%): "—", with "3.22K kills" kept;
  - someone leaves with kills outside the busiest time (dev shows 96%, below 100%): "—";
  - someone switches alliance: "—";
  - an alliance is in the bars but not in the total, because it was stale at the Start: "—";
  - someone joins with 9,000 lifetime kills: shown, 120/270;
  - someone is missing from one reading and then returns: shown, 60/180;
  - someone leaves with no kills: shown, 60%;
  - kills go known, unknown, known: "—";
  - kills go down: "—";
  - rows cached without `sure`: "—".
- Deliberate breaks, run against the new test file, `lib/queries/fight-clock.test.ts` and `lib/queries/live.test.ts` (31 tests). Each file was restored afterwards and its hash checked. Every break failed at least one test:
  - `origin/dev`'s code: 8 failed. This includes the issue's case, where dev gives a share of 1, which shows as 100%.
  - leaver check removed: 3 failed (the two leaver cases and the switcher);
  - unknown check removed: 1 failed;
  - falling check removed: 2 failed;
  - check that an alliance in the bars is in the total, removed: 1 failed;
  - no exemption for an alliance that adds nothing: 1 failed (nobody moves);
  - a missing `sure` trusted: 1 failed (old cache);
  - a returner counted as gone: 5 failed (every "shown" case that has a member who is absent from a later row, and the fight-clock slot shares);
  - the event page ignoring the proof: 8 failed;
  - the fight clock ignoring it: 7 failed.
- `pnpm vitest related --run` on the changed files, then `pnpm check` once on the final commit: see the agent's report.

## Open issues

- An event that has already finished shows "—" wherever its rows can't prove the share. Real events before member arrays were stored, if any exist, will lose their busiest-time share. I did not check production data.
- `memberGains` now also joins each member row with the alliance's later rows that member is absent from. This is in memory, at about 20 alliances × 150 members × 26 readings, only on a cache miss. I did not time it on Neon.
- No decision file was amended. D69 says the share is hidden only with several windows. Adding the rule "a share needs proof that both parts count the same people (issue 963)" to D69 or D83 is the orchestrator's call.

## Next

- When D173 replaces these readers (#929, PR D #945), the bars and the total should both come from its rule. The share then needs the same check: the members counted in each bar must also be counted in the total.
- Follow-up, not fixed here: in one window a null member kills value counts as 0 (D15), which also distorts the bars themselves. D173 makes it unknown.

What was missing from the task prompt? Whether old events whose rows have only alliance totals should keep their share. I chose "—" because the issue asks for "—" whenever the page can't prove it.

https://github.com/daniro-san/LAPTracker/pull/998
