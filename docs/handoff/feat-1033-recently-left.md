# feat/1033-recently-left (2026-12-01)

Issue #1033: the desk's Recruit page lists players who recently left an alliance we read and are not seen in
any alliance we read since.

## Built

- **Section "Recently left their alliance"** (`app/(private)/_ui/RecruitLeft.tsx`) on `/w/[slug]/recruit`, shown
  when nothing is looked up. The lead says: "Left an alliance we read in the last 14 days and not seen in any
  alliance we read since. They may be in one we don’t read." Under it: "Checked against our daily updates up to
  {time} ST." One card per player, newest leave first:
  - the name, which opens the recruit check for that player (`?q={uid}`);
  - "Left {tag} · gone from its list at {time} ST (tracker time)": the tracker time of that alliance's first
    daily roster without them;
  - "Might when last listed: 15.5M", or "not known";
  - "Kills gained in the KvK of {date}: +12.3K", "not known, {reason}" (the recruit check's reasons), or "not in
    that KvK’s readings. We may not have read their alliance then." A 0 adds the recruit check's line that 0 is
    not absence.
  - With nobody to list: "Nobody left an alliance we read in the last 14 days without being seen in one again."
- **Who is listed** (`lib/queries/recently-left.ts`, one select). Every usable daily roster of the last
  `LEFT_DAYS` = 14 server days. Each alliance's leaves come from `movesIn`, the joins-and-leaves diff of the
  public alliance page (#823). A leave is kept when that day places the player in no other read alliance and no
  later usable roster lists their uid. Fields read: day, union id, tag, tracker time, uids, member names, might
  (as text, so a null might stays null). No `raw_json`.
- **Reuse.** `allianceMoves` (lib/queries/alliance-moves.ts) is split into a pure `movesIn(rows, unionId)` and
  its query, with `usableBetween(since, today)` for the window. The public tab's behaviour is unchanged (its tests
  pass unchanged).
- **Kills gained** (`lib/private/recruit-left.ts`). One D173 result, Start to End, of the newest KvK whose End was
  taken: `endedScheduledEvents` (3 newest) filtered by `isKvkEvent`, read through `killsReader` as the debrief's
  Last KvKs. Every row's figure is that result's member. The reason for an unknown is `whyOf` from
  lib/private/recruit-events.ts, now exported. Under `kills-gained-paused` nothing is read and every row says
  "not known, paused".
- **Copy:** 11 desk keys (`recruit.left*`) in EN, PT-BR, FR and RU, stamped with `i18n:stamp`.
- **Tests:** `lib/private/recruit-left.test.ts`, 7 tests on invented data (PGlite): the row and its D173 figure
  (checked against `eventKills`), 0 kept as 0; seen again dropped (moved the same day, seen later, back in the
  same alliance); unknown might and kills as null with a reason; newest KvK, never an Origin of the Curse; paused
  reads nothing; no "free" or "available" in the copy; no private roster field in the answer.

## Decisions

- **14 days.** The issue's production check looked at re-appearance within 2 weeks.
- **One KvK, the newest.** The issue says "kills gained in recent KvKs". One figure per row keeps the card short
  at 360 px, and the recruit check behind each name shows the last 6 events. The KvK, not any scheduled event,
  because the question is about fighting.
- **A section on the Recruit page with nothing looked up**, not a separate tab: no new navigation, and the
  search stays at the top.
- **One leave time.** The panel asked for only the first tracker time without them; the last time with them
  made the line wrap to three lines.
- **Order:** leave day, then tracker time, then name. Never might or kills.

## Deviations

- The task asked to sanity-check production's counts (274 departures in 16 days, 16% seen again). COMMON.md
  forbids connecting to production, so I did not run it. A counts-only query for the orchestrator (read-only,
  same rule as the code, approximate on the server day):

  ```sql
  with r as (
    select read_day, union_id, member_uids from daily_rosters
    where is_fresh and error is null and member_count > 0 and read_day >= current_date - 30),
  pairs as (
    select union_id, read_day as day, member_uids as now,
           lag(member_uids) over (partition by union_id order by read_day) as was from r),
  leaves as (
    select p.day, u.uid from pairs p cross join unnest(p.was) u(uid)
    where p.was is not null and not (u.uid = any(p.now)) and p.day >= current_date - 16)
  select count(*) as departures,
         count(*) filter (where exists (
           select 1 from r where r.read_day >= l.day and l.uid = any(r.member_uids))) as seen_since
  from leaves l;
  ```

  `departures - seen_since` is about what the list would show over 16 days.

## Verified

- `pnpm vitest related --run` on the changed files: 204 files, 1 failure: my `recruit.left.checked` said "daily
  reads", which the glossary test forbids. Fixed to "daily updates" in all four languages; the dictionary test
  and the new tests then passed (18 of 18).
- `pnpm check` (heavy.sh) on 2410c795: exit 0. 543 files, 3,724 tests passed; drift clean; i18n 17 public and
  3 desk languages up to date.
- Deliberate breaks, each caught by one test, then restored with the file hash checked:
  - seen-again check removed: 1 failed;
  - unknown might as 0: 1 failed;
  - kills read while paused: 1 failed;
  - Origin of the Curse taken as the KvK: 1 failed;
  - `raw_json` selected and put on a row: 1 failed (privacy test).
- `e2e/isolation.spec.ts`, phone project (heavy.sh, own cluster on 54633, app on 3733): exit 1 for the run only
  because of the throwaway screenshot spec run beside it; isolation itself 37 passed.
- Screenshots at 360 px, light and dark, from a throwaway spec (not committed) on the e2e seed, with
  `recruit_check` switched on for Lantern Keep: `wt/_shots/1033/recruit-left-360-{light,dark}.png`.
- Two earlier screenshot runs failed on the desk header's branding query ("select alliances", once
  "connection"), with no Postgres error in the cluster log. The same page and queries ran fine through the same
  bridge from a script, and the next run passed. I did not find a cause; it did not come back.

## Review

A lean panel (a recruiter and an adversarial privacy reviewer) read the copy, UI and data path. First round:
privacy APPROVE, recruiter CHANGES (4 should-fixes: hedge on "not in its readings", shorter lead, one leave time,
gender-neutral RU). All applied, plus the RU date form ("в KvK от {date}") and PT "em" before a time. Second
round: both APPROVE.

## Open issues

- Players who left **our own** alliance are on the list too (the seed's only row is one). On a Recruit page they
  could be taken for outside prospects (panel, nice-to-have).
- No count line, and no cap: 14 days across every alliance we read can be dozens of cards at 360 px.
- No recruit e2e spec yet (see feat-974's handoff: the leak guard needs to allow public names on
  `/w/[slug]/recruit`).

## Next

- Owner: leave out or label our own alliance's leavers.
- Owner: a neutral count line ("{n} players"), if the list proves long.
- Orchestrator: run the counts query above on production, read-only.

## Note, 2026-12-01: orchestrator panel changes

The orchestrator ran the counts query in Deviations on production (counts only, 14-day window): 318 departures, 123
seen since, so about 195 rows on the list. The panel decided:

1. **Count and first 20.** A neutral count line ("{n} players"; RU "Игроков: {n}" for every number) above the
   list, the first 20 cards, then a native `<details>` with "Show {k} more" (44 px summary, no script). Still
   newest first.
2. **Our own alliance's leavers stay, marked.** `recentlyLeftRows` takes `ownUnionId` (the workspace's
   alliance) and sets `ours` on each row; the leave line reads "Left {tag} (left us) · …". PT "(saiu da nossa
   aliança)", FR "(nous a quittés)", RU "(ушёл(а) от нас)". One test: `keeps our own alliance's leavers, marked
   as ours`.
3. **Recent kills** stay the newest KvK only.

Copy: 4 new desk keys (`recruit.left.count.one`, `.count.other`, `recruit.left.more`, `recruit.left.us`), stamped.
This closes Open issues 1 and 2 above.

Verified:
- `pnpm vitest related --run` on the changed files: exit 0, 145 files, 1,031 tests passed.
- Deliberate break: `ours` always false, 1 failed (the new test); restored, hash checked.
- `pnpm check` (heavy.sh) on 7da94479: exit 0, 543 files, 3,725 tests passed, i18n up to date.
- 360 px light shot refreshed (`wt/_shots/1033/recruit-left-360-light.png`): a fresh build on the e2e seed with
  `recruit_check` on, plus 25 invented leavers of an invented alliance from the throwaway spec, so the shot shows
  "26 players", "(left us)" on the seed's own leaver, 20 cards and "Show 6 more". The dark shot is from before
  this change.

What was missing from the task prompt? Which "recent kills" to show (one KvK, several, or every event), and that
the production sanity check conflicts with COMMON.md's no-production rule.

PR: (added by the orchestrator)
