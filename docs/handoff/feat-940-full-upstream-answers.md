# Store the full answer of every upstream read (issue 940, D170)

## Built

- Each accepted answer is stored as parsed JSON, less its top-level `quota` block (`withoutQuota`, `lib/raw-json.ts`), which describes the key that made the call. `player_reads` keeps its `quota`, as before. Code that uses the parsed quota did not change. `trimRaw` and `rawOf` are removed. No upstream call, retry or timeout changed.
- **Samples** store the answer in `alliance_snapshots.raw_json` and keep their arrays. An error row has no answer.
- **Opponents and boards** have new `raw_json` columns on `kvk_reads`, `kvk_suggestions`, `raid_reads` and `raid_opponents`. The new table `ranks_board_reads` holds our server's board answers.
- **Migration `0097_full_upstream_answers`** adds four nullable columns and one table. The version running during a deploy names its own columns, so it ignores them. The newest migration on `origin/dev` was 0096. Open PR 811 adds `0093_plans`, which already clashes with dev's 0093. PR 811 must generate its migration again after this one.
- **`storable` (`lib/raw-json.ts`, called by `readBody`)** replaces a NUL or half of an emoji with U+FFFD. Postgres refuses both in jsonb. A check on PGlite showed that it accepts half of an emoji in a text column, so without this a name that a sample stores today would stop the whole sample.
- **Failed writes:** every write that carries an answer throws only its class and Postgres code (`codeOnly`, `lib/repo/write-failed.ts`, moved from `player-reads.ts`), and one true/false flag, `databaseDown`. `databaseDown()` reads the flag, so the tick, the manual retry and the lookup keep the public cache during an outage (D143). The label is `connection` when the database was down and there is no Postgres code. A nested `codeOnly` call keeps the flag but not the inner code; the code has no nested calls today. `lib/data-unavailable.ts` imports nothing, so there is no import cycle. `privately` also drops errors, but no `databaseDown()` check sees what it throws.
- **Ranks boards are stored after the response** (`lib/board-later.ts`). As soon as a board is accepted, `keepBoard` schedules its write with `after`. The answer is not in a run's result, response or log. The write opens its own one-connection Pool. The Pool waits at most 1.5 s for a connection and 2 s for the query, and the whole job ends after 4 s at most, its Pool's close included. Next runs the `after` jobs side by side, but sends the cache clears they request only after every job has ended, so this job must always end. It takes none of the time of squads (180 s from its own start) or posts (120 s from when they are scheduled). Push has no time limit of its own.
- **Reads:** the three `raid_opponents` reads used `select()`, and `readsOf` used `getTableColumns()`. They now leave `raw_json` out.
- **Exports** never include a column named `raw_json`. Every full-answer column has that name. A test also lists every json or jsonb column of the downloaded tables, whatever its name, and fails on one that is not approved. To prove it, a jsonb column named `upstream_copy` was added to `player_reads` and `player_history`. The test failed and named both, and the column was removed.
- **Deletion:** the two raid tables and `player_reads` were already deleted with their workspace. `ranks_board_reads` and the KvK tables are not read for a workspace or on its key, so they stay.

### Audit

| Read | Stored before | What was lost, and where | Now |
| --- | --- | --- | --- |
| Sample | columns and arrays (with `x` and `y`) | the whole answer, in `insertSampleRow` (`rawJson: null`) | `alliance_snapshots.raw_json` |
| Start and End, internal fallback included | parsed JSON, not zod's output | `server_badge_url`, `quota` and `members[].frame_url`, in `trimRaw` | complete except `quota`, same column |
| Daily roster | same as Start and End | same as Start and End | complete except `quota`, `daily_rosters.raw_json` |
| Lookup ("Get today's details") | a daily roster row | same as Start and End | same row |
| Squads, Raid Shield and recruit-check reads (`/v1/players`) | parsed JSON, the fact columns and `player_history` | `alliance_members`, in `rawOf`. `player_history` also drops each row's `x` and `y` (see Open issues) | complete, `player_reads.raw_json`, still cleared after 90 days |
| KvK opponent, Start and End (D152) | totals and arrays | the whole answer, in `dataRow` (`lib/collector-opponent.ts`) | `kvk_reads.raw_json` |
| Raid opponent check (D165) | id, tag and name | the whole answer, in `saveRaidOpponent` | `raid_opponents.raw_json` |
| Raid opponent, Start and End, both sides (D165) | totals and arrays | the whole answer, in `dataOf` (`lib/raid-read.ts`) | `raid_reads.raw_json`. When our side reuses the daily read, the answer is already in `daily_rosters`, so it is not stored twice |
| Ranks board, daily (D133) | `alliance_board` rows | four of the six boards and other fields, in `fetchRanks` | also `ranks_board_reads` |
| Ranks board, Start and End | two numbers per alliance and `board_pulled_at` | the rest, in `fetchRanks` | also `ranks_board_reads` |
| Ranks board, opponent's server (D155) | 15 tags, names and might | the rest, in `fetchRanks` and `suggestionOf` | also `kvk_suggestions.raw_json` |
| `/v1/quota` | numbers | not a data answer (D170) | unchanged |
| Probes for issues 789 and 857 | their log lines | exempt (D170 point 2) | unchanged |

### Checks of `raw_json` and sample reads

- Every Drizzle read of `alliance_snapshots` names its columns. Nothing relies on a sample's `raw_json` being null. Only `eventEndPlaces` reads this table's `raw_json`. It picks `uid`, `x` and `y` in SQL, by the End row's id, so it never reads a sample's. INVARIANT `queries.phases-not-samples` is unchanged.
- All other reads of `raw_json` use `daily_rosters` and pick fields by name in SQL. No code reads `player_reads.raw_json`; the clean-up only sets it to null. `snapshots` still has two `select()` reads, so board answers were not put in that table.
- Open PR 936 reads a sample's places from its arrays, so it works with this change.

## Decisions

- Board answers have their own table because a re-run, or a daily read that loses the claim, would overwrite or drop an answer kept on `snapshots` or `tracked_sets`. A failed or stalled board write is one log line with an error class (`board.write_failed`). After a timeout, the write may still have been stored.
- **How each caller keeps the function alive:** `after` uses the platform's `waitUntil`, up to the route's `maxDuration`.
  - Tick (Start, End, and the daily read with its automatic retry): 300 s. Samples do not read a board. The automatic retry reads one only if no tracked set is stored for the day.
  - Manual Start, End and early End (`POST /api/snapshot`): 120 s. The notification step ends by 115 s after the run's claim, so the 4 s limit normally fits in what is left. The time before the claim, and closing the request's own Pool, also count toward the 120 s. A very late run can therefore be stopped first.
  - Manual daily retry (`POST /api/daily-read/retry`): 120 s. It reads a board only if no tracked set is stored for the day.
  - If a daily read throws after it received the board, the write is already scheduled, and `after` also runs after an error response.
  - The opponent's board is stored in the `kvk_suggestions` row that the `/admin` request already writes. That did not change.
- A 200 answer that fails an identity or source check is not stored (D170).

## Deviations

- `storable` changes characters that Postgres cannot store, so those characters are not kept exactly.
- An accepted answer is not stored when the run has already closed (deadline or a worker's failure, INVARIANT `run.no-row-after-throw`), or when another batch took over a squads claim (`readOne` returns "lost"). Storing these would change claim and deadline rules, so they are unchanged.
- A board answer can still be lost if its write fails or is stopped at 4 s, if the platform stops the function first (a crash, or `maxDuration`), or if the board arrives after the request's `after` jobs have ended. A run or daily read that throws no longer loses it.
- Forced re-runs, re-reads of failed or stale rows, and daily retries still replace earlier shared rows, as D170 allows.
- The error name in logs did not change: `DrizzleQueryError` never sets `name`, so it was already `Error`. PostHog's report of a crashed run (`run.crashed`) no longer has the write error's original message and cause. It has only the table, the class, and the Postgres code or `connection`.
- D170 has two sentences added, with the orchestrator's exact text: one in point 1 (`quota`) and one in point 4 (the flag and label).

## Verified

- The sizes come from PGlite, invented data and the real write functions, with a script that was not committed. Each alliance has 100 members. "Stored" is the average `pg_column_size(raw_json)`. "Per row" is the table's total size divided by its rows, with indexes, TOAST and the other columns included.

| Answer | JSON text before → now | Stored before → now | Per row before → now |
| --- | --- | --- | --- |
| Alliance | 29.8 → 34.2 KB | 8.2 → 8.7 KB | 17.2 → 18.0 KB (both with the answer stored; samples stored none before) |
| Player (40 history rows; now with 100 `alliance_members`) | 8.8 → 42.2 KB | 2.2 → 10.5 KB | 4.2 → 13.6 KB |
| Ranks board (six boards, 99 rows each) | not stored → 115.6 KB | 0 → 35.2 KB | 0 → 40.8 KB |

- The sizes were measured before `quota` was left out, and were not measured again. It is about 50 bytes of JSON in an invented alliance answer, so the rounded monthly estimates do not change. Player answers keep `quota`, and the invented board had none.
- The invented answers are not the exact size of real ones. The task gives about 7.3 KB stored for a real trimmed alliance answer. D132 measured a synthetic player body at 53.7 KB, so a real player row may be larger than 10.5 KB. The recorded board fixture is 127 KB.
- **Estimated extra storage per month,** from the stored sizes. A month is 30 days and 4.3 Saturdays. Row overhead is not included:
  - Samples: about 3.6 to 4.1 MB for 21 to 24 samples of 20 alliances, so 15 to 18 MB if there is an event of that size every Saturday.
  - Start and End (two reads of 20 alliances a week): about 0.1 MB. An event with more windows adds more. Daily rosters (20 alliances): about 0.3 MB. Each lookup adds about 0.5 KB.
  - **Squads, about 105 answers a day per alliance: about 26 MB per alliance** (33 MB in total, up from about 7 MB). With the 90-day clean-up, the answers level off at about 97 MB per alliance, up from about 20 MB. Using the per-row size, that is about 125 MB, up from about 39 MB. Each 100 extra Raid Shield or recruit-check answers add about 0.8 MB (1 MB in total).
  - KvK opponent: at most 30 answers, or 0.26 MB, per KvK (about 1.1 MB with one every Saturday). Suggested tags add about 35 KB per accepted board.
  - Raid opponent: 4 answers a week, or about 0.15 MB per workspace. Each accepted check adds about 9 KB.
  - Our boards: one a day and two per Saturday event, about 1.3 MB. An event with more windows adds more.
- **Extra write time for a 20-alliance sample** (4 at a time, 25 runs each after 5 warm-up rounds): the median went from 8.0 to 23.9 ms, and the slowest from 39.4 to 43.1 ms. `storable` took 4.1 ms more for all 20 answers. PGlite runs in the same process, so **these are not production timings**: Neon's network and disk are not included. The sample deadline (25 s) and call timeout (6 s) did not change. A sample sends about 0.7 MB more JSON to the database. The audited reads never return an answer.
- The new tests cover: a sample's unknown field and unchanged arrays; no answer for a failed read; no part of an answer in `run_logs`; jsonb-safe text; failed writes on all nine write paths; opponent reads that never select `raw_json`; exports; rejected opponent answers; and the boards. The raid seed rows now have full answers, and the existing deletion and export tests use them. Existing tests of public and desk output still pass where the check results below say so.
- First version (`c28c02be`): `pnpm vitest related --run` gave 2,483 passed, 4 skipped and 0 failed. After the one merge of `origin/dev` (67a8ea1c), `pnpm check` passed on its first run with the same test totals.
- Review fixes, new tests: with a board insert and Pool close that never finish, Start, End and an early manual End complete, and so do the daily read and its manual retry. They respond, clear the cache and, where they do so, send messages and store the tracked set before the board's connection opens. Other `after` jobs end while the board write waits, and it stops at its limit. A rejected insert and a daily read or retry that throws are tested too. The four outages are tested through `codeOnly`, nested calls, the tick and the manual retry; an error that is not an outage still clears the cache. `quota` is left out of a sample, a KvK opponent row, a raid row and a daily row read on a workspace's key, and the run and key still get the parsed value.
- Review fixes, checks: a focused run had one failure in 17 tests, because `truncateAll` did not clear `ranks_board_reads`. It does now. The export test also failed once on purpose, before its approved list was filled in. The first `pnpm vitest related --run` had 1 failure in 2,500 tests that ran: a tick test that counts `after` jobs, which now include the board write. Its count and the position of the squads job were updated. The second run gave 2,500 passed, 4 skipped and 0 failed. `pnpm check` then passed on its first run, with the same totals. No test timed out.
- Before these checks, `pnpm install --frozen-lockfile` was run on Node 26.13.0 to repair `node_modules` after a reviewer's accidental pnpm run. It exited 0, and `git status` showed no changed files.
- Earlier, a smaller test run had 3 failures out of 132: a missing import, missing seed data in the new export test, and a D155 test that did not allow the full board to be stored. That test now checks that the full board is stored, and applies the same limits to what `/admin` reads (`suggestionsAt`).

## Open issues

- **Places in player history are lost after 90 days.** D132 says the body's `history[]` rows can have `x` and `y`. `historySchema` and `historyOf` (`lib/sources/v1-player.ts`) drop them, and `player_history` has no columns for them. They are kept only in `player_reads.raw_json`, which `clearOldPlayerRaw` sets to null after `PLAYER_RAW_DAYS` (90). The daily tick calls it. A place is lost when the last stored answer that contains it is cleared. D170 keeps that clean-up, and this PR changes neither it nor the columns. How many real rows have places was not checked. Options, for a new decision:
  1. Keep it as it is. No extra storage.
  2. Add nullable `x` and `y` columns to `player_history`. At D132's 530 new rows a day per 100 members, that is about 4 KB a day, or 0.13 MB a month and 1.5 MB a year per alliance, before row alignment. The first 4,000 rows add about 32 KB.
  3. Option 2, and also copy the places from answers that have not been cleared yet. This makes no upstream call. It adds 8 bytes for each row it fills, but reads every stored answer once inside the database.
  4. Keep the full answers for longer. That is about 33 MB a month per alliance, or about 400 MB a year, mostly repeated `alliance_members`.
- D170 resolved the earlier conflict over `alliance_members` and opponent answers, so both are stored. `alliance_members` adds the most storage. Neon Free allows 1 GB per project, and the Friday check warns above 700 MB. D170 gives 38 MB for the database on 2026-11-28.
- Not checked: production sizes, timings, query plans or data. The `after` tests use a stand-in for Next's queue. How Next runs `after` jobs, and that the driver drops a timed-out connection, come from reading the installed source, not from a stalled Neon connection or a Vercel deployment. The raid opponent check, the lookup and the opponent's board use the same `withoutQuota`, but have no `quota` test of their own. No production system, upstream API or env file was used.
- The `markKey` bug in `lib/raid-read.ts` was there before. It is not changed here and gets its own issue.

## Next

- After the release, compare the real `pg_column_size(raw_json)` for each table and the sample run times with the estimates above. This needs the owner's access to the database.
- Decide whether to keep the history places, and whether to keep repeating `alliance_members`. Either change needs a new decision.
- After this merges, generate PR 811's migration again.

What was missing from the task prompt? At first, D170 did not say how it changed D152, D132, D155 and D165. The text at 3d2e93ac does.

PR: (added by the orchestrator)
