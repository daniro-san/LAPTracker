# feat/929-pr-d3: more surfaces on D173's kills gained, switch still off (#929, PR D3)

Part of #929. Branch cut from `feat/929-pr-d2` (PR #1022, not merged yet). Rebase onto `dev` once D2 merges.

## Built

`D173_FIGURES_ON` (lib/kills-switch.ts) is still `false`. With it off, every figure is the same as on dev.

With it on, these surfaces take the same `eventKills` result as the ledger (`loadEventGains` on the pages, `endGains` in the End's notifier):

| Surface | With the switch on | Where |
| --- | --- | --- |
| War turnout, event page (End and so far) | per alliance read at both readings: `n` = members with a known gain (`counted`), `gainers`, `gained` = the gain, `top` = `top5`. None when the alliances' times don't allow comparing (`server.gain` null) | `gainsTurnout` in lib/queries/turnout.ts, applied by `gainsSections` in lib/queries/event-page.ts |
| Kill share vs might share | each alliance's kill share is its gain over the server's; its "with kills" column is the same turnout. Only from Start to the End itself (`to === "end"`) | `gainsCarried` in lib/queries/carried.ts |
| Kill share's range over earlier events | each earlier event's ratio from `killsTotals` Start → End (`endGains`), none when `end` isn't the End or `server.gain` is null | `earlierRatios`, read inside the shared event-page entry |
| End picture and Discord turnout line | `gainsTurnout` of the End's `gains`, so it agrees with the kills lines | `endTurnout` in lib/run-notify.ts |
| Merge simulator's turnout | `endGainsTurnout(db, eventId)` per event | lib/queries/merge.ts |
| Biggest changes, Members tabs, event page | the members with the most known kills gained across the server, by place (`topOf`), a range such as `2–3`. A member who changed alliance is marked "changed alliance" | `withMemberKills`, `memberKills` in lib/queries/movers.ts; `memberScope` in app/_ui/mover-lists.ts |
| Biggest changes, Members tab, alliance page | the alliance's own list (`ownMembers`). With `covers === "both_lists"` the line "Places include only members in this alliance at both readings." is under the Kills list | `loadAlliance` (`killsCovers`), the alliance page |
| End picture's kills heading | "Kills ▲ · tracker data 11:59" (or `13:58–14:01`) | `killsHeading` in lib/event-image.tsx |
| Discord End message's kills lines | a line "End · tracker data {times} server time" under the heading | `moverBlock` in lib/notify.ts |

`trackerTimes` (lib/kills-shown.ts) writes the earliest and latest tracker time of the End reading (`toAt`), or one time when both are the same minute.

The D2 review's must-dos:
- **List order with place ranges: the place is shown.** Each Discord kills line starts with `#1` or `#1–2`, and each alliance on Biggest changes' Kills tab shows its kills place in the rank column instead of its ledger rank. The order stays `lib/kills.ts`'s (D173 point 7: the pure module sets the order), so I didn't sort by gain.
- **Window 1's After:** a notifier test for a two-window event whose window rows can't be read, so window 1's After posts publicly: no kills lines and no gains in the picture. That path never reaches line 126 (`getEventDetail` has no After for a row between windows). So a second test covers line 126 itself: an End with no usable row, where `end` resolves to the newest sample and the picture's gains must be null. The break of line 126 fails it.
- **Numbering gap:** `topAllianceGains` now always gives a row. An alliance with a place but no row of its own takes the result's tag and name, so no place is skipped.

New copy, translated into all 17 languages: `ledger.killsBothLists` and `ledger.killsSwitched` (lib/copy.ts). The Discord and picture texts (`discord.public.killsAt`, `discord.image.killsUpAt`) are English only (D48).

## Decisions

- **Turnout and kill share are computed outside the shared event-page entry, from the page's own `gains`.** So the ledger, Biggest changes, turnout and kill share use one result for the same readings. Only the earlier events' ratios are read inside the entry. I didn't call the cached reader inside the shared read, because that would nest one `unstable_cache` read in another.
- **Turnout and kill share need `server.gain` (times that allow adding across alliances).** With only `not_read`, the alliances that were read still show. With `times_apart` or `overlap`, neither section shows (D173 point 3).
- **Turnout's `n` counts only members with a known gain.** An unknown value never lowers an alliance's share (D173 point 9). Today it counts as 0.
- **At the End, turnout and kill share need the End itself** (`to === "end"`). When the End has no usable row, `end` is a sample, and these End-only sections show nothing.
- **Members tab with no comparable range shows no list.** This is the same choice D2 made for the alliances' Kills tab.
- **The switcher mark is the words "changed alliance", not a symbol,** so it needs no legend and nothing depends on hover.

## Deviations

- **Too much for one PR.** I finished whole surfaces only. Not switched yet: see Open issues.
- The task asked for one parity test per surface with the switch off. Each switched surface has an off test with today's figures written out by hand. I did not run the tests on `dev` itself.

## Verified

All on the branch's last code commit `4274f95d`, plus this handoff and the comment fixes.

- **New tests** (PGlite, invented data, fixtures shared in `app/_ui/event-gains.test-helpers.ts`, moved out of `event-gains.test.ts`):
  - `app/_ui/event-gains-turnout.test.ts`, 9 tests. With the switch on, the turnout equals each alliance's `counted`, `gainers` and `gain`, with a joiner, a leaver, a switcher and an unknown value. Kill share equals gain / 190, and its "with kills" equals the turnout. The End picture, the Discord turnout line and the merge simulator have the same turnout. Two windows and `times_apart` show neither section. Earlier events' ratios follow the rule: 0.75 on, against 1.47 today, for a member with no Start value. Discord lines read `#1 [T1] Alliance 1 ▲ +100` under "End · tracker data 11:59 server time", and the picture heading reads "Kills ▲ · tracker data 11:59". Biggest changes shows places "1", "2", "3", and keeps a place for an alliance with no row. Window 1's After and an End with no usable row send no kills. With the switch off, the turnout is today's (alliance 1: 2 members, 1 gainer) on the page, the picture, the message ("[T2] 100 %") and the merge simulator, and kill share totals 190.
  - `app/_ui/event-gains-members.test.ts`, 4 tests. The event page's Members Kills tab equals `topOf(eventKills.members)`: 11 `1–2` +100, 22 `2–3` +60, 31 `3–4` +30, 21 `4–5` +10, with the "changed alliance" mark. The alliance page equals `topOf(ownMembers)`. While live, with alliance 3 missing from the newest reading, alliance 1 shows 11 `1` +80 and 14 `2` +40, the switcher has no place, and the `both_lists` note shows. The server-wide list is empty. With the switch off, both tabs are today's.
  - `app/_ui/event-gains.test.ts`: the Discord expectation now has the places.
- **Deliberate breaks, one per rule: 21 of 21 caught by an assertion,** each file restored and its hash checked (`breaks/run.py` in the scratchpad):
  - 14 for turnout, kill share, notifier and lists.
  - 7 for the Members tabs.
- `pnpm vitest related --run` (absolute paths; relative ones found no files through the `/tmp` symlink):
  - Chunk 1's 15 files: 256 files and 1,889 tests. 1 failed, `app/(private)/api/w/[slug]/cross-workspace.test.ts`, a 10 s timeout under load. It passed alone (4 of 4).
  - Chunk 2's 9 files: 255 files, 1,859 passed and 23 skipped.
- `pnpm check` through `heavy.sh` on `c5fb750d`: passed, 514 test files passed and 5 skipped, 3,462 tests passed and 27 skipped.
- e2e `e2e/public.spec.ts` on `phone` (360 px) and `wide` (1280 px) through `heavy.sh`, on a production build of `c5fb750d` and a local Postgres 18 with `password` auth as in CI: 24 of 24 passed. The first two runs failed to connect because of the cluster's auth method (`trust`, then `scram-sha-256`), not because of the change.

## Open issues

- **Still not switched, so the switch must stay off:**
  - The Members list's ± Kills and Kills sort (`EventMembers` / `MembersExplorer`). It needs `ownMembers`' order passed to the client sort, and the `both_lists` text, which is now in lib/copy.ts.
  - Kills by time (`killsRange`) and its shortcut rules.
  - "Through the event" (`playerSteps`).
  - The pulse and fight clock. Every slot needs `killsTotals` per sample pair, across up to 12 events on the fight clock. Its shares divide by a Start → newest total that counts other people than the slots. That needs a rule before it is built (D173 says to hide totals under `times_apart` and `overlap`, but not what a share means).
  - Compare, and the alliance and player histories.
- **Not covered by a test:** the drawn "changed alliance" mark and the `both_lists` note in `Movers.tsx`. A server render shows only the first tab, so the tests check the items' `switched` and `notes` fields, not the drawn text. The e2e suite has no Kills-tab click.
- The fight clock and the pulse still use the old rule while the event page's standings and total use D173 (as in D2). The busiest share is already hidden when the switch is on.
- The D2 review's other switch-list items still apply (pause flag, `*` split, patch notes, `listGain` proof).

## Next

- The Members list on `ownMembers`, then Kills by time with its shortcuts, then "Through the event".
- Decide what a pulse or fight clock share means on D173, then switch the pulse and the fight clock together.
- Compare and the histories.
- Rebase onto `dev` after #1022 merges, then run `pnpm check` again.

What was missing from the task prompt? What a pulse or fight clock share should divide by under D173. The slots and the Start → newest total count different people, so it needs a rule before it is built.

PR: (added by the orchestrator)
