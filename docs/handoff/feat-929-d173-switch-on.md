# feat/929-d173-switch-on: turn D173's kills gained on (#929)

Closes #929.

## Built

The switch-on release conditions of docs/handoff/feat-929-kills-calculation.md § "D can be released only when all of this is true", and the items the D2–D6 handoffs left for this release.

| Condition | Done | Where |
| --- | --- | --- |
| `D173_FIGURES_ON = true` | yes | lib/kills-switch.ts |
| Pause (D173 point 8): the `kills-gained-paused` flag and a code setting for an outage | yes | `FLAGS`, `pausedBy`, `killsGainsPaused` (lib/flags.ts); `KILLS_GAINS_PAUSED` (lib/kills-switch.ts) |
| The `*` split, labelled as explaining Total kills' change | yes | `killsOf`, `killsSplit` (app/_ui/event-rows.ts), `SplitMark` (`kills`), `split.killsTotal`, `killsGained`, `killsOther` (lib/copy-split.ts, 17 languages) |
| Our side's matchup total by the event's Start → End reasons; the opponent's side by the same time rules on its own tracker times, hidden when a time is missing | yes | `ourGains`, `theirSide` (lib/queries/kvk.ts); `memberChange`, `timesAllow`, `matchupOf` (lib/kvk.ts); `timesWhy` (lib/kills-rules.ts) |
| `listGain` proven with separate SQL on the stored KvK and raid opponent lists, counts only | built, **not run** | scripts/kills-list-proof.ts (`listProof`) |
| Patch notes, with officer notes in EN, PT-BR, FR and RU | yes | v5.84.0 in lib/patch-notes.ts |
| D173 amendment with the check results | yes, 5th End and the reports left for the orchestrator | docs/decisions/D173-kills-gained-one-rule.md |
| Older decisions, glossary | yes | a dated amendment on each of the 20 decisions D173 amends; `kills gained` and `Total kills` in docs/GLOSSARY.md |
| Production check off | yes | `KILLS_CHECK_WINDOW = null` (lib/kills-check.ts) |
| One-off code removed | no, on purpose | see Decisions |

**What the pause hides.** Paused, each reader gives what "no gain known" gives, so every kills gain and what is built on it shows as unknown: the ledger, cards, alliance page, standings, pulse and fight clock (`loadEventGains`, `loadPulseGains`, `loadRangeGains`, `loadPlayerSteps`), Biggest changes, War turnout and kill share (and its earlier range), the merge simulator's turnout, compare, the alliance and player histories, the KvK matchup (public, End picture and desk debrief), the raid opponent's kills, Fighting in the mud's counts (public and desk), and the End picture's and Discord's kills lines. Total kills and might stay. Shared cache keys carry the pause, so a cached entry never outlives it. While the switch is off the pause does nothing.

**Matchup and raid kills.** With the switch on, `memberChange`'s kills are `listGain`'s: a fall, a null or a repeated uid is unknown, never 0, and a side with none known shows "—". Our side takes each alliance's gain from `eventKills(start, end)`, the ledger's own figure, only when `to` is the End.

## Decisions

- **One-off code stays.** PR C's handoff and the code (lib/kills-check.ts `REMOVE (PR G)`, lib/kills-check-sql.ts) say PR G removes the check after the first live event, and the report's `figure` rows are how released pages are checked against the SQL (D173 point 8: "Released pages are checked too"). So this PR only turns the check off.
- **No percent on the ledger's kills gain.** `withKillsGain` sets `base: null`, as D2 decided for Biggest changes: the gain counts members, the old base was the stored total. It also drops the stored total's fall mark and its Details note, which the split replaces.
- **The split shows only when Total kills' change differs from the gain** (joiners, leavers or unknown gains moved it). Its lines: gained by members in both readings, joiners, leavers, members whose gain is unknown, then "Change in Total kills" as their sum. The total is computed from the same rows as the gain (`KillsSplit`), so the lines always add up.
- **"At the last reading" after the End now ends its gains at the last sample** (`loadProgress`, app/_ui/event-page.ts). Before this, with the switch on, a finished event's standings showed the End's gains beside the last sample's figures (the full e2e run showed +990K beside a 12:00 reading). It reads `loadRangeGains(start, slotKey(latestAt))`; a two-window event's After key doesn't match, so its standings stay unknown.
- **The raid opponent follows D173 too**, because it shares `memberChange` with the matchup and PR C's condition 4 names its lists.
- **Rebased onto `dev` after #1095, #1096 and #1097:** the debrief page keeps #1096's map and passes the pause; the patch notes entry is v5.84.0 on top of v5.83.0; D160 and D163 keep every amendment from both sides.
- **Translations written directly, not by 17 translator agents**, to stay within the agent budget: three short strings per language, using each file's existing words for Kills and the split. A native read is still welcome.
- **The listGain proof is one read-only SELECT plus `listGain`** (scripts/kills-list-proof.ts). `--sql` prints the SELECT (`PROOF_SQL`): it reads `kvk_reads` and `raid_reads` only, and returns per Start/End pair the two member lists (uids and kills as JSON arrays) and the independent SQL's gain, counted and unresolved. `--json <file>` runs `listGain` on the exported lists and compares, locally, with no credentials; it prints counts only. Without a flag it reads `DATABASE_URL`. The export holds member uids and kills: keep it out of the repo and delete it after.

## Deviations

- Tests that assumed the switch was off. The new values are D173's intended ones; how each was fixed:
  - **Pinned to the off state** (they test the old rule, which stays behind the switch; their fixtures have no event list or newer tracker times, so with it on every gain is unknown, or they cover the sum across two windows that D173 point 6 removes): app/_ui/killed-windows, window-gap, window-notes, window-pages, window-rules, window-views; lib/queries/alliances, carried, compare, end-run, so-far; lib/run-notify-turnout, lib/windows, lib/kvk (`*.test.ts`). The switched-on figures for these surfaces are in app/_ui/event-gains*.test.ts.
  - **Updated to the new behaviour:** lib/raid-opponent.test.ts (a fall is now unknown, not 0); lib/queries/kvk.test.ts (its event gets an alliance list, so our side has gains).
  - **e2e (e2e/public.spec.ts, e2e/fixtures/seed.ts `stayersGain`):** the ledger's kills change is the stayers' gain with no percent; a live alliance that missed the newest reading shows "—"; the pulse and fight clock splits count only the two sides, because the fillers' seeded rows have no member list; the ledger split test also opens the kills `*`.
  - **Mocks:** `KILLS_GAINS_PAUSED` added to every `kills-switch` mock, and `killsGainsPaused`/`pausedBy` to two `flags` mocks.

## Verified

- Full unit run with the switch flipped and nothing else: 49 failures in 13 files, all of the kinds above.
- New tests: the split adds up to the stored totals' change with no percent, and the pause leaves every kills change unknown while might stays (app/_ui/event-gains.test.ts); `pausedBy` on the flag and on a failed read (lib/flags.test.ts); the matchup takes the ledger's gains, a fall is unknown, the opponent's total is hidden when its End times are 8 minutes apart, and nothing shows while paused; `listProof` agrees with its SQL on a rise, a fall, a null and a repeated uid, and is not proven with no pair (lib/queries/kvk.test.ts).
- Deliberate breaks, one per new rule, each file restored and its hash checked: 10 of 10 caught by an assertion (pause in the loader, the split, the percent, the opponent's time rule, our side from the ledger, the matchup pause, the proof's SQL, `pausedBy`, the raid's fall).
- A test that a finished event's standings take the last sample's gains failed before the fix (it showed the End's +100), and passes after.
- `pnpm vitest related --run`: in chunks of 16 files (a single call with all 81 files said "No affected test files", which I couldn't explain): 500 files, 4,379 tests passed and 46 skipped; then 153 passed for the second commit.
- `pnpm check` through `heavy.sh` on the final commit: passed. 532 test files passed and 5 skipped, 3,662 tests passed and 27 skipped, i18n up to date.
- Full e2e (`pnpm test:e2e`, phone and wide, production build, own Postgres 18 with password auth) through `heavy.sh`: first run 10 failed (5 tests on both widths, all D173's intended figures on the seed), then after the updates 154 passed, 11 skipped, 0 failed.
- After the rebase onto `dev` (`1dbc24ea`) and the proof's JSON mode: `pnpm check` passed (534 test files passed and 5 skipped, 3,675 tests passed and 27 skipped), and the full e2e passed (154 passed, 11 skipped, 0 failed), both through `heavy.sh` with exit 0. `--json` on a hand-made file with one wrong row reported 1 mismatch; turning the SQL's `count(u.kills)` into `count(*)` fails `lib/queries/kvk.test.ts`.
- **Production proofs (run by the orchestrator, 2026-12-01):** the `kills.check` v2 rows: 5 of 5 public Ends passed with 0 mismatches, 28,858 members and 299,917 steps in all (the 28 Nov KvK: 10,733 members, 9.7 s). `kills-proof.sql`'s conditions: `ends` 5 = `proven` 5, `no_end` 0, `events_on` 0, `off_list` 0, `stopped` 0 (of 24 never-sent members), `overlap_only` 0. `listGain` proof: 0 pairs, because production has no opponent reads with member lists (#930). All recorded in the D173 amendment.

## Open issues

- **`listGain` has no production proof yet:** 0 pairs to compare (#930). Run `scripts/kills-list-proof.ts` again once KvK or raid opponent reads store member lists.
- The pause on the desk raid view and debrief has no test of its own; it uses the same `memberChange` and `eventMatchup` argument the tested paths use.
- lib/private/caravan-suggest.ts says kills gained join its blend once the switch is on. Not done: it's a feature, not a release condition.
- Not checked by eye: the split panel at 360 px (the e2e opens it at 360 px and 1280 px).
- The pulse split's "No update at both times for: …" names alliances that were read but have no member list, so no gain is known. The words are wrong for that case.
- "At the last reading" still shows a percent beside the kills gain (`metric` in app/_ui/LiveProgress.tsx uses the Start total as the base). The ledger no longer does.

## Next

- The `listGain` proof once opponent reads have member lists (#930).
- After the first live event: PR G removes the check, then a follow-up removes the switch and the old paths it keeps.
- Caravan suggestions on kills gained (above).

What was missing from the task prompt? That the KvK matchup and the raid opponent were still on D83's rule: no D PR switched them, though PR C's "D must" list names the matchup.

PR: (added by the orchestrator)
