# feat/929-pr-d6: compare, histories and the End line on D173's kills gained, switch still off (#929, PR D6)

Part of #929. Branch cut from `feat/929-pr-d5` at `ebfb41ba` (PR D5 rebased onto `dev` at `24be817b`, not merged yet). Rebase onto `dev` once D5 merges.

## Built

`D173_FIGURES_ON` (lib/kills-switch.ts) is still `false`. With it off, every figure is the same as on dev.

Items 2, 3 and 4 of D4's "Left" list. With the switch on:

| Surface | With the switch on | Where |
| --- | --- | --- |
| Compare, alliance figures | each event's kills change is the alliance's gain from `eventKills(start, end)`, with no kills percent | `compareGains`, `allianceGain`, `withGain` (lib/queries/compare-gains.ts), `compareEvents` (lib/queries/compare.ts) |
| Compare, member figures | each member's own gain in that event, no percent; "changed alliance" beside a switcher's shown gain | `sideOnGains` (lib/queries/compare.ts), `personGain`; `note` on the kills `Delta` (app/_ui/MemberCompare.tsx) |
| Compare, totals | an event's kills total is null when its alliances' data times don't allow adding them (`serverGain`'s rule, `addable`); no kills percent; the `times_apart` or `overlap` line under the band | `compareTotals` (lib/queries/compare.ts), `whyNotes` in app/_ui/CompareTotals.tsx |
| Compare, player view | the player's own gain per event, no percent, a switcher marked | `comparePlayer` (lib/queries/compare-player.ts), app/_ui/PlayerCompare.tsx |
| Alliance history ("Across events") | the kills change inside each event is the alliance's gain (`killsTotals` Start → End), no percent | `allianceEventGains` (lib/queries/history-gains.ts), `allianceHistory` (lib/queries/alliances.ts) |
| Player history | the kills change inside each event is the player's own gain (`playerEventKills`), no percent, a switcher marked | `playerEventGains`, `withGains` (lib/queries/players.ts), `ChangeLine`'s `note` (app/_ui/PlayerAcrossEvents.tsx) |
| "Through the event", End line | the End's time is the tracker time of the player's End rows (`13:59`, or `13:58–14:01` for two rows), labelled "End · tracker data", never `endReadAt` | `trackerOf` (lib/queries/player-event.ts), `ReadingLine` (app/_ui/PlayerThroughEvent.tsx) |

An event with several windows has no Start → End range in lib/kills.ts, so its kills change is unknown on every one of these (D173 point 6).

New copy, translated into 17 languages: `history.throughEndTracker` (lib/copy.ts).

Also asked for: a test that reaches `loadRangeGains`' guard (app/_ui/event-gains.ts). An End whose every row failed makes `end` resolve to the 12:30 sample; Kills by time Start → End then has no figures instead of the sample's.

## Decisions

- **No guard for a sample in place of the End on compare and the histories.** `end` names a sample only while the End is running or has no usable row. A probe showed that compare, its player view and both histories then have no in-event change at all (they need a fresh After row), so there is nothing for a sample's gain to replace. I removed the guards I first wrote there: they could not be reached, and two deliberate breaks of them passed.
- **The event-over-event change ("since Nov 9") is not switched.** It compares two events' stored totals, which is Total kills, not kills gained in an event. Only the change inside each event moved.
- **A member's mark shows only beside a shown gain.** In one alliance's compare view, a member who joined from another alliance has no in-event change in that alliance's rosters, so nothing is shown.
- **The player history keeps the Start value in its Details table** ("from"); only the percent base is dropped.
- **The End line uses the player's own End rows' tracker times,** not the whole reading's. Those are the times the player's End figures are from.
- **Cost:** with the switch on, the alliance history reads `killsTotals` once per event (3 selects each) and the player history `playerEventKills` once per event (at most 4 each), inside the shared reads that are already cached. Compare reads `eventKills` once per event (3 selects). Not measured on real data.

## Deviations

- Compare's alliance view has no "changed alliance" marks on alliance rows: an alliance's gain has no switcher in it.

## Verified

- **New tests** (PGlite, D4's invented data: a joiner with 5M lifetime kills, a leaver, a switcher, an unknown End value; plus a value that fell, an End 8 minutes apart and two windows):
  - `app/_ui/event-gains-compare.test.ts`, 6 tests. On: alliances 1–3 change +100, +60, +30 with no percent base, equal to `eventKills`. Totals: 190 for the first event, null for the second (its End's times are apart), no percent base, and the `times_apart` line drawn. Members: 11 +100, 14 unknown; no mark on 11. Player 21: +10 marked, drawn "+ 10 · changed alliance". Two windows: every kills change unknown. Off: alliance 1's change is the stored totals' 5,000,610 on a base of 3,500, no `why`, no `switched`.
  - `app/_ui/event-gains-history.test.ts`, 4 tests. On: the alliance history's in-event kills are +100, +60, +30 with no base, equal to `eventKills`. Player 22 (a value that fell) unknown, 21 +10 marked and drawn "+ 10 · changed alliance", 11 +100. Two windows: unknown. Off: 5,000,610 on 3,500, and 22's End minus Start, 60.
  - `app/_ui/event-gains-through.test.ts`: one new test. On: the End line's `tracker` is 13:59 and the drawn line reads "13:59 End · tracker data", never today's "12:00 End". The off test now also checks "12:00 End" and no "tracker data".
  - `app/_ui/event-gains-range.test.ts`: one new test, the End guard (above).
- **Deliberate breaks: 18 of 18 caught** by an assertion, each file restored and its hash checked (`d5breaks/run2.py`, `d6.json` and `d6b.json` in the scratchpad): compare's switch, alliance gain, percent, switch mark, unaddable total, reason line, member gain, player gain and drawn player mark; Kills by time's End guard; the histories' two switches, alliance percent, player mark and player percent; the End line's run time and its tracker field while off. The two sample-as-End guards I first wrote in compare and the histories were not caught; see Decisions.
- `pnpm vitest related --run` on the 16 changed code and test files (absolute paths; `lib/copy.ts` left out because every test imports it): 74 files passed and 3 skipped, 716 tests passed and 23 skipped.
- `pnpm check` through `heavy.sh` on `0c8f7610`: passed. 523 test files passed and 5 skipped, 3,544 tests passed and 27 skipped, i18n up to date in 17 languages.
- e2e `e2e/public.spec.ts` on `phone` (360 px) and `wide` (1280 px) through `heavy.sh`, on a production build of `0c8f7610` and my own local Postgres 18 with `password` auth: 24 of 24 passed. These run with the switch off.

## Open issues

- With D6, every surface in docs/handoff/feat-931-live-event-pages.md § "PR D: what reads the new figures" follows the switch. The switch stays off until the release conditions in PR C's handoff hold: the production check (V2) and the report, the `kills-gained-paused` flag, the `*` split, patch notes, and `listGain`'s proof.
- An unread alliance's nearby figures on Kills by time (D5's open item) are still not drawn.
- **Not checked by eye:** the "changed alliance" notes on compare and the player history at 360 px.

## Next

- The pause flag and its outage setting, then the `*` split, then the release checks.

What was missing from the task prompt? Whether the histories' event-over-event change counts as a kills gain. I read it as Total kills and left it.

PR: (added by the orchestrator)
