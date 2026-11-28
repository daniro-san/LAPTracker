# Store the full answer of every upstream read (issue 940, D170)

## Built

- Each accepted answer is stored as complete parsed JSON. `trimRaw` and `rawOf` are removed. No upstream call, retry or timeout changed.
- **Samples** store the answer in `alliance_snapshots.raw_json` and keep their arrays. An error row has no answer.
- **Opponents and boards** have new `raw_json` columns on `kvk_reads`, `kvk_suggestions`, `raid_reads` and `raid_opponents`. The new table `ranks_board_reads` holds our server's board answers.
- **Migration `0097_full_upstream_answers`** adds four nullable columns and one table. The version running during a deploy names its own columns, so it ignores them. The newest migration on `origin/dev` was 0096. Open PR 811 adds `0093_plans`, which already clashes with dev's 0093. PR 811 must generate its migration again after this one.
- **`storable` (`lib/raw-json.ts`, called by `readBody`)** replaces a NUL or half of an emoji with U+FFFD. Postgres refuses both in jsonb. A check on PGlite showed that it accepts half of an emoji in a text column, so without this a name that a sample stores today would stop the whole sample.
- **Failed writes:** every write that carries an answer throws only its class and Postgres code (`codeOnly`, `lib/repo/write-failed.ts`, moved from `player-reads.ts`).
- **Reads:** the three `raid_opponents` reads used `select()`, and `readsOf` used `getTableColumns()`. They now leave `raw_json` out.
- **Exports** never include a column named `raw_json`. Every full-answer column has that name.
- **Deletion:** the two raid tables and `player_reads` were already deleted with their workspace. `ranks_board_reads` and the KvK tables are not read for a workspace or on its key, so they stay.

### Audit

| Read | Stored before | What was lost, and where | Now |
| --- | --- | --- | --- |
| Sample | columns and arrays (with `x` and `y`) | the whole answer, in `insertSampleRow` (`rawJson: null`) | `alliance_snapshots.raw_json` |
| Start and End, internal fallback included | parsed JSON, not zod's output | `server_badge_url`, `quota` and `members[].frame_url`, in `trimRaw` | complete, same column |
| Daily roster | same as Start and End | same as Start and End | complete, `daily_rosters.raw_json` |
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

- Board answers have their own table because a re-run, or a daily read that loses the claim, would overwrite or drop an answer kept on `snapshots` or `tracked_sets`. A run stores its board answers after `finishSnapshot`. A failed board write is logged by error class and changes neither a run nor the day's tracked set.
- A 200 answer that fails an identity or source check is not stored (D170).

## Deviations

- `storable` changes characters that Postgres cannot store, so those characters are not kept exactly.
- An accepted answer is not stored when the run has already closed (deadline or a worker's failure, INVARIANT `run.no-row-after-throw`), or when another batch took over a squads claim (`readOne` returns "lost"). A board answer is also lost if the run throws before `finish`, or arrives after it. Storing these would change claim and deadline rules, so they are unchanged.
- Forced re-runs, re-reads of failed or stale rows, and daily retries still replace earlier shared rows, as D170 allows.
- A failed snapshot or daily write now shows the error name `Error`, not Drizzle's class. Its message has the original class and the Postgres code.

## Verified

- The sizes come from PGlite, invented data and the real write functions, with a script that was not committed. Each alliance has 100 members. "Stored" is the average `pg_column_size(raw_json)`. "Per row" is the table's total size divided by its rows, with indexes, TOAST and the other columns included.

| Answer | JSON text before → now | Stored before → now | Per row before → now |
| --- | --- | --- | --- |
| Alliance | 29.8 → 34.2 KB | 8.2 → 8.7 KB | 17.2 → 18.0 KB (both with the answer stored; samples stored none before) |
| Player (40 history rows; now with 100 `alliance_members`) | 8.8 → 42.2 KB | 2.2 → 10.5 KB | 4.2 → 13.6 KB |
| Ranks board (six boards, 99 rows each) | not stored → 115.6 KB | 0 → 35.2 KB | 0 → 40.8 KB |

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
- Before the commit, `pnpm vitest related --run` on the changed TypeScript files gave 2,483 passed, 4 skipped and 0 failed. After the one merge of `origin/dev` (67a8ea1c), `pnpm check` passed on its first run, with the same test totals. Formatting, lint, types, migration drift and translations also passed. No test timed out.
- Earlier, a smaller test run had 3 failures out of 132: a missing import, missing seed data in the new export test, and a D155 test that did not allow the full board to be stored. That test now checks that the full board is stored, and applies the same limits to what `/admin` reads (`suggestionsAt`).

## Open issues

- **Places in player history are lost after 90 days.** D132 says the body's `history[]` rows can have `x` and `y`. `historySchema` and `historyOf` (`lib/sources/v1-player.ts`) drop them, and `player_history` has no columns for them. They are kept only in `player_reads.raw_json`, which `clearOldPlayerRaw` sets to null after `PLAYER_RAW_DAYS` (90). The daily tick calls it. A place is lost when the last stored answer that contains it is cleared. D170 keeps that clean-up, and this PR changes neither it nor the columns. How many real rows have places was not checked. Options, for a new decision:
  1. Keep it as it is. No extra storage.
  2. Add nullable `x` and `y` columns to `player_history`. At D132's 530 new rows a day per 100 members, that is about 4 KB a day, or 0.13 MB a month and 1.5 MB a year per alliance, before row alignment. The first 4,000 rows add about 32 KB.
  3. Option 2, and also copy the places from answers that have not been cleared yet. This makes no upstream call. It adds 8 bytes for each row it fills, but reads every stored answer once inside the database.
  4. Keep the full answers for longer. That is about 33 MB a month per alliance, or about 400 MB a year, mostly repeated `alliance_members`.
- D170 resolved the earlier conflict over `alliance_members` and opponent answers, so both are stored. `alliance_members` adds the most storage. Neon Free allows 1 GB per project, and the Friday check warns above 700 MB. D170 gives 38 MB for the database on 2026-11-28.
- Not checked: production sizes, timings, query plans or data. No production system, upstream API or env file was used.

## Next

- After the release, compare the real `pg_column_size(raw_json)` for each table and the sample run times with the estimates above. This needs the owner's access to the database.
- Decide whether to keep the history places, and whether to keep repeating `alliance_members`. Either change needs a new decision.
- After this merges, generate PR 811's migration again.

What was missing from the task prompt? At first, D170 did not say how it changed D152, D132, D155 and D165. The text at 3d2e93ac does.

PR: (added by the orchestrator)
