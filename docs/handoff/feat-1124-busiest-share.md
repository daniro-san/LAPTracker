# feat/1124-busiest-share (2026-12-02)

Issue #1124: on D173's figures the busiest time's share was "—" on every event, because the pulse's bars and the total counted different members (#963, PR #1125). The share is back: each interval now counts only the members the total counts.

## Built

- `gainsWithin(inner, outer)` in lib/kills-rules.ts (exported from lib/kills.ts). It returns each alliance's figures from `inner`, counting only members whose status is `counted` in `outer` in the same alliance. This is the pure rule (D173 point 7).
- `killsTotals(db, eventId, pairs, within?)` in lib/queries/kills.ts:
  - A pair inside `within` counts only `within`'s members. For members with unusual values this goes through `gainsWithin`. For ordinary members, two more joins in the pair select (`readOrdinary`) keep a member only if they are in the alliance's rows at `within`'s two readings too.
  - A pair outside `within`, or every pair when `within` spans two windows, counts as before.
  - It is still three selects. `readOrdinary` moved to lib/queries/kills-rows.ts to keep kills.ts under 400 lines.
- `loadPulseGains(eventId, pulse, startAt)` in app/_ui/event-gains.ts now returns `{ intervals, total }`:
  - The range runs from `start` to the pulse's last reading.
  - The range's own totals are added as one more pair in the same `killsTotals` call.
  - The cache key adds the range's end.
- `shareTotal(pulse, total)` in lib/kills-shown.ts returns the total only when the bars add up to no more than it. Otherwise it returns null.
- Event page (`progressWithGains`): the share divides by the D173 result it already shows (`killsTotal`). It is shown only when four things hold:
  - the pulse's range has the same keys as that result;
  - the range's total equals that result's total;
  - `shareTotal` allows it;
  - the event has one window.
- Fight clock and compare (`onGains`): the share divides by the range's total from the same read, through `shareTotal`. There is no share with several windows.
- `PulseSplit`: on D173's figures, alliances left out of an interval are named with the existing `noTotal` line ("Alliances with missing or unknown figures, not counted here: …"), not "No update at both times for: …". An alliance missing at the pulse's last reading is now in no interval even when it updated at both of the interval's times, so the old line would be false. No new copy.
- Tests:
  - app/_ui/event-gains-pulse.test.ts: the first test is updated. The #963 block became six tests:
    - the 3,220-vs-510 case, live and after the End: bars `[85 ×6]`, total 510, busiest 170 at 1/3, slot shares 1/6 each, sum 1, text "33%";
    - a leaver whose kills are unknown at one reading, so the pure path decides;
    - paused;
    - unknown total (data times apart at the last reading);
    - bars above the total (a row whose tracker time goes back);
    - several windows.
  - lib/queries/kills.test.ts: the 100-event property test also checks `killsTotals(…, within)` against `gainsWithin` on the pure results for every pair. It also checks that the whole range under itself keeps its own figures: `gainsWithin(r, r)` gives `r`'s gains, and its `server.gain` equals both the unrestricted `killsTotals` and `eventKills` (review should-fix 1).
  - app/_ui/PulseSplit.test.ts: one line updated.
  - e2e/public.spec.ts: `seesSplit` expects the `noTotal` line.

## Decisions

- The share's denominator on the event page is the D173 result the page shows. No second computation is shown. The fight clock has no `eventKills` result in hand. Reading one per event cold would add up to 4 statements per event, 12 events, with full member rows. So it uses `killsTotals`' total for the same range, from the read it already makes. The D173 check proves the two equal (and the property test does here). On the event page a mismatch between them hides the share.
- The range ends at the pulse's last reading, not its last compared interval. This matches the event page's range (`loadRangeGains(start, latest sample)` after the End, and `end` = newest sample while live).
- The `shareTotal` guard is needed: across 5,000 generated worlds (fast-check, seed 99), 1,395 had a known total. In 10 of them the restricted bars still added up to more than the total; in 251 the unrestricted bars did. All 10 involve a row whose tracker time is earlier than the previous reading's (a late row). The interval then reaches past the total's own data. The guard hides the share there.

## Deviations

- Not asked: the `PulseSplit` note change and the e2e line that follows from it. Without it, the rule would make the split say "No update at both times" for an alliance that did update.
- Not asked: the several-windows test. The new share path would otherwise show a share in window 1 of a two-window event, against D69.

## Verified

- Deliberate breaks, each restored with `git checkout` and hash-checked:
  1. `killsTotals` without `within`: 4 tests fail.
  2. `shareTotal` guard off: the bars-above-total test fails.
  3. Pause ignored in `loadPulseGains`: the paused test fails.
  4. Clock shares with an unknown total: 2 tests fail.
  5. The SQL joins off: 4 pulse tests and the 100-event property test fail.
  6. `gainsWithin` ignoring the range's members: the leaver test fails.
  7. The split note reverted: the PulseSplit test fails.
  8. The several-windows check off on the page, then on the clock: the several-windows test fails each time.
  9. The `within` join without its uid match: the property test fails on the new whole-range assertion (`expected 105 to be 57`).
- `pnpm vitest related --run <changed source files>` (heavy.sh): exit 0. 271 files, 2,256 tests passed. After the review's should-fixes, `pnpm vitest related --run lib/kills-rules.ts lib/queries/kills.ts lib/queries/kills-rows.ts`: exit 0, 269 files, 2,253 tests passed.
- `pnpm check` (heavy.sh), on the final code: exit 0. 562 files, 3,841 tests passed; drift and i18n clean.
- The independent data-trust review approved with no blockers. Its three should-fixes are applied: the property-test assertion, the `unresolved` note on `gainsWithin`, and the D86 amendment.
- `e2e/public.spec.ts --project=phone` (heavy.sh, own cluster and ports): exit 0, 26 passed. The server log shows one `DataUnavailableError` from a background refresh of `progress:3` before the first test, while global setup recreated the database. It comes from the harness; no test failed.
- DB cost on the e2e seed, production build, own Postgres with `pg_stat_statements`, document GET only. The figures are statements / rows returned / buffers, cold then warm. Before: origin/dev `63cd86ac`. After: `92160fc3`. The later commits change no query.

| Page | Before cold | After cold | Before warm | After warm |
| --- | --- | --- | --- | --- |
| `/events/1` | 55 / 265 / 1152 | 55 / 267 / 1152 | 0 | 0 |
| `/events/fight-clock` | 25 / 49 / 268 | 25 / 47 / 268 | 5 / 12 / 59 | 5 / 12 / 59 |
| `/events/compare?a=1&b=2` | 25 / 135 / 389 | 25 / 135 / 389 | 2 / 2 / 37 | 2 / 2 / 37 |
| `/events/3` (live) | 21 / 41 / 152 | 21 / 41 / 152 | 0 | 0 |
| `/` | 37 / 183 / 705 | 37 / 183 / 708 | 0 | 0 |

The pair query runs once per pulse, as before. The range adds one pair and no listing rows, because its two readings are already the pulse's. The 5 and 2 warm statements on the fight clock and compare were there before (#1146's handoff lists them).

## Open issues

- The production check (lib/kills-check-run.ts) does not compare `killsTotals` with `within`. The property test covers it, on invented data only.
- If the live result's newest reading is not the pulse's last reading (a reading arriving between the two cached reads), the event page shows "—" for that view while the fight clock shows a share. No wrong figure is shown.

## Next

- Add `within` ranges to the production kills check if the check runs again before it is removed.
- Rows whose tracker time goes back between readings: count them in production (`kills-proof.sql`) to see how often the share is hidden for that reason.

Docs corrected under "Docs stay true":
- docs/decisions/D69-event-samples.md: dated amendment 2026-12-02;
- docs/decisions/D86-the-server-fight-clock-on-the-samples.md: dated amendment 2026-12-02 (the slot shares sum to at most 1, against the D173 total);
- docs/DESIGN.md: the `server-pulse` line;
- code comments in lib/live.ts, lib/fight-clock.ts and lib/queries/live.ts that still described the "—" share.

What was missing from the task prompt? That the issue's own rule (bars restricted to the total's members) still allows bars above the total when a tracker time goes back, so a guard was needed. Also that the rule changes the interval split's left-out line.

PR: (added by the orchestrator)
