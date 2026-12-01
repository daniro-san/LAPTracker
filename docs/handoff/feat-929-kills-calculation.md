# feat/929-kills-calculation: kills gained, calculation and check (#929, PR C)

## Built

No page, image, message or API uses the new figures. The one-off check is switched off.

- **Calculation:** `lib/kills.ts` is the entry point. The rest is in `lib/kills-rules.ts`, `lib/kills-timeline.ts`, `lib/kills-types.ts` and `lib/kills-pack.ts`. All are pure.
- **Reader:** `lib/queries/kills.ts`, with its selects in `lib/queries/kills-rows.ts`. Each answer is one read-only repeatable-read transaction.
- **Check (V2):** `lib/kills-check.ts` (claim, result and schedule), `lib/kills-check-run.ts` (one run), `lib/kills-compare.ts`, and `lib/repo/kills-checks.ts`. Its SQL, written from the spec and not from the module, is in `lib/kills-check-sql.ts`, `lib/kills-calc-sql.ts` and `lib/kills-steps-sql.ts`. The tick calls `scheduleKillsCheck`. `KILLS_CHECK_WINDOW` is null, which means off. To turn it on, set `{ from: "…Z", to: "…Z", ends: 1 }` (two UTC instants, and how many Ends this version may check in all).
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
| `cachedEventKills(cache, load, eventId, from, to)` | `eventKills` from the D143 cache. The stored copy is packed and loses no data. A bad key makes no entry. **If a resolved key no longer names the same reading, it returns null and saves nothing.** This can be temporary (an End being read again), so D must not show "not found" for it. Nothing calls it yet |
| `windowTimelines(db, eventId, window)` | **for the check only.** PR G removes it |

`eventKills`, `playerEventKills` and `killsTotals` resolve `end` once, in their own database state, and return the stored key in `to`. **D must compare that key before it saves or labels an answer with keys that came from an older read,** as `cachedEventKills` does. The check's keys all come from its own database state.

No result has `startedAt`, `finishedAt` or the current time. `end` resolves to a stored key, as 2.6 says. A page that only needs the split uses `alliances[].split` and doesn't send `members` to the browser.

## Decisions

The spec is `kills-spec-final.md`. Where texts differ, decision 21 comes first, then 20, then 19 with `spec-changes-v2.md`, then decisions 1–18.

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

21. **The independent review of `2d7e4862` is adopted.** See below for each point. It replaces the 30 s limit and the `not_newer` text, and settles the three gaps this PR reported.

**D173:** points 2, 3 and 8 use the final text in `spec-changes-v2.md`, word for word. Point 8's first sentence comes from decision 20 and is followed by the owner's words. Compared with 8.1:

- **Point 2** adds `not_newer`, the whole period for limits, and off-list rows.
- **Point 3** adds 80% shared time, every reason, no totals across alliances when times don't allow it, own-list places, and a timeline that adds up.
- **Point 8** replaces digests and explained old figures with an in-memory comparison, the snapshots checked, the new meaning of "proven", and rows that block the release.

Spec example 12 changes. Ana is #1, because Bo isn't in BLUE's list at both readings and has no place.

### What the check does

- **Coverage:** before comparing anything, the SQL plans up to 7 ranges: Start → End, Start → 12:00, 12:00 → 14:00, 12:00 → End, one with a missing alliance, one step between samples, and one with a different missing alliance or a null. Each type is saved as `compared`, `does_not_exist` (with the SQL's reason) or `not_proven`.
- **Compared:** the window's readings with their keys, order, kind, slot, rows and times, `complete`, `end` and `endFailed`. (`end` and `endFailed` only if no later window has begun.) On each range: the From and To keys the reader answered with (`range_key`, because the cache keeps a result only under them), every alliance and member, statuses, figures, limits, places, times, reasons, totals, splits, nearby figures, links, list order and own lists. `killsTotals` reads all ranges in one call. Each player's timeline is compared on each range. Two players per range are also read again through `playerEventKills`. They are the players with the most switches and steps.
- **`pass`:** every planned range was compared, every other type has a reason, at least one range, alliance, member and timeline was compared, both sides agree, no gain is impossible, and `off_list` is 0. An incomplete End can pass.
- **`nothing_usable`:** with no planned range, an End can pass only if all of this is true. A separate query, which doesn't use the plan's SQL, finds no usable row in any finished sample or After. Every type of range has a reason why it doesn't exist. Both sides have the same readings, and at least one. The End taken is one of them. The reader gives no result for Start → End. The row then has `nothing_usable: true` and the number of `readings`. An off-list row still blocks it.
- **`mismatch`:** any difference. Anything else is `not_proven`, with a fixed reason: `started`, `timeout`, `too_many_statements`, `too_many_values`, `too_many_ranges`, `too_large`, `sql_failed`, `reader_failed`, `not_one_state`, `nothing_compared`, `incomplete_coverage`, `off_list` or `bad_gain`.
- **Saved:** one `kills.check` row in `run_logs` per version and End finish time. It has `version`, `code_version`, `end_finished_at`, `result`, `reason`, `range_types`, `nothing_usable`, the counts (`ranges_planned`, `ranges`, `readings`, `alliances`, `members`, `totals`, `timelines`, `steps`, `timelines_read`, `statements`, `values`, `off_list`, `result_bytes`, `statuses`, `reasons`, `hidden`, `mismatches`), `duration_ms`, and `snapshots` as `[id, status, finishedAt]`. No figure depends on a finish time.
- **`reasons` and `hidden`:** `reasons` counts planned ranges by reason, plus `overlap_only`. `hidden` counts planned server totals, the Start → End matchup total, and pulse intervals that `times_apart` or `overlap` hides, with an `_overlap_only` count for each. `pulse_all` is the number of pulse intervals. They are counted even if the hidden figure has no known gain.
- **Off-list rows:** readers ignore them and don't log them. The check and the report count every stored one, including stale, failed and unfinished ones. Any count above 0 blocks D until its cause is known.
- **Claim:** a short transaction takes the advisory lock and stores the row as `started`. Each statement in it, including any lock wait, takes at most 10 s. Each End gets one attempt per version and finish time.
- **What stops this version:** a row that still says `started`, one that timed out, one that took over 90 s, or `ends` rows in all. Set `ends` to 1 first. Look at that End, then raise it. After a timeout, fix the cause and raise the version. A new version checks every End again.
- **Two checks at once:** another version's `started` row blocks a new check for 10 minutes, twice the function's 300 s limit. Different server clocks can't make it look finished earlier. A `started` row of this version blocks all its checks, with no time limit.
- **When:** in its own `after`, with one connection, on a tick that already opened the database, Monday to Friday in server time. It doesn't start during an event window, the daily read's window, a reading, an unfinished daily read or squads queue from the last 24 hours, or within 5 minutes before an event. It also doesn't start if, 130 s later, it would be a weekend, an event window or the daily read's window. The other conditions are checked only before it starts. The database can't show a squads queue that hasn't been created yet, or a read that someone starts by hand during the check. So the release must choose a window away from the daily read and its squads queue, and nobody should start a read by hand then.
- **Limits:** 120 s in one transaction (each statement gets only the time left), 120 statements, 120,000 stored values, 8 ranges and a 1 MB result. A range uses 12 statements, and 13 more are used for the whole run. Timeout settings and savepoints aren't counted. `enable_nestloop` is off only inside the transaction. **If the last answer comes after 120 s, the result is `timeout`, even if both sides agree.** Before this change, it was saved as `pass`. The connection's `query_timeout` is 121 s, because one statement may need all 120 s.
- **The tick's 300 s:** a stalled connection can wait for `query_timeout` twice: once for the query and again for the rollback. So the tick stops waiting 130 s after the check starts and logs `kills.check_abandoned`. The row keeps `started`, unless the check still ends by itself. If it hadn't finished comparing by 120 s, it can only be saved as `timeout`. Next runs all `after` work at the same time (its queue has no limit). In the worst case, the tick's own work takes 100 s plus its writes, and the check ends by about 230 s. The squads `after` can already last until about 280 s. The check can use the same CPU and database as that work, but doesn't make the function's longest time longer.
- **Locks and waits that can reach the next tick:** the claim's lock is freed when its short transaction ends. The check only reads, so it doesn't block reads or writes. A migration that needs an exclusive lock on a table can wait for the check, for up to 120 s. A check that waits for a migration is stopped by its own limit. If the function dies, the statement it was running ends at its own limit, and the transaction ends when the connection closes. The claimed row blocks the next tick.

The report has `proof`, `check`, `counts`, `values`, `readings`, `range` and `figure` rows. It also has `no_end` rows. D needs `ends = proven`, with `proven` above 0, `no_end = 0`, `events_on = 0`, `off_list = 0` and `stopped = 0`. `no_end` counts public windows with a finished Start or sample, but no finished After. Each has a row that says whether its End is being read or has no reading. `events_on` counts public events that are on now. This covers the time between two windows, when `no_end` can be 0. `off_list` covers every public window, finished or not. A passed End is proven only if its row shows that it compared something. For `nothing_usable`, the report looks for usable rows again. `stopped` counts `never` members with more than 1,000 kills stored elsewhere. **If the 80% rule alone hides anything (an `overlap_only` count above 0), the reviewers decide again before D.** The limit is never changed just to make more ranges pass.

### Text for D and E

| Text | EN | PT-BR | FR |
| --- | --- | --- | --- |
| `not_newer` | Gain unknown: this person's second data time isn't later than the first. | Ganho desconhecido: o horário dos dados desta pessoa na segunda leitura não é posterior ao da primeira. | Gain inconnu : pour cette personne, l'heure des données du second relevé n'est pas postérieure à celle du premier. |
| `times_apart` | No places or total: the alliances' data is from different times. | Sem posições nem total: os dados das alianças são de horários diferentes. | Ni places ni total : les données des alliances ne datent pas de la même heure. |
| `overlap` | No places or total: the alliances' data doesn't cover enough of the same time. | Sem posições nem total: os dados das alianças não cobrem uma parte suficiente do mesmo período. | Ni places ni total : les données des alliances ne couvrent pas une part suffisante de la même période. |
| own list, `both_lists` | Places include only members in this alliance at both readings. | As posições incluem só quem estava nesta aliança nas duas leituras. | Les places ne comptent que les membres présents dans cette alliance aux deux relevés. |
| no finished End | This page doesn't have an End reading yet. These figures aren't final. Newest reading: {time} ST. | Esta página ainda não tem a leitura do Fim. Estes números não são finais. Leitura mais recente: {time} ST. | Cette page n'a pas encore le relevé de la Fin. Ces chiffres ne sont pas définitifs. Dernier relevé : {time} ST. |
| no End, no sample | This page doesn't have an End reading yet, so there are no figures. | Esta página ainda não tem a leitura do Fim, então não há números. | Cette page n'a pas encore le relevé de la Fin, donc il n'y a pas de chiffres. |

The prefixes of `times_apart` and `overlap`, and all of `not_newer`, are decision 21's text. The rest of the PT-BR and FR `overlap` texts are this PR's translation, and still need a review. No code has the `not_newer` text yet, so D tests it. This PR didn't change any page copy.

## Deviations

**The three gaps from the last round, settled by decision 21:**

- **Own-list order:** as built. First come the people compared: those with places, then those with unknown gains. Next come the rest of the To list, then people only in the From list, who are shown only to say who left. The last two groups have no places.
- **Nothing to compare:** an End with nothing usable can pass as `nothing_usable`. If only the Start is missing, the ranges that exist are compared. If usable rows list nobody, it isn't proven until the cause is known.
- **Matchup totals:** the rule is in Next, for D. The check's `hidden.matchup` already uses the whole event list on Start → End.

**Choices in decision 21's work:**

- **`nothing_usable` is strict.** Two rare cases aren't proven. One is an unusable End between two windows (`w1-end`), because the reader returns an answer with no figures instead of null. The other is an End with planned ranges between empty samples when nobody can be compared.
- **`events_on` is an extra count.** Decision 21 says the proof isn't ready while an event is running. Between two windows, only this count shows that.
- **A crash stops the version too.** A `started` row can't show that its check took under 90 s.
- **An End with no usable row** is never the End in the cache (2.6), so it gets no entry under the End's key.

**Other choices:**

- The "newest started window" is the newest one with a finished reading.
- A `failed` reading is finished, and its usable rows count. A fresh row with no `source_updated_at` isn't usable. The collector never stores one.
- `missing` is sorted by id. Names and tags use a fixed English collator. Labels come from the To row, then the From row, then the event's newest usable row, then `alliances`.
- `from` and `to` list each alliance once. In every status, `to` also includes an alliance whose To row was removed because its data isn't newer. (Decision 21 confirms this.)
- In `nearby`, the reader gives every alliance's time, but only loads the members it needs. `history` has every other listing of someone who is listed twice.

## Verified

### After merging `dev` (`40568de6`, with #955, #957, #959, #970, #984 and #987)

- **Merge:** one text conflict, the dependency line in `docs/ARCHITECTURE.md`; both edges are kept. `dev` changed none of the new kills files or anything they read except `lib/schema.ts` (one comment), `lib/db.ts` and the query errors of #984. `QueryError` keeps code 57014, so a statement timeout is still `timeout`. The calculation didn't change, so the 24,000 generated histories weren't run again.
- **#957 against this rule,** in a scratch test (not committed) on 400 invented events with two windows each, every same-window range of both readers: the 1,685 members that `eventKills` counts have the same gain in `killsRange`, with 0 differences. Members with no value (`never`, `unknown`) are "Not counted" in #957 and have no gain here. Neither reader counts the time between windows. `eventKills` gives no Start → End across windows (400 of 400), and the 27 cross-window gains of #957 that could be checked equal the sum of the two windows' gains here. Every other difference comes from this rule's own statuses (`two_lists`, `not_read`, `not_newer`, switchers in no alliance total), or from `end`: when the End has no usable row, it is the newest sample here, and in #957 it is the After with no data (17 ranges, not compared).
- **The reviewer's reference, on `f75fbbe8`:** its outputs for the 2,445 saved, 1,500 new and 11 extra cases are byte for byte the same as on `162c11b3`, so the two accepted causes below are still the only differences. Its 4 probes pass, with `ends` added as before.
- **New:** a test that an admin-only End is never taken and uses none of the `ends` (decision 21's `claim-admin-events` gap), and `range_key`: the check now proves the From and To keys of each answer (probe P4 showed that a wrong `from` wasn't found). Removing either rule fails its new test with an assertion. The files were restored and their hashes checked.
- **`pnpm check` on `f75fbbe8`:** passed, 3,148 tests passed and 25 skipped, along with the 117 related tests. The skipped tests are in 4 files that need a setting: OCR (`OCR_TEST=1`), live upstream (`LAP_LIVE_TEST=1`, which spends API quota) and #959's two real-Postgres files, which need a local database.
- **Test notes:** A duration over 10 s on a test that passed isn't a timeout: Vitest's duration includes `beforeEach` and `afterEach` (here `truncateAll` on PGlite, under the 140 s hook limit), but `testTimeout` covers only the body. The two `kills-check` tests that timed out at load average 32 run several full checks on PGlite in one body. That is a load problem, not a bug in the code, but they can fail CI on a busy runner. No limit was changed.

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

- **What that proves:** this PR's agent added the new rules to a copy of the reference code. It is independent proof of the old rules, but not of the new ones. The reviewer's reference, next, covers the new ones.
- **The reviewer's reference, rerun with its files unchanged on `162c11b3`.** After that commit, only two assertions in a test file and this file changed. The three-way comparison covers the pure module, the real reader and the SQL: 2,445 saved cases, 1,500 new ones and 11 extra ones for what `end` means when the End finished with no usable row. The tables can store 2,321, 1,424 and 11 of them. The other 200 can't be stored, and only go through the pure module. **No difference is unexplained, and the totals are the same as the reviewer's at `2d7e4862`.** No difference changes a status, gain, total, place, reason, split, nearby reading or timeline. Every difference has one of two causes that decision 21 settles:

  | Cause | Saved: pure / reader / SQL | New: pure / reader / SQL |
  | --- | --- | --- |
  | `to` also has the alliance of a removed To row | 186 / 180 / 180 | 131 / 127 / 127 |
  | compared unknown gains come before the rest of the To list | 331 / 312 / 319 | 207 / 196 / 201 |

  The 80% rule isn't a cause: the reviewer's reference has it too, and its cases for exactly 80% and just under 80% match on all three sides. The 11 extra cases have no differences.
- **The reviewer's probes,** with only the new required `ends` setting added. The first run, without it, stopped in the setup of P2 and P3, so it proved nothing about them. While the End is being read again, the cache returns null. After that it returns 99, the real gain. The report counts the event with no End: `no_end` is 1 and `off_list` is 1. The End with nothing usable passes as `nothing_usable`. P4 only shows that the new fields are compared, because its saved SQL data doesn't have them.
- **Committed cases:** `lib/kills-reference.jsonl` has 49 cases, 19 named (including C1–C13) and 30 generated (seed 92902).
- **fast-check:** seeds 1729–1737, 1,000 cases each: 7 properties, the timeline, and the packed cache copy. The histories use one true kills line per person. Other tests cover all 8,232 place ranges and 675 null patterns. The tests don't claim to find a wrong value that nothing contradicts.

### Reader, SQL and check

- **100 generated events for each test:** the reader and the pure module (seed 2718), the SQL and the reader (seed 3141), and the timeline SQL against the module (seed 1618). The timeline test covers 7 players in all 6 ranges, with one real `playerEventKills` read per event.
- **On PostgreSQL 18, with two connections, on `c20c5542`:**
  - Each reader returned all old or all new data while another connection saved the End again. With read committed, all 7 changes between selects gave mixed data.
  - The check passed while another connection saved changes. With read committed it gave `not_one_state`.
  - A 150 ms limit stopped the check after 157 ms, as `timeout`. No query was still running, and no setting was left behind.
  - Two ticks running together checked each of the 5 Ends once. Each pair gave one `pass` and one `none`.
- **Report:** on those 5 checks, all 5 Ends were proven in 2.2 s, at a load average of about 3.
- **Existing output:** no existing reader or page changed. The only other production change is the tick's import and call, and the call does nothing while the window is null. The results of `pnpm vitest related --run` and `pnpm check` are in the PR report, because this file is part of that run.

### Rules broken on purpose

All 186 changes ran one at a time on `c20c5542`, without `--bail`: this PR's 89 from before the review, 42 for decision 21 and the reviewer's 55. Every file was restored, and the code's hash didn't change. Only a failed assertion or property counts as caught. A crash or a timeout doesn't. None was inconclusive.

| Changes | Caught | Not caught |
| --- | --- | --- |
| this PR's 89 | 87 | 2 |
| decision 21's 42 | 42 | 0 |
| the reviewer's 55 | 49 | 6 |

- **Two of the reviewer's changes were adapted:** `compare-skips-end`, because that line is now inside a block, and `claim-any-version`, because its text is now in two places. It changes both.
- **Two assertions needed a fix.** In the first full run on `162c11b3`, 8 of this PR's changes and 4 of the reviewer's were inconclusive. The right tests failed, but with a `TypeError` instead of an assertion. After the fix, all 186 ran again.
- **The 8 not caught:**
  - **3 can't change any result.** People who are `not_newer` or `not_read` never get places, because places need a comparable range or a list that leaves them out (2 changes). `end-of-window-sorts-first` doesn't change the order, because sample keys start with a digit and End keys with a letter.
  - **4 can't give a wrong pass.** `check-counts-planned-as-compared` only changes the saved range count of a check that stopped, which can't pass. `verdict-not-proven-hides-mismatch` saves a check that stopped and found a difference as `not_proven` instead of `mismatch`. For `coverage-without-planned-ranges`, a check that doesn't stop always compares every planned range. `coverage-without-members` removes a separate check that decision 21 keeps on purpose. Other checks cover the same case today.
  - **1 has no test:** `claim-admin-events` lets the check take an admin-only End. The reader gives no answer for it, so it can't pass, and the report leaves it out. But it would use one of the `ends`. The code is right. Decision 21 didn't ask for a test, so this is a follow-up.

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
| `killsReadings` | 1 | 5 ms | 32 KB | 6 KB |
| `eventKills`, Start → End | 3 | 74 ms | 190 KB | 260 KB |
| `eventKills`, missing alliances | 3 | 67 ms | 204 KB | 247 KB |
| `killsTotals`, 25 pairs | 3 | 102 ms | 68 KB | 53 KB |
| `playerEventKills` | 4 | 63 ms | 191 KB | 4 KB |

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

**Time of one End's check, with 20 alliances × 100 members and the 120 s limit,** on `c20c5542` and a local PostgreSQL 18 on a Mac with 10 cores. **This isn't Neon, so it doesn't prove how long a check takes there.** It held both of the shared test queues, so no other queued job ran. The delay is added to each message round trip through a local bridge, including the timeout settings, the savepoints, `begin` and `commit`. The load is 20 busy processes that the test starts itself. A check uses 85 statements for 6 ranges and 73 for 5, plus one timeout setting for each statement.

| Added delay | Load | Checks | Time of each check | 1-minute load average at the start |
| --- | --- | --- | --- | --- |
| none | none added | 5 | 4.5–5.3 s | 8.8 |
| 5 ms | none added | 2 | 6.3 and 6.5 s | 6.1 |
| 20 ms | none added | 2 | 11.4 s each | 5.4 |
| 20 ms | 20 busy processes | 3 | 19.2–20.0 s | 11.9, rising to 26.5 by the end |
| 50 ms | none added | 2 | 18.3 and 18.5 s | 26.5, still high from the load that had just stopped |

All 14 checks passed and took under 90 s. At 50 ms, fixed CPU work took 544–565 ms, no slower than in the other runs with no added load. With 20 busy processes, it took 1.2–1.4 s in every measurement but one. That one ran as the load stopped (0.1 s). A 50 ms delay with load, and more than 20 busy processes, weren't tested. V2 measures the real time, starting with one End.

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

**Not tested:** production data; Neon or its pooler; a real Vercel `after()` or a killed function; ticks on different server instances; the operating system's cold cache; a whole page's time; the check's total network traffic; a real connection that stops answering (only tested with fake timers); and a check that overlaps real tick work. No upstream call was made, and no production database or env file was opened. The e2e suite wasn't run.

## Next

**Before V2, in this order:**

1. Done: `dev` was merged once, after #957 (see Verified). A new independent reviewer checks the final commit, and all its CI must pass, including e2e.
2. Check C against the final behaviour of #951 and #959. If a rule, a query or how rows are saved changes, raise `KILLS_CHECK_VERSION` in `lib/kills-check.ts` and `settings(version)` in the report.

**V2, in this order:**

1. Choose a quiet window from Monday to Friday, with no event, daily read or squads queue. Set `KILLS_CHECK_WINDOW` to it with `ends: 1`, and release.
2. Look at the first End's row before you allow the rest. Check its `result`, `reason`, `duration_ms` and counts. If all is well, raise `ends` to the number of public Ends (plus one for each End that was read again after its check) and release again, with the same version. Each tick checks one End.
3. If any End takes over 90 s, stop and decide again. If one times out, fix the cause and raise the version. A timeout or a crash is never a pass, and no other End is checked with that version.
4. When every public End has a row, run `scripts/kills-proof.sql`. Save its result outside the repo and GitHub. If the version or the data changes, repeat V2 and the report.
5. An `overlap_only` count above 0 goes back to the reviewers. The 80% limit stays for now, and the final decision waits for these counts. Never change it just to make more ranges pass.

**D can be released only when all of this is true:**

1. #959 is released, or is in the same release, along with the rest of #951.
2. The report's `ends` equals `proven` and is above 0, and `no_end`, `events_on`, `off_list` and `stopped` are all 0. If an event is still running or its End never ran, the proof isn't ready. An incomplete End can be proven. A difference, a missing check, a check that compared nothing, or a timeout can't. There are no exceptions.
3. The reviewers have decided on every `overlap_only` count above 0.
4. `listGain` is proven with separate SQL on the stored lists of KvK and raid opponents. Save only counts and codes. This PR didn't build that SQL.
5. Everything D must build, below, is built and tested. Released pages are checked against the same SQL, so a wrong figure can be paused.

Old figures that changed don't need an explanation, and V3 no longer compares them (decision 20).

**D must:**

   - Handle every status, every reason and `covers`, with the text above. `times_apart` and `overlap` start with "No places or total:" / "Sem posições nem total:" / "Ni places ni total :". The `both_lists` text goes with every use of `ownMembers`. `not_newer` isn't in `unresolved`, never affects a place, and doesn't suggest a gain of 0.
   - **`to`:** in every status, it can include an alliance whose To row was removed because its data isn't newer. Being in `to` doesn't prove that the alliance has a usable To row.
   - **Own-list order:** "In a range that isn't comparable, show the people compared first: those with places, then those with unknown gains. Next show the rest of the To list, then people only in the From list. The last two groups have no places. People only in the From list are shown only to say who left."
   - **Our side's matchup total:** "Our side's matchup total uses the reasons for Start → End across the event's whole alliance list. If `times_apart` or `overlap` applies, hide the total, even if the alliance that caused it isn't shown."
   - **The opponent's side:** apply the same time rules to its tracker times. If any time is missing, hide that side's total, but keep each alliance's own figure.
   - Hide server and pulse totals when `times_apart` or `overlap` applies, using `serverGain`. Each alliance's own figure still shows, with its times.
   - Use the packed cache and `alliances[].split`, and never send all members just for the split. A null from the cache can be temporary. Never save a result under another key, or show it as another reading. Measure whole pages.
   - Replace #945's rule that an off-list row makes the whole list unknown.
   - **No finished End:** check each window separately, and never use another window's sample. This covers an End that is running, was abandoned or never ran. Never call these figures final. For scheduled events, show `live` until `SNAPSHOT_WINDOW_MIN` after `afterAt`, then the text above. Manual rounds have a null `afterAt`, so show that text with no wait, and never say a reading is due. `endFailed` (finished with no usable row) is a separate case. A late End is Final and shows its tracker times.
   - **Shortcuts:** one that ends at a fixed time uses only that time's sample, never the End. If every usable row in a chosen sample is more than 5 minutes from its slot, the shortcut isn't available. This applies to From and To. If only some rows are late, keep the shortcut and show their times. The End and late samples can still be chosen by key.
   - **Time text:** "End · tracker data {from}–{to} ST". Never show `startedAt`, `finishedAt` or `endReadAt` for kills.
   - **Replace the other uses of run times for kills.** In `readSlices`, `serverPulse` and the fight clock, use each reading's place and its planned time, with tracker times in the details. For kills bands on the officers' map, replace `endAt` (`afterAt` there stays, for might recovery). Use tracker times for the kills in event status and Discord's End message and image. Use tracker times for lengths and labels in Last hour, Last 2 hours, "12:00 → End", event comparison and player steps. On #945's Kills by time and player pages, replace `endReadAt`.
   - Test an End that never ran, one that was abandoned, a late End, and a delayed first run at each step (#959).
   - Keep each old function until nothing uses it, then remove it. Add the pause, update the older decisions, glossary and copy, and delete `lib/queries/kills-callers.test.ts`.
   - Describe the new rule in the patch notes, without listing or explaining old figures.

**E, #936 and PR G:**

1. **E and #936:** use the same statuses, reasons, own-list text and tracker times. In Discord, `{time}` can be a clock time, or Start or End with its time. Each language has its own words for each. PT-BR uses "às 12:15", "na leitura do Início (10:30)" and "na leitura do Fim (16:15)". "Início" and "Fim" never come straight after "às". Use "à 01:15" for 01:00–01:59. Keep player IDs and "now {name}". If a name changes after the answer, the answer has changed, so posting shows the new one instead.
2. **PR G** removes the three check files (`kills-check.ts`, `kills-check-run.ts` and `kills-compare.ts`), the three SQL files, `lib/repo/kills-checks.ts`, `scripts/kills-proof.sql`, `windowTimelines`, and their tests. It also removes their lines in the tick route, `lib/repo/run-logs.ts` and `docs/ARCHITECTURE.md`. It keeps the rest of the reader.

What was missing from the task prompt? Digests could be guessed. The spec didn't cover people whose two rows come from different alliances, how much time alliances must share, or data for the split. It also didn't say how to count hidden matchup totals, or whether an End with no data to compare can be proven.

PR: (added by the orchestrator)

**Note 2026-12-01 (feat/929-d173-switch-on):** the release conditions above are built in docs/handoff/feat-929-d173-switch-on.md. `KILLS_CHECK_WINDOW` is null again; PR G is still after the first live event.
