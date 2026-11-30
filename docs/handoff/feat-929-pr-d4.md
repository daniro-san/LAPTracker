# feat/929-pr-d4: more surfaces on D173's kills gained, switch still off (#929, PR D4)

Part of #929. Branch cut from `origin/dev` at `ad045508` (D2 and D3 merged).

## Built

`D173_FIGURES_ON` (lib/kills-switch.ts) is still `false`. With it off, every figure is the same as on dev.

With it on, these surfaces take lib/kills.ts's result for the same readings:

| Surface | With the switch on | Where |
| --- | --- | --- |
| Members list, ± Kills | each member's known gain from the alliance's own list (`ownMembers`). No percent. A member who changed alliance has "changed alliance" beside the gain. A `not_newer` gain shows "— · second data time isn't later". "· counted as 0" is never added | `withKillsGains` (app/_ui/member-views.ts), `gainedKills` and `unknownKills` (app/_ui/member-row.tsx) |
| Members list, ± Kills sort | `ownMembers`' order | `killsOrder` (app/_ui/member-views.ts) |
| Members list, `both_lists` | "Places include only members in this alliance at both readings." over the list while it sorts by ± Kills | `bothListsNote` (lib/kills-shown.ts), `MembersExplorer`'s `killsNote` |
| Pulse, event page (strip, standings section) | each interval's kills are `killsTotals`' server gain for its two readings, its parts each alliance's known gain. An interval whose times don't allow a total (`times_apart`, `overlap`) is missing. A missed reading leaves that alliance out of the parts. No share, by the orchestrator's decision of 2026-11-30. The busiest span is taken from these intervals | `pulseWithGains`, `progressWithGains` (lib/kills-shown.ts), `pulsePairs` (lib/queries/live.ts), `loadPulseGains` (app/_ui/event-gains.ts) |
| Fight clock and the compare page's server pulse | the same intervals through `eventPulses`' `pulseGains` option. Shares off, `noTotal` dropped | `onGains` (lib/queries/fight-clock.ts), `pulseOptions` (app/_ui/event-page.ts) |
| "Through the event" | each kills change is the player's step ending at that reading (`playerEventKills`' steps), window by window. A step that skips a reading with no known value shows "since {time}" with the time of its first reading. A step across a change of alliance shows "changed alliance". "Biggest change" skips a gain whose span differs from the might change's | `playerEventSteps` (lib/queries/kills.ts), `withStep` (lib/queries/player-event.ts), `loadPlayerSteps` (app/_ui/event-gains.ts), `killsNote` (app/_ui/PlayerThroughEvent.tsx) |

The D3 review's pre-switch items:

- **Movers rank column:** `w-7` is now `min-w-7 whitespace-nowrap` (app/_ui/Movers.tsx). A range such as "3–12" widens its column instead of overlapping the name. A plain number keeps the old width.
- **Alliance page test:** `ownMemberScope` (app/_ui/mover-lists.ts) builds the alliance page's Members tabs, and the page calls it. `event-gains-members.test.ts` renders `Movers` with that scope's Kills list and checks the drawn "P21 [T1] · changed alliance" and the `both_lists` line.
- **Old cached reads without `earlier`:** this can't happen. The public cache's key includes `VERCEL_DEPLOYMENT_ID` (`BUILD` in lib/public-cache.ts). The switch is a code constant, so turning it on is a new deployment, and no entry from a build with the switch off is read. Within one build, every entry of `eventReads` has `earlier`. It is null only when the event has several windows or no End, and every End write calls `invalidate`.

New copy, translated into 17 languages: `members.notNewer` and `history.throughKillsSince` (lib/copy.ts).

## Decisions

- **Member list rows not in the own list** (none in the test data) get an unknown gain and sort after everyone in it. With no result (two windows, nothing comparable), every ± Kills is "—".
- **Pulse intervals keep today's gaps.** An interval that today's pulse marks missing (a reading missed, or between two windows) is not asked for. D173 adds more missing intervals (times not addable), never fewer.
- **Pulse cache keys** are the Start and sample slots only, never `end`, so a cached interval always names the same readings (PR C's rule on comparing keys).
- **`EventClock.kills`** (the fight clock's denominator) keeps today's total. With shares off it is not shown anywhere.
- **"since {time}" uses the reading's planned time,** as the list's other lines do, not tracker times.
- **Two copies of the slot key** (`keyOf` in lib/queries/kills-rows.ts, `slotKey` in lib/queries/kills-range.ts) already existed. I used `slotKey`, and didn't merge them.
- `busiestOf` moved from lib/fight-clock.ts to lib/live.ts, and `figuresOf` (lib/queries/live.ts) now uses it, so the event page, the fight clock and D173's pulse share one call.
- The member row (`toRow` and its helpers) moved from MembersExplorer.tsx to app/_ui/member-row.tsx, to keep MembersExplorer.tsx under the 400-line limit.

## Deviations

- **Too much for one PR.** I finished whole surfaces only. Not switched yet: Kills by time and its shortcut rules, compare (alliance view, members, totals and player view), and the alliance and player histories.
- The compare page's server pulse is switched, because it reads `eventPulses`. The rest of the compare page isn't.

## Verified

- **New tests** (PGlite, invented data from app/_ui/event-gains.test-helpers.ts: a joiner with 5M lifetime kills, a leaver, a switcher, an unknown End value, a missed reading):
  - `app/_ui/event-gains-list.test.ts`, 4 tests. On: alliance 1's ± Kills equal `ownMembers` in order: 11 +100, 21 +10 "changed alliance", 12, 13, 14 "End unknown", with no percent. With alliance 3 missing from the newest reading: 11 +80, 14 +40, 21 +8 marked, 12, and the drawn list has the `both_lists` line. Two windows: every ± Kills is "—". Off: the views equal dev's `viewsOf`, and the rows are today's (11 +100 on base 1,000; 14 "End unknown · counted as 0").
  - `app/_ui/event-gains-pulse.test.ts`, 4 tests. On: the pulse is 80 then 70, equal to `killsTotals` of the same pairs, against today's 75 then 70. The fight clock has the same slots and no share. A sample whose alliances' data is 8 minutes apart leaves both intervals missing. Two windows: 50 and 30, and the interval between the windows is never asked for. Off: today's 75 and 70.
  - `app/_ui/event-gains-through.test.ts`, 4 tests. On: player 21's lines are +5, +3 "changed alliance", +2, equal to `playerEventKills`' steps. Player 11 with an unknown value at 12:15 gets "+80 · since 12:00" at 12:30. Two windows: window 2's first change is from its own Start. Off: the lines equal dev's `throughEvent(readings)`.
  - `app/_ui/event-gains-members.test.ts`: the alliance page's drawn Kills tab (see above).
- **Deliberate breaks, one per rule: 19 of 19 caught by an assertion,** each file restored and its hash checked (`d4breaks/run.py` and `run2.py` in the scratchpad): 7 for the Members list (own list ignored, gain ignored, order ignored, percent kept, switch mark dropped, unknown counted as 0, `both_lists` line never), 6 for the pulse and fight clock (totals ignored, an unaddable interval kept, the fight clock ignoring them, shares kept, the Start key, the switch ignored), 5 for "Through the event" (steps across windows, steps ignored, "since" dropped, switch mark dropped, the switch ignored), and 1 for the alliance page's drawn `both_lists` line. Two first missed their pattern after Prettier reflowed the lines, and were run again with the reflowed text.
- `pnpm vitest related --run` on the 25 changed code files (absolute paths; `lib/copy.ts` left out because every test imports it, and `pnpm check` runs them all): 226 files passed and 3 skipped, 1,868 tests passed and 23 skipped.
- `pnpm check` through `heavy.sh` on `c35b2a7f`: passed. 518 test files passed and 5 skipped, 3,490 tests passed and 27 skipped, i18n up to date in 17 languages.
- e2e `e2e/public.spec.ts` on `phone` (360 px) and `wide` (1280 px) through `heavy.sh`, on a production build of `c35b2a7f` and my own local Postgres 18 with `password` auth: 24 of 24 passed. These run with the switch off. No e2e runs with it on.
- **Not checked:** the "3–12" rank column by eye at 360 px. No invented event has a range that long, and I took no screenshot.

## Open issues

- **Still not switched, so the switch must stay off:**
  - Kills by time (`killsRange`, `memberRange`) and its shortcut rules. This includes the Members list when a range other than Start to End is picked.
  - Compare: alliance figures, member figures, totals (`compareTotals` must also respect `server.gain`) and the player view.
  - The alliance and player histories.
- The End line on "Through the event" still uses `endReadAt` (run time), as on dev. PR C's "D must" replaces it with tracker times.
- The pause flag, the `*` split, patch notes and the production V2 check, as before.

## Next

- Kills by time with its shortcut rules, then compare, then the histories.

What was missing from the task prompt? Whether the compare page's server pulse counts as "compare" or as the fight clock. It reads the same `eventPulses`, so it moved with the fight clock.

PR: (added by the orchestrator)
