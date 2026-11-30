# feat/929-pr-d5: Kills by time on D173's kills gained, switch still off (#929, PR D5)

Part of #929. Built on PR D4's branch, then rebased onto `origin/dev` at `24be817b` after #1041 merged, with no conflicts.

## Built

`D173_FIGURES_ON` (lib/kills-switch.ts) is still `false`. With it off, every figure, label and quick range is the same as on dev.

Only item 1 of the task (D4's "Left" list) is done: Kills by time and its shortcut rules. With the switch on:

| Surface | With the switch on | Where |
| --- | --- | --- |
| Server kills by time (event page) | the rows are the members with a known gain, in lib/kills.ts's order, with its place (one number, a range such as `1–2`, or none in a range that isn't comparable). A member who changed alliance has "changed alliance" beside the tag. "Kills gained" is `server.gain` (null under `times_apart` or `overlap`). "Members counted" counts only members in one alliance at both readings, so switchers are left out. Members with no known gain are listed under "Not counted", which gives no reason | `rangeFromGains` (lib/queries/kills-range-gains.ts), `sharedKillsRange` (app/_ui/public-reads.ts), `ServerRows` and `ServerFigures` (app/_ui/KillsByTime.tsx) |
| Its reasons | "No places or total: …" for `times_apart` and `overlap`, the texts in PR C's handoff | `whyNotes` (lib/kills-shown.ts), `ledger.killsTimesApart`, `ledger.killsOverlap` |
| Its link to the nearest complete range | lib/kills.ts's `compare` (inside the range first, else around it), not `completeRange` | `nearestComplete` (app/_ui/KillsByTime.tsx) |
| An alliance's Members list, a range other than Start to End | the alliance's own list (`ownMembers`) in its order and places. The total is the alliance's own gain. A switcher is marked. With `both_lists`, the line "Places include only members in this alliance at both readings." | `rangeFromGains`, `memberRange` and `rangeData` (app/_ui/member-range.ts), `rangeRows` and `RangeMembers` (app/_ui/RangeMembers.tsx) |
| A range across two windows | no figures (`eventKills` gives null, D173 point 6); the windows note stays | `rangeFromGains`, `memberRange` |
| Quick ranges | measured by tracker times (Last hour and Last 2 hours from the latest reading's earliest tracker time). The KvK's 12:00 → 16:00 range ends at a sample, never at an End read before 16:00. A quick range whose From or To is a sample whose every usable row is more than 5 minutes from its slot is left out; that sample can still be picked in the selects | `lengthAt`, `kvkPresets`, `presetsOf` (app/_ui/kills-range-choice.ts); `RangeRead.tracker` and `late` from `rangeReads` (lib/queries/kills-range.ts) |
| The End's time in the picker | its tracker times (`13:58–14:01`), never `endReadAt` | `timeOf` (app/_ui/kills-range-choice.ts) |
| Under the chosen range | "Tracker data: {from} to {to}", each reading's earliest and latest tracker time, so late rows' times show | `trackerLine`, `RangeChoice.tracker`, `RangeForm` |

`loadRangeGains` (app/_ui/event-gains.ts) reads `cachedEventKills` for the two readings' stored keys. It returns null when the answer is for other keys (an End being read again resolves `end` to a sample), so a sample is never shown as the End.

New copy, translated into 17 languages: `ledger.killsTimesApart`, `ledger.killsOverlap`, `killsRange.trackerSpan` (lib/copy.ts).

Moves to keep files under the lint limits: the range picking (`pickRange`, `completeRange`, `latestRead`, `isRunning`, `nearestUsable`) moved to lib/queries/kills-range-pick.ts and is re-exported from lib/queries/kills-range.ts; `memberRange` moved from app/_ui/KillsByTime.tsx to app/_ui/member-range.ts.

## Decisions

- **One switch point for the list's figures:** `sharedKillsRange` gives the same `KillsRange` shape on both sides. On, `rangeFromGains` builds it from one `KillsResult`; the page components only read the extra fields (`places`, `switched`, `gains`). Off, nothing reads lib/queries/kills.ts.
- **"Total at {time}" and an unread alliance's member count come from today's server-wide read of the same readings.** Neither is a gain, and `KillsResult` has no member's kills. A switcher's total is found because the server-wide read matches by uid.
- **The server list's unknown gains are under "Not counted" with no reason.** Today's text says "they left or joined", which isn't true for an unknown value.
- **A sample is "late" when every usable row is more than 5 minutes (`SAME_READ_MS`) from its slot.** Computed in `rangeReads`' SQL, per alliance on the alliance page and across alliances on the event page.
- **Lengths use each reading's earliest tracker time.** This matches `endReadAt`, which also used the earliest.
- **A sample keeps its planned time in the picker,** as D4 decided for "since {time}". Only the End shows tracker times there; the line under the range shows every reading's.
- **The KvK's 12:00 → 16:00 range keeps today's nearest-sample-inside rule** when a slot is missing; it only stops ending at the End. PR C says "uses only that time's sample, never the End"; I read "never the End" as the rule and kept the existing fallback. The orchestrator confirmed this on 2026-11-30.
- **Off-mode markup stays the same.** The wider place column (`min-w-9 whitespace-nowrap`) and the "changed alliance" span render only on D173 rows.

## Deviations

- **Too much for one PR.** Done: item 1. Not done: items 2, 3 and 4 (see Open issues).
- An unread alliance's nearby figures (`KillsAlliance.nearby`, D173 point 4: "show its real figures between nearby readings, each with its own times") are not drawn. The Unread list still links to the alliance's page, where the picker offers its nearest reading.

## Verified

- **New tests:** `app/_ui/event-gains-range.test.ts`, 9 tests on PGlite with D4's invented data (a joiner with 5M lifetime kills, a leaver, a switcher, an unknown End value, a reading alliance 3 missed):
  - On, server list 12:15 → End: 11 +60 `1–2`, 22 +50 `2–3`, 31 +25 `3–4`, 21 +5 `4–5` "changed alliance", equal to `eventKills`' members in order and place. Total 135 (`server.gain`), 3 members counted. Drawn rows and "Tracker data: 12:14 to 13:59".
  - On, alliance 1, Start → 12:30 (alliance 3 missed it): 11 +80 `1`, 14 +40 `2`, 21 +8 marked with no place, equal to `ownMembers`; total 120; the `both_lists` line and "Not counted" drawn.
  - On, alliance 3's data 8 minutes apart at 12:15: no total, no places, the `times_apart` line drawn.
  - On, a range across two windows: no rows, no total.
  - Off: `sharedKillsRange` equals `killsRange` (total 140, the switcher counted, places 1–4), no `tracker` or `late` field, no "changed alliance" or "Tracker data" drawn.
  - Quick ranges (pure): Last hour from 13:00 on (tracker time of the End 14:01) against 13:15 off; the End's label `End · 14:01` on against `End · 14:15` off; a late sample removes Last hour; the KvK's 12:00 → 16:00 range ends at the 15:15 sample on and at the End off; a stored sample is late only when both rows are 7 and 8 minutes early.
- **Deliberate breaks: 17 of 17 caught** by an assertion, each file restored and its hash checked (`d5breaks/run.py` and `range.json` in the scratchpad): switch ignored, switch mark dropped, places dropped, total adding the switcher, own list ignored, `both_lists` line dropped, reason lines dropped, a null result falling back to today's, the End's run time, lengths by planned time, late samples kept, the late threshold reversed in SQL, the KvK range ending at the End, tracker fields while off, the tracker line dropped, the alliance order resorted by kills, "Members counted" including switchers.
- `pnpm vitest related --run` on the 14 changed code files (absolute paths; `lib/copy.ts` left out because every test imports it): 177 files passed and 3 skipped, 1,420 tests passed and 23 skipped.
- `pnpm check` through `heavy.sh` on `3da79956`: passed. 519 test files passed and 5 skipped, 3,499 tests passed and 27 skipped, i18n up to date in 17 languages. After the rebase onto `dev`, on `6a575ba8`: passed again, 521 test files passed and 5 skipped, 3,532 tests passed and 27 skipped.
- e2e `e2e/public.spec.ts` on `phone` (360 px) and `wide` (1280 px) through `heavy.sh`, on a production build of `3da79956` and my own local Postgres 18 with `password` auth: 24 of 24 passed. These run with the switch off. No e2e runs with it on.
- **Not checked:** the drawn place range and "changed alliance" at 360 px by eye.

## Open issues

- **Still not switched, so the switch must stay off:**
  - Item 2, compare: alliance figures, member figures, totals (hidden when the alliances' data times don't allow adding them) and the player view (lib/queries/compare.ts, compare-player.ts).
  - Item 3, the alliance and player histories.
  - Item 4, the End line on "Through the event" with tracker times. `killsRange.trackerSpan` is not that text; it needs "End · tracker data {times}" in lib/copy.ts.
- The key guard in `loadRangeGains` (an answer for other keys) has no test: no invented event makes `end` resolve to a sample between the reading list and the figures.
- The pause flag, the `*` split, patch notes and the production V2 check, as before.

## Next

- Compare, then the histories, then the End line on "Through the event".
- Draw an unread alliance's nearby figures on Kills by time, or decide the link is enough.

What was missing from the task prompt? Whether "uses only that time's sample" for the KvK shortcut also drops the nearest-sample fallback when the 16:00 slot is missing. (Answered: keep the fallback.)

PR: (added by the orchestrator)
