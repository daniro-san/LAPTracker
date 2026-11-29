# feat/929-kills-calculation: kills gained, calculation and check (#929, PR C)

## Built

No page, image, message or API uses the new figures. The one-off check is switched off.

- **Calculation:** `lib/kills.ts` is the entry point. Its rules are in `lib/kills-rules.ts` and its types in `lib/kills-types.ts`. All three are pure.
- **Reader:** `lib/queries/kills.ts`, with its selects in `lib/queries/kills-rows.ts`. Each answer is one read-only repeatable-read transaction. `cachedEventKills` uses the D143 cache, and nothing calls it yet.
- **Check:** `lib/kills-check.ts`, `lib/kills-compare.ts`, `lib/kills-check-sql.ts` and `lib/repo/kills-checks.ts`. The tick calls `scheduleKillsCheck`. `KILLS_CHECK_WINDOW` is null, which means off. To turn it on, set two UTC instants: `{ from: "…Z", to: "…Z" }`.
- **Proof for V3:** `scripts/kills-proof.sql`. Run the whole file on one connection. It is one read-only transaction with one report query. It holds the check's `KILLS_PLAN_SQL` and `KILLS_CALC_SQL` word for word, and `lib/kills-proof.test.ts` fails if they differ. Its first comment says what blocks D.
- **Guard:** `lib/queries/kills-callers.test.ts` fails if production code loads the new modules, except for the check's call in the tick. D deletes this one file.
- **Docs:** D173 and its README entry, and one dependency line in `docs/ARCHITECTURE.md`.

### Interface for D, E, #949 and #936

Import everything from `lib/kills.ts`. Changes from section 3.1:

| Change | Why |
| --- | --- |
| `GainStatus` has `not_newer` | orchestrator's rule, see Decisions |
| `KillsRow.totalKills: number \| null` | the stored total that `splitOf` checks |
| `KillsAlliance.split: KillsSplit` | the split comes from the same rows and state as the gain |
| `completeKeys(expected, readings)` | the pure module decides which readings are complete |
| `KillsListing` and `KillsInput` are named, exported types | needed by the reader |

Section 3.1 left these types undefined:

- `KillsSplit = { gained, joined, joinedKills, left, leftKills, other } | null`. Null hides the split: a stored total is null or isn't the members' sum, a uid is repeated in a list, or the four amounts don't add up.
- `PlayerPoint = KillsListing & { window, inRange }`. Pass the whole window's points. A point outside the range can contradict a value but can't start or end a step.
- `PlayerStep = { window, from, to, fromAt, toAt, minutes, gain, switched, largest }`.

The other signatures are as in 3.1: `killsBetween`, `placesOf`, `ownMembers`, `topOf`, `splitOf`, `listGain` and `playerSteps`. `killsBetween` throws a `RangeError` if the readings are in different windows or From isn't first.

Reader:

| Function | Returns |
| --- | --- |
| `killsReadings(db, eventId)` | `{ expected, readings, complete, end, endFailed, unfinished }`, or null if the event isn't public |
| `eventKills(db, eventId, from, to)` | `KillsResult`, or null if the range isn't valid |
| `killsTotals(db, eventId, pairs)` | one `KillsTotals` or null per pair, with alliances by id; null if the event isn't public |
| `playerEventKills(db, eventId, uid, { from, to })` | the range's facts, `member` and `steps`, or null |
| `cachedEventKills(cache, load, eventId, from, to)` | `eventKills` from the cache; a bad key makes no entry |

The key `end` resolves to a stored key, as 2.6 says, and `result.to` is that stored key. A page that only needs the split must use `alliances[].split` and must not send `members` to the browser. There is no separate select for the split. It adds one stored total per row and 1.7 KB to the result for 20 alliances.

## Decisions

The orchestrator made these on 2026-11-28. They replace parts of the spec. The shared spec file was not changed.

1. **No digests.** An unkeyed SHA-256 of a small set can be guessed. With invented data, it gave back a gain of 734,512 in 11 s, and one of 58,211 in 0.5 s when the uid was known. The check compares the reader and the SQL in memory, in one database state, and stores only counts and fixed codes. This replaces these parts of 7.2: V2's two digests per range, its **Digest text** bullet, and V3's "digests and anonymous totals" and "All digests match". V3 now needs a full `pass` row for every End instead.
2. **Nearby readings** skip a To row that has no newer data and use the next real one. If there is none, no range is shown. The review's reference code stops at the first row and gives no figure. Both cases have tests.
3. **Player timeline:** a step can't start or end at a reading that lists the player more than once. Those values still count as conflicts.
4. **The split** comes from the same reader and database state as the gain.
5. **`not_newer`:** the person is listed once at each reading, both values are known and clean, and their To time isn't after their From time. The gain is null and unresolved. It comes after `fell` and before `switched`. The spec's rule gave −10 for a switcher with 100 at minute 12 and 90 at minute 11, in a range it called comparable.
6. **`most`** covers the period from the earliest to the latest of all the person's listings at both readings. It applies to `two_lists`, `unknown`, `fell` and `not_newer`. Kills never go down, so the true change between any two times in that period is at most the change over the whole period. With correct clean values, that is at most `upper − lower`. No smaller case was found. The result covers that whole period when From and To overlap.
7. **`comparable`** also needs the earliest To time to be after the latest From time. `why` is `times`. Links to comparable readings use this rule too.

`not_newer` text for D and E:

| Language | Text |
| --- | --- |
| EN | No gain: the tracker's newer data isn't later for this person. |
| PT-BR | Sem ganho: os dados mais novos do tracker não são posteriores para esta pessoa. |
| FR | Pas de gain : les données plus récentes du tracker ne sont pas postérieures pour cette personne. |

Exact changes to 8.1's text in D173:

- **Point 2,** after "stored readings": ", and cover the whole period between that member's listings at both readings. When someone's data at the later reading isn't newer than theirs at the earlier one, as can happen when they switch alliance, their gain is unknown (`not_newer`). The orchestrator added the whole-period rule and `not_newer` after the independent review."
- **Point 3,** after "within each reading.": "The earliest data time at the second reading must also be later than the latest one at the first; the orchestrator added this rule after the independent review."
- **Point 8:** "It saves only counts, fixed codes and digests" became "It compares the results in memory and saves only counts and fixed codes".

### What the check stores and its limits

It writes one `kills.check` row in `run_logs` per version and End finished time. The row holds: `version`, `end_finished_at`, `result`, `reason`, `ranges_planned`, `ranges`, `alliances`, `members`, `totals`, `statements`, `values`, `result_bytes`, `duration_ms`, `statuses` (a count per status) and `mismatches` (a count per fixed code). Each row is one event window. The number of events is counted from the rows.

- **Result:** `pass`, `mismatch` or `not_proven`. A pass needs every planned range compared, with no difference.
- **Reasons:** `started`, `timeout`, `too_many_statements`, `too_many_values`, `too_many_ranges`, `too_large`, `sql_failed`, `reader_failed`, `not_one_state`, `no_range`, `nothing_compared`, `incomplete_coverage` and `bad_gain`. `bad_gain` means a gain below 0, or a known gain whose To time isn't later, so it can only be a bug.
- **Coverage:** before anything is compared, the SQL plans the ranges: Start → End, Start → 12:00, 12:00 → 14:00, 12:00 → End, one with a missing alliance, one step between samples, and another with a different missing alliance or a null. It leaves out ranges that don't exist and repeats, so there are at most 7. Start → End is required.
- **Claim:** a short transaction takes the advisory lock, checks again and stores the row as `started`. The check keeps only that row. A crash leaves `started`, and that End is not tried again for the same version. Another End waits at least 5 minutes after a `started` row, so two checks don't run together. If the row is gone at the end, nothing is stored.
- **When:** in its own `after` with one connection, only on a tick that opened the database. It doesn't start during a scheduled event window, or while a stored event is on or within 5 minutes of starting. A reading that started within `SNAPSHOT_WINDOW_MIN` (45 minutes by default) and is still running also blocks it. These times are checked only before it starts.
- **Limits:** 30 s (each statement gets only the time left), 70 statements, 120,000 stored values, 8 ranges and a 1 MB result. The values and result limits bound memory. There is no separate memory limit. `enable_nestloop` is off only inside the transaction. The statement count leaves out the timeout settings and savepoints.

## Deviations

Choices where the spec wasn't enough:

- **"Newest started window" (2.6)** means the newest window with any finished reading.
- **`failed` readings** count as finished, and their usable rows count. A fresh row with no `source_updated_at` isn't usable. The collector never stores one.
- **Full rows in `nearby` (3.1):** the reader gives every alliance's row with its time, but reads members only for figures it needs. `killsBetween` uses only times for the links, and `history` has every other listing of someone listed twice.
- **`missing`** is sorted by id. If several reasons apply, `why` uses this order: `no_alliances`, `not_read`, `times`.
- **Names and tags** are sorted with a fixed English collator.
- **Labels** come from the To row, then the From row, then the event's newest usable row, then `alliances`.
- **`ownMembers`** also returns members who are only in that alliance's From list, with no place. This lets D show people who left.
- **`from` and `to`** list each alliance once, even if it lists the member twice.
- **Unresolved gains with known clean values** are still limited by those values, as 2.3 says.

Other cases where a person's two rows come from different alliances. The spec's rule was kept, and each needs a check before D:

- **`ownMembers` places can compare different lengths of time.** For example, BLUE is read at 12:00 and 14:00. Gil was in RED at 10:00 and is in BLUE at 14:00. Gil's 4-hour gain and Ana's 2-hour gain get exact places in BLUE's list. This happens only if the whole range isn't comparable. In a comparable range, two people's periods can differ by at most 10 minutes.
- **A stale To row is removed before looking for people listed twice.** Someone in both that row and another alliance's row isn't `two_lists`. The player timeline still treats that reading as a double listing and skips it.
- **A step between two alliances uses each person's own times.** If a To row has the same time as its own From row but lists different members, the event can say `not_read` while the timeline shows a step. The tracker would have to send different members with the same time.

The check doesn't compare the order of rows, names, tags, `unfinished`, the cache, `ownMembers`, `topOf`, `listGain` or player steps in production. It does compare nearby figures and links. It also checks `killsTotals` for one pair at a time, not many pairs at once. Tests cover the remaining calculations and reader results.

## Verified

### Calculation

- **Section 6:** every example that applies to C has a test. The rest are in D's areas (live labels, links and pages).
- **Reference code:** 24,000 generated histories (seed 92901, Python `random`). Half have uneven, late or contradicted rows. The other half have readings 2–4 minutes apart, with one true line per person. Results:
  - All 24,000 match the reference code with the three new rules added.
  - 21,839 also match the original. The other 2,161 differ only because of the new rules: overlap 1,428; `not_newer` + overlap 514; `not_newer` 110; period + overlap 73; all three 20; period 14; `not_newer` + period 2. None is unexplained.
  - The three rules were added to a copy of the reference code by the same agent that wrote the module, so that copy isn't an independent check of those rules.
  - The first comparison found a real bug in this module: an alliance's place used its known gain instead of `most`. It was fixed to follow 2.4.
- **Committed cases:** `lib/kills-reference.jsonl` has 49: 19 named cases (every C1–C13 case and the switcher example) and 30 generated ones (seed 92902). The expected results come from the amended reference. The test needs no Python.
- **fast-check:** 7 properties with 1,000 cases each, seeds 1729–1735. Seed 1730 counts only worlds where another stored value contradicts the wrong value. True changes come from each player's true line, not from To − From. The tests cover exact known gains, limits, totals, places for the server and each alliance, array order, JSON, `comparable`, splits and griefing. Two small sets cover every case: 8,232 place ranges and 675 null patterns. A wrong value that nothing contradicts is not claimed to pass.

### Reader

- **PGlite:** 100 generated events (seed 2718), with every From/To pair (6 per event). `eventKills` matches the pure module, and `killsTotals` matches it for all six pairs in one call. `playerEventKills` is compared for two uids on the last pair. Each event also has failed, stale, running and unexpected rows with wrong values, a `failed` reading with usable rows, and a second window. Generated values are always true, so `fell` has its own test instead.
- **Real Postgres 18 with two connections:** a writer deleted and saved the whole End again before each select. `eventKills`, `killsTotals` and `playerEventKills` each returned all old or all new data at every point, splits included. The same test with read committed mixed old and new data in all 7 cases where the change landed between two selects. CI has one connection, so it checks that each select runs in one read-only repeatable-read transaction.
- **Cost:** Postgres 18 on a busy computer (load 20–38), 5 events, each with 20 alliances × 100 members, a Start, 24 samples and an End. `raw_json` was about 30 KB per row.

| Read | Selects | Data from the database | Result |
| --- | --- | --- | --- |
| `killsReadings` | 1 | 32 KB | 6 KB |
| `eventKills`, Start → End | 3 (4 with `killsReadings` on a cache miss) | 190 KB | 260 KB |
| `eventKills`, 4 alliances missing | 3 | 204 KB | 247 KB |
| `killsTotals`, 25 pairs | 3 | 68 KB | 52 KB |
| `playerEventKills` | 4 | 191 KB | 4 KB |

  A cache hit uses no selects. Byte counts are the size of the rows as JSON, not network traffic. The 260 KB result is slightly over the 250 KB target but below the 1 MB stop. Adding `split` accounts for 1.7 KB.

  Server time for Start → End right after a Postgres restart was about 84 ms: index 1 ms, members 20 ms and history 63 ms, which scans 52,000 values. With warm buffers, members took about 2 ms. The history select used 915 shared buffers (5 read from disk) after the restart, though earlier queries had already warmed some of them. The operating system's file cache was not cleared. Member and alliance rows used their indexes. `events`, `snapshots` and `alliances` were small enough to be read in full. The calculation takes 11–31 ms of CPU.

  Time for the whole call varied with the computer's load. In the first run, the medians were 484 ms for `eventKills` and 306 ms for today's `progressRows`. After the restart, `eventKills` took a median of 624 ms. These times don't show that D meets its limit of twice the old time: D must measure the whole page. On the seed, all 25 adjacent pairs × 20 alliances had the same totals and full results.

### Check and proof

- **SQL and reader:** they match on every planned range of 100 generated events (seed 3141), on an event with the statuses listed in the test, and on the overlap and switcher example. The first run found that the SQL ignored 2.6 when an End has no usable rows. That was fixed.
- **Changes on one side only:** 29 cases cover values, limits, statuses, uids, alliances, members, missing and repeated rows, places, times, totals, splits, nearby figures and links. Each gives its code, with no player data. Two more change the reader's rows inside the real check, and each gives `mismatch`.
- **Failures:** tests cover a failed query on each side, a wrapped server timeout, a crash, two ticks at once, a missing row, a wrong isolation level, a changed state, no data, no Start → End, and each limit.
- **Real Postgres 18 through the Neon driver:**
  - Two ticks on two connections checked all 5 Ends once each. Each pair gave one `pass` and one `none`.
  - A writer committed changes during the check, and it still passed. The same run with read committed gave `not_proven` (`not_one_state`).
  - With a 150 ms limit, it stopped after 159 ms as `timeout`. No statement kept running, and no setting stayed on the connection.
- **Cost of the check:** each End took 1.4–2.1 s in two runs. In another, right after a Postgres restart on the busy computer, the first two took 10.7 s and 11.2 s. Before the SQL was changed, 3 of 5 Ends reached the 30 s limit. A final run used 40–47 statements per End. The Node test process used up to 248 MB in total, not only for the check. The SQL's answer for one range is 135 KB. With the reader's rows and `killsTotals`, the check reads about 2.3 MB per End. That is an estimate from measured parts, not one full measurement.
- **The proof's old figures** match today's readers for a one-window and a two-window event: `total`, `turnout`, `share`, `movers`, `range`, `live`, `live_turnout` and `step`. `matchup` is compared with `memberChange` for one window, not with the full matchup reader. The unit tests cover every cause they expect. `live` and `step` are checked where a figure changed.
- **The proof on the seed:** 7,792 old figures over 9 rules, 4,790 changed, none unexplained and all amounts added up. It took 45 s, and later 85 s, for 5 events. The file has a 5-minute limit and says how to run one event at a time. The seed has no `total_power`, so `total` had no old figures there. The PGlite tests cover it.

### Rules broken on purpose

55 changes were made one at a time, and each one now fails a test. Each file was restored, and the working tree was clean after the first full run. In that run, 50 were caught. Removing the overlap rule from the SQL was not, so a test was added. Vitest's `--bail` stopped 4 runs before naming a failed test. All 5 were caught when run again without it.

| Area | Broken rules |
| --- | --- |
| Values | a null counts as 0; a conflict is used; only a later fall is a conflict; two values at one time don't conflict; a double listing counts; never sent is unknown |
| Totals | a switcher counts; the rows found replace the expected list; a range crosses windows |
| Times | 6 minutes instead of 5; an exclusive limit; a To row with the same data counts |
| Places | an unknown gain is ignored; `not_read` doesn't widen a place; ties ranked one by one; a tied group is cut; a newcomer is left out of their alliance's places |
| New rules, module | no `not_newer`; equal times count as newer; `most` uses only the first and last listings; overlap is allowed; touching times are allowed |
| Limits | conflicting values are used; no upper value means 0 |
| Nearby and links | a reading with no newer data is used; other lists are ignored; links aren't checked |
| Timeline and split | a step at a double listing; only values in the range can conflict; data that isn't newer; a step crosses windows; the stored total is ignored; a repeated uid is allowed |
| Reader | running, failed or stale rows; history without falls, nulls or double listings; unusual members counted in SQL; read committed; the wrong `end`; an event that isn't public |
| Check | `pass` after a mismatch; less coverage; two states; another try after a crash; running during a reading; on by default |
| SQL, proof and callers | a switcher counts; no `not_newer`; the old `most` period; no overlap rule; the proof's text differs; a page imports the reader |

Three other planned changes were not run: using running rows only in code, removing only the SQL's expected-list filter, and mixing windows in the history select. Other code should give the same answers for the first two. The first is covered by the combined "running" change. The third wasn't tested.

### Existing output

No existing reader or page changed. Apart from docs and comments, the only change to existing code is the tick's import and call, and the call does nothing while the window is null. `kills-callers.test.ts` searches `app`, `lib`, `config`, `scripts` and `e2e` for other callers.

- `pnpm vitest related --run` with the changed source files: 52 files and 435 tests passed. This was before the test merge with #954.
- `pnpm check`: the result is in the PR report, because this file is part of that run.

## Open issues

- **#954 must be handled before C merges.** Test merge of `efe2a67e` with `origin/fix/954-window-gap` (`bb5b801a`), in a separate exported folder with its own install:
  - There were no text conflicts (merged tree `406a4e1e`), and TypeScript passed.
  - The kills, window-gap, live, turnout and tick tests gave 243 passes and 2 failures. Both failures are in `lib/kills-proof.test.ts`, for the two-window event: `live` (the proof gives 113; #954's per-window value is 3) and `live_turnout` (113 and 75). `progressRows.gained` covers one window. The page's figure adds the windows, so the new `live` test must compare with `standings`, not with that 3.
  - All one-window tests passed, and so did `total`, `turnout`, `share`, `matchup`, `movers`, `range` and `step`. #954 doesn't change the proof's other old figures. Its Movers change affects only the percentage. C's proof has no old rule for the `*` split or the player timeline. `step` already stays inside a window.
  - The proof wasn't changed, because #954 can still change in review.
- **#951:** #955, its first part, is in `dev` and merges cleanly. It writes an event's list once, which is what C needs. Still needed: a reader must see the old End until its new data is ready, and re-runs must not leave mixed rows. Until then, a running End isn't a reading, so `end` can become a sample. If rows can change without changing the End's finished time, the check won't run again on its own. Raise `KILLS_CHECK_VERSION` in both `lib/kills-check.ts` and the proof, then run V2 and V3 again. Do this after any change to how rows are saved.
- **Ends that can't pass:** a public End with no usable Start, no member or no expected list gives `not_proven`, which also blocks V3. This wasn't checked on production data. If one exists, the reviewers must decide what to do. Don't skip it.
- **Uneven periods in one alliance's list** (see Deviations) need a decision before D.
- **The old player timeline** isn't an old rule in the proof. Neither are Kills by time ranges other than Start → End, or the order of the alliance page's member list. Section 7.2 asks for Start → End figures and live figures at each sample. If D needs these too, decide before V3.
- **`times` (5.1 and 5.2)** says the alliances' data is from different times. It can now also mean that the two readings overlap, so D and E need wording that is true for both.

**Not tested:** production data; Neon or its pooler; a real Vercel `after()` or a killed function; a network that stops answering during the check; several ticks on different server instances; the operating system's cold cache; a whole page's time; and one complete measurement of the check's network traffic. No upstream call was made, and no production database or env file was opened. The e2e suite wasn't run.

## Next

1. **After #954 is in `dev`,** merge `dev` once and update only the proof:
   - Write the SQL from D160, not from #954's helpers. `live` adds each earlier window's After − Before to the current window's figure so far. Each window uses its own first reading of each member. A finished After between windows is also a live reading, so compare it too. If a Before or After needed for the sum is missing, the old rule shows no figure.
   - `live_turnout` takes out what changed between windows, as `turnout` does, and can also use that After.
   - Each comparison must include all the new window ranges it replaces. Keep `windows` as a cause, with the amounts adding up exactly.
   - Compare the SQL with `standings` and `memberTurnoutSoFar` for each moment of a two-window event: window 1's samples, its After, between windows, window 2's Before, its samples and its End. Use #954's test cases and new ones.
   - Run the proof on the one-window seed and compare every row with the result from before the change. They must be the same.
   - Check every #954 view again, then run the related tests and `pnpm check`. Update the old figures, causes and results here.
2. Check C against the rest of #951 before releasing it. Run the check again if saved rows changed. Choose `KILLS_CHECK_WINDOW` outside events, for enough ticks to check one End on each.
3. After the release, wait until every public End has its row, then run `scripts/kills-proof.sql`. Save its result outside the repo and GitHub.
4. **D must:**
   - Handle `not_newer` everywhere, with its text and the neutral switch mark. Its unresolved counts already include it. The map puts it in the Unknown band.
   - Use `alliances[].split`, and don't send all members for the split.
   - Move every reader, add the pause and measure the whole page.
   - Update the older decisions, glossary, copy and patch notes.
   - Delete `lib/queries/kills-callers.test.ts` and the old calculations.
5. E and #936 must also handle `not_newer`. PR G deletes the check, its SQL, comparison, repository module, proof and tests, and their lines in the tick route, `lib/repo/run-logs.ts` and `docs/ARCHITECTURE.md`. It keeps the reader.

What was missing from the task prompt? The spec's digests could be guessed. It also didn't cover people whose two rows come from different alliances, data for the split, or #954's changes to the old live rules.

PR: (added by the orchestrator)
