# feat-857-language-probe — one-off language probe, Sun 2026-11-29 15:00–15:15 UTC

Part of #857 (slice 0). The owner authorised about 4 upstream calls (2026-11-28). At 15:00 UTC the owner changes the game language once and back. The probe reads the owner's player at 15:00, 15:05, 15:10 and 15:15 UTC to show when `language` changes in /v1/players.

## Built

- `lib/language-probe.ts`, modelled on `lib/api-probe.ts` (#820):
  - `LANGUAGE_PROBE_SLOTS`: 2026-11-29 15:00, 15:05, 15:10 and 15:15 UTC. `LANGUAGE_PROBE_END`: 15:30 UTC. `languageProbeDue(now)` is true from the first slot until the end. Outside that span nothing runs.
  - Each slot has its own `app_alerts` claim: ids 7, 8, 9 and 10 (in `LANGUAGE_PROBE_SLOTS`), with a 7-day gap. A tick claims every slot whose time has passed, so each slot is read once, on the first tick at or after it.
  - One `fetchPlayer(uid, …, { maxRetries: 0 })` per claimed slot, on LAP_API_KEY, the same key #820 used. It reads the tracker's cached copy (no `fresh`), as the squads read does (D117).
  - Guards, copied from #820: `no_daily`, `squads_busy`, `quota_unknown`, and `quota_low` when `remaining − slots < squadsReserve(…)` (the event reserve included). `no_target` when no uid is found. `deadline` when the `after` budget runs out. A skipped slot still gets its line with `reason`. Its claim is used up, as on #820.
  - Target uid: `PROBE_PLAYER_UID` when it is set. Otherwise, the approved D142 player link (`workspace_users.player_uid`, `player_link = 'approved'`) of the Discord account that `NOTIFY_ADMIN_MENTION` names (a user id, not `role:`), in the workspace of `OWN_ALLIANCE_ID`. No real id is in the repo.
  - Each slot writes one `run_logs` line with code `language.probe` and data `{ slot, at, language, nick_changed, map_updated_at, alliance_updated_at, nick_mac }`. On an error the line is `{ slot, at, error }` (the error's name only). On a skip it is `{ slot, at, reason }`.
  - `nick_changed` compares the nick with the previous probe line. It is `null` on the first read. The nick is never stored. To compare, the line keeps `nick_mac`, an HMAC-SHA256 of the nick keyed with CRON_SECRET. The nick is the body's `nick`, else the newest `history[]` row's `nick`.
- Wiring: `lib/squads-tick.ts` runs `languageProbe` after `apiProbe` in the tick's `after`. `lib/tick-gate.ts` opens the gate while `languageProbeDue` holds, because the 15:15 and 15:22 ticks have no other work.
- `lib/env.ts` and `.env.example`: the optional `PROBE_PLAYER_UID` (digits).
- `lib/language-probe.test.ts`: five PGlite tests.
  - Only the 4 slots of that day, each once. Ticks at 15:00, 15:00:01, 15:07, 15:15 and 15:22 give exactly 4 reads. Ticks on 2026-11-28, on 2026-12-06, before 15:00 and at 15:30 give none.
  - The lines hold `language` and `nick_changed` (null, false, true, false), and never the nick or the uid.
  - `quota_low`.
  - The target comes from the D142 link of `NOTIFY_ADMIN_MENTION`, or the slot is skipped with `no_target`.
  - The gate opens at 15:15 and the tick's batch runs the probe.

## Decisions

- No tick falls between 15:07 and 15:15. The ticks are cron-job.org's :00/:15/:30/:45 and tick.yml's :07/:22/:37/:52. So the 15:10 and 15:15 slots are both read on the 15:15 tick, one right after the other. I read the brief's rule "first tick at or after its time" literally, which keeps the count at 4 calls. In practice the reads come at about 15:00, 15:07, 15:15 and 15:15. If cron-job.org's 15:15 tick does not come, tick.yml's 15:22 tick reads both.
- Two ways to find the target, because I cannot check from here that the owner's Discord account has an approved link in the OGs workspace, or that `NOTIFY_ADMIN_MENTION` holds a user id. The link needs no new setting. The env var is the fallback if the link is not there.
- The nick is compared through an HMAC, not stored. CRON_SECRET is the key because production always has it. An unkeyed hash of a short game name could be brute-forced.
- Alert ids 7–10. Ids 1–6 are taken: retired, tick silence, 726's two probes, 789's probe, and the after-reset check.
- The table and drizzle query are inlined in the probe, like `lib/rehearsal.ts`. No new repo function for code that will be removed.

## Deviations

- The brief asks for the "upstream `updated`" time. The player body has no top-level `updated` field that the code knows of. The line logs `map_updated_at` and `alliance.updated_at` (the latter only when the body has `alliance_members`).
- `nick_mac` is an extra field on each read line. It holds no nick, and the query in Next leaves it out.

## Verified

- `pnpm vitest run lib/language-probe.test.ts`: 5 passed.
- `pnpm vitest related --run` on the five changed code files: 212 files, 1301 tests passed, 1 skipped.
- `pnpm check`: exit 0 (444 files passed, 2 skipped; 2439 tests passed, 4 skipped). The first runs failed on Prettier and on ESLint's no-non-null-assertion rule. Both are fixed.
- I made no upstream call. The tests stub `fetchPlayer`.

## Open issues

- The reads use the tracker's cached copy, which can be up to 60 minutes old (D117). If the tracker does not re-read the player within 15 minutes, `language` may not change in any of the 4 reads. `map_updated_at` on each line shows how old the copy is.
- The 4 probe calls are not subtracted from `squad_reads.quota_remaining`. The next read corrects it.
- If the daily read for the quota day is missing (`no_daily`), the lines cannot be stored (`run_logs.read_day` references `daily_reads`), same as #820.

## Next

- Owner, before the release: either confirm that the account `NOTIFY_ADMIN_MENTION` names (a user id) has an approved "This is me" link in the OGs workspace, or set `PROBE_PLAYER_UID` in Vercel Production to the owner's player uid. Then redeploy.
- After 15:20 UTC on Sun 2026-11-29 (15:30 to be safe), run these read-only queries:

  ```sql
  -- The four slot claims: when each slot was read (no row: never reached).
  select id, alerted_at from app_alerts where id in (7, 8, 9, 10) order by id;

  -- One line per slot.
  select at,
         level,
         data->>'slot'                as slot,
         data->>'at'                  as read_at,
         data->>'language'            as language,
         data->>'nick_changed'        as nick_changed,
         data->>'map_updated_at'      as map_updated_at,
         data->>'alliance_updated_at' as alliance_updated_at,
         data->>'reason'              as reason,
         data->>'error'               as error
  from run_logs
  where code = 'language.probe'
  order by id;
  ```

- Post the result on #857: language per slot, and whether the nick changed. Never post the nick or the uid.
- Removal follow-up (cleanup PR):
  - Delete `lib/language-probe.ts` and `lib/language-probe.test.ts`.
  - In `lib/squads-tick.ts`, remove the `languageProbe` import and its call.
  - In `lib/tick-gate.ts`, remove the `languageProbeDue` import and its line.
  - Remove `PROBE_PLAYER_UID` from `lib/env.ts` and `.env.example`, and from Vercel if it was set.
  - Optionally, `delete from app_alerts where id in (7, 8, 9, 10)`.

What was missing from the task prompt? Whether two slots that share a tick (15:10 and 15:15 on the 15:15 tick) should both be read, or only once, given that no tick falls between them.

PR: (added by the orchestrator)
