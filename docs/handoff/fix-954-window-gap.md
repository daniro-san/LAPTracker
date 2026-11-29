# fix/954-window-gap: no figure counts the time between two event windows (#954, PR #957)

## Built

Each window is worked out from its own readings, and the windows are added up (D160). Everything here applies only to events with several windows. Events with one window keep every figure and text.

**First part (reviewed at `bb5b801a`).** On dev, these views counted the time between windows: live standings with the kills total and the busiest share, the fight clock, War turnout so far, ± Might and ± Kills on the alliance page, "Through the event", the `*` split and the base of Movers' percent.

**After the review (items 2–5) and the #951 agent's case:**

| Item | Before | Now |
| --- | --- | --- |
| 2. Unknown kills | Not sent at window 2's Before: 1,101,470 at the End. At window 1's After: −1,099,830. At both: 1,320 | 310, 170 and 160, the same in the standings, ledger and turnout. In each window, a member with unknown kills at either reading used has no known gain there. Member figures add up the windows with a known gain, or show "—" |
| 3. Shares | An alliance with no total was in the busiest 30 minutes and the shares (100%, slots up to about 203%) | It is in no bar, interval split, busiest span or share on the event page, fight clock and compare pulse (the same case: 18.75%). The page names those left out, or gives their number (`ledger.noTotal`, 17 languages). When no alliance has a total, the pages say that, not "too few readings" or "no readings" |
| 4. `*` split | Counts were Start to End, amounts per window: 4 people beside 1 person's kills | Both count the same joins and leaves, window by window, and the lines open no list. "Without them" is the standings' figure for the same readings. The plain `*` and "members left" count people who left inside a window |
| 5. "Stale" | Shown when the Start and the latest reading were both fresh | `killsRange.gap` |
| Window 1's End missing (#951 agent) | dev: "During the event" showed 2,154 kills per alliance, gap included | `bb5b801a` already handled it. Between windows: the known part (6 kills) at its real time (02:30). In window 2 and at the End: "—" |

### Every reader and where its total comes from

| Readers | Source | Null rule now |
| --- | --- | --- |
| Ledger, event link card, alliance Movers, compare's alliances, the End's Discord text and picture | `getEventDetail`, stored totals through `windowedStart` | `unknownKills` corrects the totals of the rows between windows; they are used only for changes and never shown |
| Alliance summary and its link card | `getAllianceDetail`, the same way | the same |
| Alliance history | `allianceHistory`, the same way | the same |
| Member Movers, compare's members, compare one player, player history, Me's kills thanks | `windowedStart`, which keeps each window's kills in `windowKills` | `delta`, with `knownKills` (Me calls `knownKills` itself; KvKs only) |
| Member list (± Kills and its order), War turnout (so far, End, Discord text and picture), Kills by time | each member's kills at each window's readings | `knownKills`, with a window's readings from `memberGap` (the list and turnout) or `innerKills` (Kills by time) |
| Live standings, kills total, pulse, fight clock, compare pulse | `memberGains` and `pulseOf` | in SQL, when `event_windows` has several rows |
| Kill share vs might share | `stayedGains`, per window | in SQL, from `event_windows` |
| `*` split | `rosterChanges`, per window | a joiner unknown at the first reading counts all their kills at the After as brought in; unknown at the After, they brought 0 |
| "Through the event" | one change per step | unknown gives "—", as before |
| KvK matchup, recap, debrief, desk map, Insights, Follow-up | KvKs only, one window | no change |
| Ranks, level, members, joined and left, "since the previous event", daily history, the API | no event kills total | no change |

Live views use the configured windows. Views of an event with an End use the End's window number, which is more than 1 only with several windows. `event_windows` decides that when the End is stored. Two shared places, `delta` with `knownKills` and `unknownKills`, cover most final readers, so this was not a large change.

## Decisions

- D15 has a narrow amendment dated 2026-11-28, for events configured with several windows, until D173. It is based on the owner's answer on #929 ("unknown kills at either reading never count as a gain, on any page"). War turnout counts members with a known gain in at least one window, so a member whose kills are always null is not in its count. The D160 and D69 amendments of this branch were corrected.
- "Counted as 0" is not shown in these events. The text stays in every language because events with one window still use it.
- A window's finished After is a reading for the standings and turnout. The total between windows is then window 1's result, and it keeps the gains of people who leave later.
- An alliance with no total is left out of the whole pulse, not only its shares, so the bars, busiest span and splits cover the same alliances.

## Deviations

- The `*` split, the plain `*` and Movers' percent are figures at the End. They were wrong for the same reason, so they are fixed here.
- The one new text was translated in this session, following the translator's rules and each file's own words, and then stamped. The skill uses one agent per language; none was started, so no one else has checked the translations. Only German was seen on a page.
- `lib/compute.test.ts`, a D160 property test: the old test said that unknown kills in any window make the whole change null. The D15 amendment replaces that rule, so the test now checks the new one, worked out without `knownKills`, on the same random inputs.

## Verified

- **Reviewer's cases:** running their `cases.spec.ts` before these fixes gave exactly their saved results, so their findings are correct. Afterwards, the null, share and split cases give the figures above. "Without them" now equals the standings: 352, 322 and 170.
- **Model:** their independent model, changed only in a temporary copy to the new null rule and limited to two windows, found no differences in 200 live and 200 final events, half with nulls. It checks 465 standings, 200 turnouts, 751 pulse parts, 291 shares, 600 ledger rows (also in compare and history), 540 splits, 268 "Without them" figures, 793 Movers, 436 End turnouts and 1,853 member changes. In 2 live events without nulls, the pulse's kills still add up to more than the total. The cause was not traced. One possible cause is that someone who gains kills and then leaves is in the bars but not in the newest reading, as with one window (D69).
- **Missing readings:** window 1's End or window 2's Before was never taken, failed, stale or running, for one alliance or both (a reading never taken is missing for both). With the four complete states, this is 60 states, live and final, in the main readers. No figure the size of the gap appears at `bb5b801a` or now (30 states on dev). A running reading counts for the alliances it has already read.
- **Tests:** `app/_ui/window-rules.test.ts` (19), `app/_ui/window-gap.test.ts` (24) and one in `ComparePulse.test.ts`. Run on `bb5b801a`'s code, 14 of the 45 tests in these files failed, including tests for items 2–5. Item 5 is checked in the same page test as item 3's note. The missing-End, stale Before and running After tests pass there, because that code was already right. Putting the dev error back for standings (22 failures), turnout and the timeline, and four other errors, shows that the tests catch a missing boundary or crossed window. A stale Before and a running After are also caught. After that run, three tests got more checks and one new test was added; these were not run on `bb5b801a`'s code.
- **Broken on purpose:** 36 changes (9 for the missing End and the unprotected cases, 27 for items 2–5), each put back and checked by hash. 35 were caught at first. The other, counting the split Start to End, survived because the test had two people on both sides. The changed test catches it. The changes of the first part were not run again.
- **One window:** in the reviewer's comparison (160 events), all 739,721 values are the same as their saved dev results, except `windows`, which is always 1. In the 400 seeded events (200 live, 200 with an End), every compared output is the same too. These ran before the last spacing change. Their dev results are from before #948, a desk change.
- **Cost,** 20 alliances × 100 members, with the reviewer's test on PGlite (three runs of each version, one at a time). Each range is the lowest and highest of the three run medians:

  | Two windows, ended | `bb5b801a` | Now |
  | --- | --- | --- |
  | Event page | 17 queries, 16,248 rows, 95–256 ms | 18 queries, 16,248 rows, 101–227 ms |
  | Progress rows | 2 queries, 321 rows, 24–47 ms | 2 queries, 321 rows, 27–61 ms |
  | Alliance page detail | 4 queries, 404 rows, 3–12 ms | 5 queries, 404 rows, 6–14 ms |
  | Alliance history | 3 queries, 244 rows, 2–10 ms | 4 queries, 244 rows, 4–13 ms |

  With two live windows, the event page has 14 queries and 6,110 rows (13 and 6,108 before). Any event without an End, also with one window, has one small query more, for turnout's configured windows. The computer was busy, so these times overlap. On Postgres 18, in 38 alternating runs of each version, `memberGains` took 41 → 38 ms (live) and 43 → 37 ms (ended) with two windows. With one window, it took 109 → 132 ms and 91 → 108 ms, about 20% more, under load and only on a cache miss. `unknownKills` took 2–3 ms, or under 1 ms for one alliance. These were hand-written copies of the queries. Cache keys and lifetimes did not change.
- **Pages:** a production build with invented data at 360 px, light and dark, with Next's data cache cleared before the last complete set: 13 views in both themes, including an alliance with no total, a missing End for everyone, the fight clock, compare and German. None scrolls sideways. Five screenshots were looked at. The last spacing change was rebuilt, and that page was looked at in light only. The `*` split was not checked on a page.
- **Checks:** `pnpm vitest related --run` passed (1,838 tests, 1 skipped). The first `pnpm check` failed only on the D160 property test above. The related tests had passed because their random inputs did not reach that case. The new test also passed with the failing input and 200,000 random ones, in a temporary copy. This was the first fix round. The second `pnpm check` passed (2,561 tests, 4 skipped, plus drift and i18n); after it, only this line and one number in this handoff changed. The e2e suite was not run.

## Open issues

- **Item 1** (late admin re-runs, `app/api/snapshot/route.ts` and `lib/run.ts`) belongs to the #951 agent. It needs its own fix before 12/05, and this branch does not change those files.
- **#945 must keep this PR's `changeTo`, `memberGains` and `readings`.**
  - `changeTo` adds up each window's members. #945 adds up only the newest reading's members, so someone who leaves between windows loses their window 1 kills.
  - `memberGains` also has the null rule.
  - `readings` includes window 1's After, so the total between windows is window 1's result. #945's `movers.ts` merges without a conflict, but its `latestSamples` reads only samples. Between windows, member Movers so far would stop at window 1's last sample while the standings show its After. Use the same readings there, as `newestReadings` in `turnout.ts` does.
  - Movers so far needs the null rule too. Keep `windowedStart` with `delta` (or `knownKills`), and do not replace a null with 0. Its alliance Movers must use the standings' change.
  - `withLatest` has the same problem as `latestSamples`, and `memberGaps` must become `memberGap`, which keeps each window's kills.
  - GitHub's version (`a3a08796`) has conflicts in 21 files, including `docs/DESIGN.md`, which this PR does not change. Its newer local commits were not checked.
- **PR C (feat/929-kills-calculation)** merges without a text conflict, but `scripts/kills-proof.sql` copies the old rules. `live`, `live_turnout` and `step` join windows, and other old rules in the two-window cases treat null as 0. `lib/kills-proof.test.ts` compares them with today's readers, and its two-window data has nulls. From reading the code, those cases are expected to fail after both merge; this was not run. Update the proof and its causes first. #936 has no text conflict. They were not tested together.
- **Partial figures:** a member's or alliance's figure can leave out a window without a mark on the page, for example window 1's gain when window 2's is unknown. When everyone's kills in an alliance are unknown in one window, its total is only the other window's known gains, or 0 if there are none. D173 should show the windows separately.
- **Might** keeps its rules. A null might was not seen in the fixtures. In an alliance total it still counts as 0, so it could count the gap. In Movers, compare and player history, a null might still makes both changes "—", but the member list still shows the kills.
- When no alliance has a total, the pulse is replaced by the note, so valid 15-minute bars are hidden too.
- `killsRange.gap` says a reading "is missing". It is also used when the reading between windows failed or was stale, as in Kills by time.
- Kills by time's line for members not counted says they left or joined, also when their kills are unknown, as on dev.
- **Follow-up, visible on 12/05:** on the fight clock and compare strips, the hour labels overlap at 360 px, because a two-window event covers about 13 hours. This PR did not change those labels.
- "Through the event" does not show the step from a window's last sample to its After. While the event runs, someone who switched alliances between windows reads "no reading" in window 2, as on dev.
- Compare's and the alliance history's plain `*` still count people who left Start to End.

## Next

- Merge after the review, then release it before Origin of Chaos on 2026-12-05, with a patch note and the fix for item 1. During the event, compare the live figures with the stored readings.
- Update PR C's proof, then resolve #945 as above.
- Follow-ups: the hour labels, marks on partial figures (D173), might with a null, the plain `*` on compare and history, and `KVK_REASON_ON` (limit `scheduledEventKills` to KvKs or add up its windows before turning it on).

What was missing from the task prompt? Whether a member's figure should say that one of its windows is unknown.

PR: https://github.com/daniro-san/LAPTracker/pull/957
