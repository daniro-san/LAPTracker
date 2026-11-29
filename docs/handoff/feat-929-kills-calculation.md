# feat/929-kills-calculation: kills gained, calculation and check (#929, PR C)

## Built

No page, image, message or API uses the new figures. The one-off check is switched off.

- **Calculation:** `lib/kills.ts` is the entry point. The rest is in `lib/kills-rules.ts`, `lib/kills-timeline.ts`, `lib/kills-types.ts` and `lib/kills-pack.ts`. All are pure.
- **Reader:** `lib/queries/kills.ts`, with its selects in `lib/queries/kills-rows.ts`. Each answer is one read-only repeatable-read transaction.
- **Check (V2):** `lib/kills-check.ts` (claim, result and schedule), `lib/kills-check-run.ts` (one run), `lib/kills-compare.ts`, and `lib/repo/kills-checks.ts`. Its SQL, written from the spec and not from the module, is in `lib/kills-check-sql.ts`, `lib/kills-calc-sql.ts` and `lib/kills-steps-sql.ts`. The tick calls `scheduleKillsCheck`. `KILLS_CHECK_WINDOW` is null, which means off. To turn it on, set two UTC instants: `{ from: "…Z", to: "…Z" }`.
- **Report (V3):** `scripts/kills-proof.sql` is one read-only transaction with one report query. Run the whole file on one connection. It contains the check's plan and calculation SQL word for word, and `lib/kills-proof.test.ts` fails if they differ. Its first comment says what blocks D.
- **Guard:** `lib/queries/kills-callers.test.ts` fails if production code, other than the tick, uses the new modules. D deletes this file.
- **Docs:** D173, its README entry, and the dependency line in `docs/ARCHITECTURE.md`.

### Interface for D, E, #949 and #936

Import the calculation from `lib/kills.ts`. Changes from section 3.1 of the spec:

| Change | Meaning |
| --- | --- |
| `GainStatus` has `not_newer` | one clean, known listing at each reading, but the second isn't from a later time. It never affects a place |
| `why: readonly NotComparable[]` | every reason, in this order: `not_read`, `times_apart`, `overlap`. With no list, only `no_alliances` |
| `server: ServerGain` | `gain` is null with `times_apart` or `overlap`. With only `not_read`, it is the sum of the known gains. Use exported `serverGain(why, gains)` for pulse and matchup totals too |
| `ownMembers` returns `OwnList { covers, members }` | `covers` is `to_list`, `both_lists` or null. `OwnMember` has `fromAt` and `toAt` for a known gain |
| `StepsInput { uid, expected, readings, shown }` | for `playerSteps`. Pass the whole window's readings. A step can only start or end at a key in `shown`. `PlayerPoint` is gone |
| `KillsRow.totalKills`, `KillsAlliance.split` | the split uses the same rows and state as the gain. Null hides it |
| `completeKeys`, `KillsListing`, `KillsInput`, `playerTimeline` | extra exports. `playerTimeline(player)(shown)` reuses its work for several ranges |

`KillsSplit` is `{ gained, joined, joinedKills, left, leftKills, other } | null`. `PlayerStep` is `{ window, from, to, fromAt, toAt, minutes, gain, switched, largest }`. `killsBetween` throws a `RangeError` if From isn't before To in the same window. It drops alliances that aren't on the list, including from `history`.

| Reader | Returns |
| --- | --- |
| `killsReadings(db, eventId)` | `{ expected, readings, complete, end, endFailed, unfinished, windows }`, or null if the event isn't public. `unfinished` is a list of keys. `windows` is `{ window, afterAt }[]`, and `afterAt` is null for a manual round |
| `eventKills(db, eventId, from, to)` | `KillsResult`, or null if the range isn't valid |
| `killsTotals(db, eventId, pairs)` | for each pair, null or the alliances by id, with `why` and `server` |
| `playerEventKills(db, eventId, uid, { from, to })` | the range's facts, `member` and `steps`, or null |
| `cachedEventKills(cache, load, eventId, from, to)` | `eventKills` from the D143 cache. The stored copy is packed and loses no data. A bad key makes no entry. Nothing calls it yet |
| `windowTimelines(db, eventId, window)` | **for the check only.** PR G removes it |

No result has `startedAt`, `finishedAt` or the current time. `end` resolves to a stored key, as 2.6 says. A page that only needs the split uses `alliances[].split` and doesn't send `members` to the browser.

## Decisions

The spec is `kills-spec-final.md`. Where texts differ, decision 20 comes first, then decision 19 with `spec-changes-v2.md`, then decisions 1–18.

1. **No digests** (replaces 7.2's digests). With invented data and a known uid, a digest gave back a gain in 0.5 s. The check compares in memory and saves counts and fixed codes. The md5 hashes of timelines stay in memory.
2. **Nearby readings** skip a To row with no newer data. Change 8 adds: keep the first reading and try the next To until one works. `compare` needs the whole range to be comparable.
3. **Timeline and double listings.** Replaced by 9 and change 9.
4. **The split** uses the gain's reader and state.
5. **`not_newer`, and `most` over the whole period.** Changes 1–3 amend it: `most` covers all the person's listings at both readings. Change 4 replaces its overlap rule.
6. **Discord text (E).** Change 16 adds "à 01:15".
7. **An alliance's own list** in a range that isn't comparable only gives places to people in it at both readings. Change 7 adds its text to every use.
8. **Double listings** are checked before a To row with no newer data is removed. Change 2 amends it: someone who is only in removed rows is `not_read`.
9. **The timeline uses the event rule** (replaces 3). Change 9 makes a known whole range equal the sum of its parts.
10. **Separate `times_apart` and `overlap`.** Change 4 makes `overlap` mean less than 80% shared time. Change 5 checks times even if an alliance is missing.
11. **V3's extra old-to-new comparison.** Removed by 20.
12. **An End that isn't proven blocks D.** 19 and change 18 amend it: an incomplete End is proven if both sides agree.
13. **An End that never ran.** Change 12 replaces its text.
14. **The End's time in Kills by time.** Replaced by 18 and 19.
15. **Ignore rows that aren't on the event's list.** Its logging was replaced by 17. Its D instruction, to replace #945's rule, stays.
16. **`finishedAt` as the read time.** Replaced by 18 and 19. Only the planned After time and unfinished keys stay in the reader.
17. **Readers don't log off-list rows.** This stays. Its rule that a count isn't a failure was replaced by 19.
18. **Shortcuts never use the End.** This stays. 19 removes its time text, reader fields and old-Ends check.
19. **The independent review's changes are adopted.** The orchestrator added counts for figures hidden by `times_apart` or `overlap`.
20. **Changed old figures don't need an explanation** (owner, 2026-11-28: "não precisa explicar números antigos que mudaram não"). V3's comparison, causes and tests were removed. Every proof of the new figures stays.

**D173:** points 2, 3 and 8 use the final text in `spec-changes-v2.md`, word for word. Point 8's first sentence comes from decision 20 and is followed by the owner's words. Compared with 8.1:

- **Point 2** adds `not_newer`, the whole period for limits, and off-list rows.
- **Point 3** adds 80% shared time, every reason, no totals across alliances when times don't allow it, own-list places, and a timeline that adds up.
- **Point 8** replaces digests and explained old figures with an in-memory comparison, the snapshots checked, the new meaning of "proven", and rows that block the release.

Spec example 12 changes. Ana is #1, because Bo isn't in BLUE's list at both readings and has no place.

### What the check does

- **Coverage:** before comparing anything, the SQL plans up to 7 ranges: Start → End, Start → 12:00, 12:00 → 14:00, 12:00 → End, one with a missing alliance, one step between samples, and one with a different missing alliance or a null. Each type is saved as `compared`, `does_not_exist` (with the SQL's reason) or `not_proven`.
- **Compared:** the window's readings, `complete` and `end`. On each range: every alliance and member, statuses, figures, limits, places, times, reasons, totals, splits, nearby figures, links, list order and own lists. `killsTotals` reads all ranges in one call. Each player's timeline is compared on each range. Two players per range are also read again through `playerEventKills`. They are the players with the most switches and steps.
- **`pass`:** every planned range was compared, every other type has a reason, at least one range, alliance, member and timeline was compared, both sides agree, no gain is impossible, and `off_list` is 0. An incomplete End can pass.
- **`mismatch`:** any difference. Anything else is `not_proven`, with a fixed reason: `started`, `timeout`, `too_many_statements`, `too_many_values`, `too_many_ranges`, `too_large`, `sql_failed`, `reader_failed`, `not_one_state`, `nothing_compared`, `incomplete_coverage`, `off_list` or `bad_gain`.
- **Saved:** one `kills.check` row in `run_logs` per version and End finish time. It has `version`, `code_version`, `end_finished_at`, `result`, `reason`, `range_types`, the counts (`ranges_planned`, `ranges`, `alliances`, `members`, `totals`, `timelines`, `steps`, `timelines_read`, `statements`, `values`, `off_list`, `result_bytes`, `statuses`, `reasons`, `hidden`, `mismatches`), `duration_ms`, and `snapshots` as `[id, status, finishedAt]`. No figure depends on a finish time.
- **`reasons` and `hidden`:** `reasons` counts planned ranges by reason, plus `overlap_only`. `hidden` counts planned server totals, the Start → End matchup total, and pulse intervals that `times_apart` or `overlap` hides, with an `_overlap_only` count for each. `pulse_all` is the number of pulse intervals. They are counted even if the hidden figure has no known gain.
- **Off-list rows:** readers ignore them and don't log them. The check and the report count every stored one, including stale, failed and unfinished ones. Any count above 0 blocks D until its cause is known.
- **Claim:** a short transaction takes the advisory lock and stores the row as `started`. After a crash, that End isn't tried again for this version. Another End waits at least 5 minutes after a `started` row.
- **When:** in its own `after`, with one connection, on a tick that already opened the database. It doesn't start during an event window, during a reading, or within 5 minutes before an event. These are checked only before it starts.
- **Limits:** 30 s (each statement gets only the time left), 120 statements, 120,000 stored values, 8 ranges and a 1 MB result. A range uses 12 statements, and 13 more are used for the whole run. Timeout settings and savepoints aren't counted. `enable_nestloop` is off only inside the transaction.

The report has `proof`, `check`, `counts`, `values`, `readings`, `range` and `figure` rows. D needs `ends = proven`, with `proven` above 0, `off_list = 0` and `stopped = 0`. `stopped` counts `never` members with more than 1,000 kills stored elsewhere. **If the 80% rule alone hides anything (an `overlap_only` count above 0), the reviewers decide again before D.** The limit is never changed just to make more ranges pass.

### Text for D and E

| Text | EN | PT-BR | FR |
| --- | --- | --- | --- |
| `not_newer` | No gain: the tracker's newer data isn't later for this person. | Sem ganho: os dados mais novos do tracker não são posteriores para esta pessoa. | Pas de gain : les données plus récentes du tracker ne sont pas postérieures pour cette personne. |
| `times_apart` | No places: the alliances' data is from different times. | Sem posições: os dados das alianças são de horários diferentes. | Pas de places : les données des alliances ne datent pas de la même heure. |
| `overlap` | No places: the alliances' data doesn't cover enough of the same time. | Sem posições: os dados das alianças não cobrem uma parte suficiente do mesmo período. | Pas de places : les données des alliances ne couvrent pas une part suffisante de la même période. |
| own list, `both_lists` | Places include only members in this alliance at both readings. | As posições incluem só quem estava nesta aliança nas duas leituras. | Les places ne comptent que les membres présents dans cette alliance aux deux relevés. |
| no finished End | This page doesn't have an End reading yet. These figures aren't final. Newest reading: {time} ST. | Esta página ainda não tem a leitura do Fim. Estes números não são finais. Leitura mais recente: {time} ST. | Cette page n'a pas encore le relevé de la Fin. Ces chiffres ne sont pas définitifs. Dernier relevé : {time} ST. |
| no End, no sample | This page doesn't have an End reading yet, so there are no figures. | Esta página ainda não tem a leitura do Fim, então não há números. | Cette page n'a pas encore le relevé de la Fin, donc il n'y a pas de chiffres. |

The PT-BR and FR `overlap` texts are new translations of the reviewed English. This PR didn't change any page copy.

## Deviations

**Gaps in the text. Please confirm these choices:**

- **Own-list order** in a range that isn't comparable: people who are compared (including those with unknown gains), then the rest of the To list, then people only in the From list. The text doesn't place that last group. They have no place, and D can use them to show who left.
- **Nothing to compare:** change 18 says an End with no usable row can be proven. Change 17 says comparing nothing is never proven. If there is no sample either, the result is `nothing_compared`, so it isn't proven and blocks D.
- **Hidden matchup totals** use the reasons for the whole list on Start → End, if an opponent is stored. The text doesn't say whether to use only our side's alliances.

**Other choices:**

- The "newest started window" is the newest one with a finished reading.
- A `failed` reading is finished, and its usable rows count. A fresh row with no `source_updated_at` isn't usable. The collector never stores one.
- `missing` is sorted by id. Names and tags use a fixed English collator. Labels come from the To row, then the From row, then the event's newest usable row, then `alliances`.
- `from` and `to` list each alliance once. A `two_lists` person's `to` includes the alliance whose To row was removed.
- In `nearby`, the reader gives every alliance's time, but only loads the members it needs. `history` has every other listing of someone who is listed twice.

## Verified

### Calculation

- **Section 6:** every example that applies to C has a test, along with the decisions and changes above. The other examples are for D and E.
- **Reference code:** all 24,000 generated histories match (seed 92901). 6,554 also match the original. The rest differ only because of named new rules, and none is unexplained:

| Rules | Cases | Rules | Cases |
| --- | --- | --- | --- |
| overlap | 12,061 | not_newer | 9 |
| overlap + own list | 3,185 | listed twice | 7 |
| own list | 1,398 | period + overlap + own list | 5 |
| not_newer + overlap | 520 | overlap + listed twice | 4 |
| period + overlap | 77 | period | 3 |
| not_newer + overlap + own list | 70 | not_newer + overlap + listed twice + own list | 2 |
| listed twice + own list | 29 | period + own list | 2 |
| overlap + listed twice + own list | 29 | not_newer + period + own list | 1 |
| not_newer + own list | 23 | not_newer + period + overlap | 21 |

- **What that proves:** this PR's agent added the new rules to a copy of the reference code. It is independent proof of the old rules, but not of the new ones. **The reviewer's new reference and `v2-cases.json` weren't opened. The coordinator still has to run them.** Change 17 says the SQL must also pass every case there that the tables can store.
- **Committed cases:** `lib/kills-reference.jsonl` has 49 cases, 19 named (including C1–C13) and 30 generated (seed 92902).
- **fast-check:** seeds 1729–1737, 1,000 cases each: 7 properties, the timeline, and the packed cache copy. The histories use one true kills line per person. Other tests cover all 8,232 place ranges and 675 null patterns. The tests don't claim to find a wrong value that nothing contradicts.

### Reader, SQL and check

- **100 generated events for each test:** the reader and the pure module (seed 2718), the SQL and the reader (seed 3141), and the timeline SQL against the module (seed 1618). The timeline test covers 7 players in all 6 ranges, with one real `playerEventKills` read per event.
- **On PostgreSQL 18, with two connections:**
  - Each reader returned all old or all new data while another connection saved the End again. With read committed, all 7 changes between selects gave mixed data.
  - The check passed while another connection saved changes. With read committed it gave `not_one_state`.
  - A 150 ms limit stopped the check after 159 ms. No query was still running, and no setting was left behind.
  - These runs were before the last change to the check, which made it call `killsTotals` once. After that change, two ticks running together checked each of the 5 Ends once. Each pair gave one `pass` and one `none`.
- **Report:** on the invented data, after the last change, all 5 Ends were proven in 2.2 s. Earlier on a busier computer it took 7.9 s. At that time, 2 were proven and the other 3 checks had timed out.
- **Existing output:** no existing reader or page changed. The only other production change is the tick's import and call, and the call does nothing while the window is null. The results of `pnpm vitest related --run` and `pnpm check` are in the PR report, because this file is part of that run.

### Rules broken on purpose

89 changes were made one at a time, without `--bail`, and each file was restored. In the full run, 83 were caught and 6 weren't.

- **4 needed better tests.** All 4 were caught when run again with the new tests:
  - The check skipped comparing every player's timeline. The two players read again hid this, so a wrong timeline for anyone else could have passed. This was the most serious gap.
  - The check passed when the SQL left out a type of range.
  - The timeline SQL used a To row with no newer data.
  - The history query mixed windows. This only happens when one `killsTotals` call covers two windows. The test written for it earlier didn't do that.
- **2 can't change any result:** letting `not_newer` affect places, and leaving `not_read` out of them. Neither status can be among the people who get places.

**The 3 changes not run in round 1 are now caught:** running rows used only in code, the list filter removed only in SQL, and windows mixed in the history query.

| Area | Broken rules |
| --- | --- |
| Values and limits | nulls, conflicts, double listings, `never`, `not_newer`, equal times, the period for `most`, no upper value |
| Times and totals | 5 minutes and its exact limit; 80%, exactly 80% and 75%; overlap only; one reason only; times not checked when an alliance is missing; totals over different times; switchers; two windows |
| Lists | off-list rows, including history; double listings in removed rows; own-list places, unknown gains and order; ties and cut groups |
| Nearby, timeline, split | no newer data, other lists, the next reading; a path to the last reading, the last known one, the next start, windows and values outside the range; stored totals and repeated uids |
| Reader and packing | running, failed, stale and off-list rows; history without falls, nulls, double listings or windows; removed To rows; totals; isolation; `end`; manual rounds; events that aren't public; packed limits and places |
| Check | a difference, missing ranges or types, nothing compared, off-list rows, two states, timelines, another try after a crash, running during a reading, on by default |
| SQL, report and guard | switchers, `not_newer`, the period, 80%, double listings, links, totals, own lists and timelines; different text; changed readings; a page using the reader |

**Old breaks that no longer apply:** step rules that used `PlayerPoint`, the old rule that only refused overlapping or touching ranges, and places in an own list that included switchers in every range. The old-to-new report and its causes are gone too.

### Cost

PostgreSQL 18, on a shared computer: 5 invented events with 20 alliances × 100 members, a Start, 24 samples, an End and about 30 KB of `raw_json` per row. Data sizes are rows as JSON, not network traffic. No times were measured on Neon.

| Read | Selects | Median | From the database | Result |
| --- | --- | --- | --- | --- |
| `killsReadings` | 1 | 6 ms | 32 KB | 6 KB |
| `eventKills`, Start → End | 3 | 78 ms | 190 KB | 260 KB |
| `eventKills`, missing alliances | 3 | 71 ms | 204 KB | 247 KB |
| `killsTotals`, 25 pairs | 3 | 142 ms | 68 KB | 53 KB |
| `playerEventKills` | 4 | 121 ms | 191 KB | 4 KB |

An event with nothing cached takes 4 selects through `cachedEventKills`. A full cache hit takes none. On the seed, all 25 adjacent pairs × 20 alliances had the same totals and full results.

The plain 260 KB result is slightly over the 250 KB target. The cached copy is below it, and no correct data was dropped. Cached size, with Next's extra JSON encoding:

| Size (people) | Plain | Packed |
| --- | --- | --- |
| 20×100 (2,040) | 365 KB | 137 KB |
| 20×150 | 546 KB | 204 KB |
| 40×100 | 735 KB | 280 KB |
| 40×150 | 1,102 KB | 416 KB |
| 60×200 (12,240) | 2,211 KB, over Next's 2 MB limit | 837 KB |

Packing or unpacking takes about 0.2–0.5 ms. Two options weren't used. Short field names save less (287 KB at 20×100). Storing alliances without members takes 6 KB, but members would then need a second entry that could come from a different state.

A player timeline usually takes 1–1.35 ms of CPU for 20 alliances and 26 readings, and 7–8 ms at worst. With 40 alliances and 50 readings, the worst case is 39–45 ms.

**The check's time limit is still a risk.** With one `killsTotals` call for all ranges, it uses 85 statements for 6 ranges (it was 100) and 73 for 5 (it was 85). In two runs of 5 Ends, every End passed, and each check took 4.8–6.8 s. The load average was about 9–15. Before this change, 3 of 5 Ends reached 30 s and weren't proven at load averages of about 20–38. **The new version wasn't tested at that load.** Most of the time is the timeline SQL (about 2 s), app time between statements (about 1.8 s), and the figures SQL and history (about 1 s each). An End that times out isn't tried again until the version changes. A higher limit, or stages that each use one state and keep full coverage, needs a decision.

## Open issues

- **80% rule.** Measured with the module, for neighbouring readings. If the tracker times within each reading spread more than this, `overlap` hides places and totals:

  | Time between readings | Largest spread in each reading |
  | --- | --- |
  | 15 min | 1 min 40 s |
  | 30 min | 3 min 20 s |
  | 60 min or more | 5 min (the other time limit) |

  The invented seed has a 2-minute spread. There, 80% alone hid all 25 pulse totals on 4 Ends. On the End with missing alliances, it hid 23, and the other 2 also had `not_read`. It also hid one planned range per End. Invented data doesn't show how often this happens with real data. V2 will count it, and the reviewers decide. The rule wasn't changed.
- **#951 and #959.** On the version of `dev` this branch was cut from, a delayed first run can still save its finish over a second run's. In the repro, with **invented times**:
  1. Run A works out 15:59:10 as its finish, but its write is delayed.
  2. Run B takes over and reads an alliance at 16:00:20.
  3. Run B finishes at 16:00:40.
  4. Run A's write then leaves 15:59:10, which is earlier than the read the End uses.

  This runs the real repo functions on PGlite, in a scratch file outside the repo. #959's code was read but not run. If two servers' clocks differ, a saved time can also be wrong without a delayed write. Comparing saved times can't find that.
- **`run_logs` can't prove there was only one claim.** `snapshot.start` is written after the claim, has no run id or claim time, and can be missing. That is why pages show no finish times, and why V2 doesn't check old ones. **D still needs #959 and the rest of #951.** If rows can change without changing the End's finish time, raise `KILLS_CHECK_VERSION` in both the check and the report, then run V2 and V3 again. Do this after any change to a rule, a query or how rows are saved.
- **#954 needs no report update,** because decision 20 removed the old live rules. Only the later merge of `dev` and its checks remain. The round 1 test merge (`efe2a67e` with `bb5b801a`) had no text conflicts and passed TypeScript. Its 2 failures were in report code that is now removed. That test merge is out of date.
- **What the SQL check doesn't compare:** the order of tied names, the order of all server members in a range that isn't comparable, labels, `unfinished`, `windows`, the cache, `topOf`, `listGain`, and the `largest` rise on its own. Tests cover these except as listed below. `largest` is part of each timeline's hash. Only two players per range go through `playerEventKills`. The rest use the same module on rows from `windowTimelines`.

**Not tested:** production data; Neon or its pooler; a real Vercel `after()` or a killed function; a network that stops answering during the check; ticks on different server instances; the operating system's cold cache; a whole page's time; the check's total network traffic; the new check at load averages of 20–38; and `v2-cases.json`. No upstream call was made, and no production database or env file was opened. The e2e suite wasn't run.

## Next

1. **When the coordinator asks, after #957 (#954's PR) merges:** merge `dev` once and run the related tests and `pnpm check` again. Don't do this earlier.
2. The coordinator runs the reviewer's new reference, and `v2-cases.json` on the SQL. The reviewers confirm the three gaps in Deviations. Decide what to do about the 30 s risk before V2.
3. Check C against the rest of #951. Then set `KILLS_CHECK_WINDOW` outside events, for enough ticks to check one End on each.
4. After the release, wait for a row for every public End, then run `scripts/kills-proof.sql`. Save its result outside the repo and GitHub. Compare the released pages with its figures too. V3 no longer compares old figures, so that doesn't block D. Any difference, missing check, off-list row or other unproven End does.
5. **D must:**
   - Handle every status, every reason and `covers`, with the text above. The `both_lists` text goes with every use of `ownMembers`. `not_newer` isn't in `unresolved` and never affects a place.
   - Hide server, pulse and our-side matchup totals when `times_apart` or `overlap` applies, using `serverGain`. Each alliance's own figure still shows, with its times.
   - Use the packed cache and `alliances[].split`, and never send all members just for the split. Measure whole pages.
   - Replace #945's rule that an off-list row makes the whole list unknown.
   - **No finished End:** check each window separately, and never use another window's sample. For scheduled events, show `live` until `SNAPSHOT_WINDOW_MIN` after `afterAt`, then the text above. Manual rounds have a null `afterAt`, so show that text with no wait, and never say a reading is due. `endFailed` (finished with no usable row) is a separate case. A late End is Final and shows its tracker times.
   - **Shortcuts:** one that ends at a fixed time uses only that time's sample, never the End. If every usable row in a chosen sample is more than 5 minutes from its slot, the shortcut isn't available. This applies to From and To. If only some rows are late, keep the shortcut and show their times. The End and late samples can still be chosen by key.
   - **Time text:** "End · tracker data {from}–{to} ST". Never show `startedAt`, `finishedAt` or `endReadAt` for kills.
   - **Replace the other uses of run times for kills.** In `readSlices`, `serverPulse` and the fight clock, use each reading's place and its planned time, with tracker times in the details. For kills bands on the officers' map, replace `endAt` (`afterAt` there stays, for might recovery). Use tracker times for the kills in event status and Discord's End message and image. Use tracker times for lengths and labels in Last hour, Last 2 hours, "12:00 → End", event comparison and player steps. On #945's Kills by time and player pages, replace `endReadAt`.
   - Test an End that never ran, one that was abandoned, a late End, and a delayed first run at each step (#959).
   - Keep each old function until nothing uses it, then remove it. Add the pause, update the older decisions, glossary and copy, and delete `lib/queries/kills-callers.test.ts`.
   - Describe the new rule in the patch notes, without listing or explaining old figures.
6. **E and #936:** use the same statuses, reasons, own-list text and tracker times. In Discord, `{time}` can be a clock time, or Start or End with its time. Each language has its own words for each. PT-BR uses "às 12:15", "na leitura do Início (10:30)" and "na leitura do Fim (16:15)". "Início" and "Fim" never come straight after "às". Use "à 01:15" for 01:00–01:59. Keep player IDs and "now {name}". If a name changes after the answer, the answer has changed, so posting shows the new one instead.
7. **PR G** removes the three check files (`kills-check.ts`, `kills-check-run.ts` and `kills-compare.ts`), the three SQL files, `lib/repo/kills-checks.ts`, `scripts/kills-proof.sql`, `windowTimelines`, and their tests. It also removes their lines in the tick route, `lib/repo/run-logs.ts` and `docs/ARCHITECTURE.md`. It keeps the rest of the reader.

What was missing from the task prompt? Digests could be guessed. The spec didn't cover people whose two rows come from different alliances, how much time alliances must share, or data for the split. It also didn't say how to count hidden matchup totals, or whether an End with no data to compare can be proven.

PR: (added by the orchestrator)
