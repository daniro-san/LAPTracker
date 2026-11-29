# fix/954-window-gap: no figure counts the time between two event windows (#954)

## Built

Each window is worked out from its own readings, and the windows are added up (D160). In the tests, each member gains 7 kills in window 1, 1,000 between the windows and 70 in window 2.

| View                                         | On dev (two windows)                                                                                         | Now                                                                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Live standings, kills total, top three       | 2,094 kills and +24.1M might at 14:45 (right: 104 and −208); between windows, stops at window 1's last sample | window 1's result, plus window 2 so far (`changeTo`, `lib/live.ts`); between windows, window 1's After − Before |
| Busiest share, fight clock, compare's pulse shares | divided by the total with the gap (300 / 3,351)                                                         | the same total as the standings (300 / 385)                                                                    |
| Server pulse                                 | right for a gap of two cadences or more, but not for a shorter gap                                           | never compares readings of two windows                                                                         |
| War turnout so far                           | 2,074 at 14:45 (right: 74); between windows, stops at window 1's last sample                                 | the rule for turnout at the End; a window's After is also a reading                                             |
| Alliance page, ± Might and ± Kills           | 1,077 (right: 77)                                                                                            | less each member's change between windows (`memberGap`)                                                        |
| "Through the event"                          | +1,014 from 02:30 to 14:30; a "no reading" line could cross the gap                                          | +10 since window 2's Before (14:15); no step or line crosses windows                                           |
| The `*` split ("Without them")               | −3,193 on a +224 total                                                                                       | worked out per window; no split when nobody joined or left in a window                                         |
| Movers' percent (page, Discord End text)     | base 7,707, the Start plus the gap                                                                           | base 2,300, the real Start                                                                                     |

The standings, "Through the event" and the member list (every order) show Kills by time's existing sentence, "This range covers {n} event windows; the time between them is not counted." No new text or translations. No figure is hidden.

## Decisions

- D160 and D69 each have an amendment dated 2026-11-28. D160 no longer says the "so far" figures include the gap. There is no new rule.
- A window's finished After is a reading for the standings and turnout. Without it, the total between windows would not be window 1's result.
- The standings add each window's own members, so someone who leaves between windows keeps their window 1 kills in the total. #945 adds up the newest reading's members instead, and would drop them. War turnout keeps the End's rule (in the Start and the newest reading).
- If a Before or After that the sum needs is missing, the alliance shows "—" in the later window, never the gap. If it has not been read in that window, its earlier result stays, with its time.
- The readings between windows are still never lines in "Through the event". Window 2's Before is only where its first step starts.

## Deviations

- The `*` split and Movers' percent are figures at the End, not live ones. They counted the gap, so they are fixed here.
- The `*` split's counts and links stay Start to End, but its amounts are per window. If one side has an amount and nobody counted, no split is shown. If both have values, an amount can include someone who is not in the count, such as a person who joined in one window and left before the next.
- The branch was rebased onto #955, which merged during the work. The two share no files.

## Verified

- **Tests:** `app/_ui/window-gap.test.ts` (24 tests) and one in `lib/live.test.ts`, with the real readers on PGlite. On dev's code, 23 of these 25 fail. The other two pass there: "during window 1" (no gap yet) and the split with nobody counted, which dev never showed. After that run, three tests were made stronger; those versions were not run on dev's code. The last sample and an End with the same data agree for might, kills and turnout.
- **Broken on purpose, on the final code:** 29 changes, 28 caught. The other ("pairs only from the rows that exist") gives the same results, because an empty pair is still added after the stored rows. Its stronger form, without that pair, is caught. In the first run, three real gaps in the tests also survived (the fight clock between windows, the ± Kills order, and a joiner's first reading). Tests for them were added. The notes' place on the page has no test; it was checked in screenshots.
- **One window:** 400 generated events with seeds 1 to 400 (200 live, 200 with an End), with joins, leaves, switches, null, stale, failed and missing rows, missing or running samples, and some early Ends. Every compared output is the same as dev's, except for the new internal `windows` field in the progress, which is always 1. Compared: progress at six times, fight clock, event page reads, ledger, the Discord gains, alliance totals, member list, player timeline and history, alliance history and Kills by time. The final run was on the final source, before the rebase. The comparison did not draw pages or pictures or send Discord messages, and did not cover compare or the desk.
- **Cost:** Postgres 18, 20 alliances × 100 members, one window, 15 samples, 38 alternating runs: `memberGains` 23.2 → 24.7 ms live and 23.3 → 23.8 ms ended, on a cache miss, with the same plan steps. Earlier medians on the busy computer were noisier; this comparison repeated only `memberGains`. Other changed one-window queries took under 0.5 ms before and after. With two windows, `memberGains` went from about 7 to 10 ms. War turnout so far also reads the snapshot ids between windows and, in window 2, their members (4,000 rows, 0.9 ms). The member list reads its End members' rows (200 rows, 0.1 ms). The split runs its query once for Start to End and once per window; the split's query was not timed. The timed SQL was a hand-written copy with fewer columns, and turnout's other changed query was not timed. Cache keys and lifetimes did not change.
- **Pages:** a production build with invented data at 360 px, light and dark: event page (live and ended), alliance page, "Through the event" and fight clock. No page scrolls sideways. Six screenshots were looked at: the live standings in both themes, the member list (± Might light, ± Kills dark) and "Through the event" (live light, ended dark). The rest were checked by their text (light only) and their width.
- **Checks:** `pnpm vitest related --run` passed before the rebase (1,470 tests, 1 skipped). After it, `pnpm check` passed first time (2,536 tests, 4 skipped, plus drift and i18n). Only this handoff was added afterwards. The e2e suite was not run.

### Views that were already right

| View | Why |
| --- | --- |
| Ledger totals, alliance totals and link cards, alliance Movers' change, the End's Discord text and picture | use `windowedStart` |
| Member Movers' change, compare (alliance, member and player), player and alliance history | use `windowedStart` |
| War turnout at the End | leaves out what changed between windows |
| Kill share | pairs each window's Before with its After |
| Kills by time | subtracts the rows between windows |
| Public API | returns stored readings, not changes, and leaves out the rows between windows |
| Level, ranks, member counts, who joined or left | Start to End, as D160 says |
| Member history, daily progress, "since the previous event" | compare two readings, not an event's windows |
| KvK recap, debrief, desk map, Insights, Follow-up, Me and the board's own page | KvKs only (`isKvkDay`), each with one window; Me's kills also use `windowedStart` |
| KvK matchup | opponents can be saved only for a KvK |
| Desk Members' kills reason | off (`KVK_REASON_ON`), so its Start and End kills are not read |
| `eventSamples` | nothing in the app uses it |

These come from reading the code. The test harness also ran the ledger, Movers, turnout at the End, kill share, player and alliance history and Kills by time. Compare, pictures, Discord messages, the API and the desk were not run with two windows.

## Open issues

- **PR C (feat/929-kills-calculation)** merges without a text conflict, but its proof copies the old live rules. In `scripts/kills-proof.sql`, `live_members` and `live_shown` read "an event's Start, then its samples, whatever their window", and `live`, `live_turnout` and `step` use them. `lib/kills-proof.test.ts` compares them with `progressRows` and `memberTurnoutSoFar`, also for two windows. From reading the code, its two-window live cases are expected to fail after both are merged; this was not run. The SQL and its causes need this rule before PR C merges.
- **#945** (GitHub's version, `a3a08796`) has conflicts in 15 files: the alliance and player pages, `EventMembers`, `MembersExplorer`, `PlayerThroughEvent`, `member-views`, `lib/live.ts`, `lib/queries/{alliances,live,player-event,turnout,windows}.ts`, D160, D69 and `docs/DESIGN.md` (that one is not from this PR). Keep this PR's per-window sums when resolving them, not #945's `memberGains`, `gapsBefore` or `memberGaps`. Files that merge without conflicts, such as `movers.ts` and `event-page.ts`, also need checking: Movers so far should use the real Start for its percent. #945's newer local commits were not checked.
- **#936** has no text conflicts with this PR. They were not tested together.
- An unknown kills figure between windows counts as 0 in War turnout and the ± Kills order (D15), as it did at the End. If it is missing only in window 2's Before, it can add the member's kills so far. #929 replaces this rule.
- If window 1 has no samples, the event page shows no standings until the event's first sample, as on dev. War turnout shows window 1's result once its After is stored.
- "Through the event" does not show the step from a window's last sample to its After. While the event runs, someone who switched alliances between windows reads "no reading" in window 2, because samples are read only for the alliances of their Start or End, as on dev.

## Next

- Release this before Origin of Chaos on 2026-12-05, with a patch note (`lib/patch-notes.ts`). During the event, compare each live figure with its stored readings.
- Update PR C's proof, then resolve #945's conflicts as above.
- Follow-up, needs a decision: show window 1's After and window 2's Before as lines in "Through the event".
- Follow-up: before turning `KVK_REASON_ON` on, limit `scheduledEventKills` to KvKs or add up its windows.

What was missing from the task prompt? That PR C's proof copies the old live rules, so it must change when this merges.

PR: (added by the orchestrator)
