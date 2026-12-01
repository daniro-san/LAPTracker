# Spike: home server or another server for kills and might changes (#950)

Owner's idea (2026-11-28): during an event, show whether a member's kills or might change happened on their home server or on another server. Blockers #929 (D173 kills rule) and #941 (D174 side and server) are done. This file is the spike, following the repo's earlier spikes (`docs/handoff/08zz*-spike-*.md`). No product code.

## Built
- This file only. No code, no migration, no upstream call, no `/api/quota`.
- One read-only SQL on production (project flat-dew-50243708, default branch) returning counts only (the query is under "SQL" below).

## Decisions

### 1. What we store that could tell home from away
| Source | Server of a row | Home server | Time per row | Who |
|---|---|---|---|---|
| `player_history` (D132) | `sid` per `history[]` row | none | `t` = the row's `observed_at` | members of an alliance with a workspace that runs the squads read |
| `player_reads` (D132, D170) | `sid` column (the read's copy) | `home_sid` column | `data_at` | same |
| `player_reads.raw_json->history` | `sid`, plus x and y | `home_sid` from the same read | `observed_at` | same, for 90 days (`PLAYER_RAW_DAYS`) |
| alliance reads and 15-minute samples (`member_snapshots`) | none | none | the alliance read's time | every tracked alliance |
| `events.side`, `events.fought_on_server` (D174) | the event's server, set by the owner | ours by definition | the whole event | the event |

- Only the player reads name a server per row, and only alliances with a workspace get them. Today that is **one alliance**, the own alliance (109 members read in the last 45 days).
- The D173 kills figure comes from the alliance samples, which have no server. A split must attach a server from the history rows to the D173 gains. It must not use the history rows' own kills, or it won't add up to the event's figure.
- The desk already joins these: `lib/private/kvk-mud.ts` `historyRows` returns each row's `sid` and the read's `home_sid` (`ServerPlaceRow`), and `shownStepGainers` (`lib/queries/kills-steps.ts`) gives D173's gainers per 15-minute step.

### 2. Production counts (2026-12-01, own alliance, every non-test, non-manual event in the last 40 days, its 240-minute window)
Pairs are consecutive `player_history` rows of one member inside the window, both naming the own alliance (`player_union_id = union_id`). Home is the member's `home_sid` from their reads. Gains are positive kills changes between the two rows of a pair (history kills, not D173).

| Event (side, server) | Class | Members | Pairs | Pairs with a gain | Kills gained | Gap p50 / p90 (min) |
|---|---|---|---|---|---|---|
| 129 (blank) | both rows home | 37 | 46 | 34 | 1,010,378 | 132.9 / 182.2 |
| 263 (blank) | both rows home | 63 | 286 | 163 | 890,990 | 15.1 / 60.0 |
| 263 (blank) | mixed | 1 | 2 | 2 | 3,523 | 5.3 / 6.4 |
| 354 (attack, 324) | both rows away | 49 | 324 | 296 | 940,109 | 6.3 / 7.2 |
| 354 (attack, 324) | both rows home | 37 | 65 | 8 | 66,634 | 24.6 / 53.9 |
| 354 (attack, 324) | mixed (one home, one away) | 50 | 411 | 298 | 739,414 | 3.9 / 10.6 |

Home server profile: 109 of 109 members have exactly one `home_sid` across all their reads in 45 days, and none has a read with a null `home_sid`. No pair had a missing `sid`. No pair showed a kills fall.

### 3. Reliability
- **Home server: reliable.** `home_sid` never changed and was never missing. A transfer would show as a second value, and none did. Use the `home_sid` of the read that carried the row, as `kvk-mud.ts` does.
- **Away server: adds nothing to D174.** Every away pair in event 354 was on server 324, which is the server the owner set (324 of 324 pairs, one away server). In events 129 and 263 no member was away. So "away" during a KvK repeats `fought_on_server`.
- **Per-row server: not reliable enough to place a kill.** In the attack KvK, 411 pairs from 50 members switch between home and away between consecutive rows, with a median gap of 3.9 minutes. These pairs carry 739,414 of the 1,746,157 history kills gained (42%). A city that moved between servers every few minutes is implausible. It is more likely that the rows interleave observations from both servers, so `sid` says which server saw the player, not where the city stood or where the fight was. This is an inference from the counts. The follow-up SQL below checks it (A→B→A runs), and a battle report from the owner would settle it.
- **Time between rows.** During the attack, away rows are 6–7 minutes apart (p50 6.3, p90 7.2), but home rows in the same event are 24.6 minutes apart (p50), and on 2026-11-14 they were more than 2 hours apart. Two home rows 2 hours apart do not prove the member stayed home (the issue's own warning). A step classification would need rows inside the 15-minute step at both ends. The mixed pairs show that even 4 minutes is not enough when rows interleave.
- **Might.** A might change on another server is training, healing, losses or other causes as well as fighting (issue point 4). The same server problem applies. Nothing here makes might better.

### 4. What a figure would look like, and where (if it were built)
Desk only, own alliance, on the KvK debrief beside "Fighting in the mud". Example with invented data:

> **Kills gained by server** (D173, own alliance) · on server 324: 1.2M (41 members) · at home: 0.1M (6) · server not clear: 0.9M (44) · no row in the step: 0.2M (9). The parts add up to the alliance's kills gained, 2.4M.

Rule: each member's D173 gain in a 15-minute step goes to "at home" or "on server N" only if all of their history rows inside that step share one `sid`. Rows on both servers count as "server not clear", and no row counts as "no row in the step". The gain is never split by guessing. With today's data, the "not clear" part would be about as large as the "away" part, and the "away" server is the one D174 already names.

Public pages and Discord: not possible for other alliances (no player reads), and D163 would need an owner decision for the own alliance's. Not proposed.

### 5. DB cost
- On the debrief: **no new query.** `kvkMudView` already reads `historyRows` (with `sid` and `home_sid`) and `stepGainers` (3 selects). `stepGainers` would have to return each member's gain as well as the uid set. That is a type change, not a read.
- Alternative source: `player_history` by its primary key `(union_id, uid, t)`. It is a range scan of about 800 rows per event for one alliance (event 354: 800 pairs). It keeps `sid` after `raw_json` is cleared at 90 days, but drops x and y.
- More coverage would need more player reads. Each is one upstream call per member per day, and only workspace alliances are read (D132). That needs the owner's approval and wouldn't fix the interleaving.

### 6. People (issue point 6)
Not run with personas: the counts already argue against building (lean-tests rule, 2026-11-29). Risk if built: a member shown "at home" during an attack could look like they skipped the fight, when the row may only be the home server's observation. That conflicts with D75.

## Recommendation: don't build now
Reasons:
1. In a KvK, the away server is the one D174 already names, and in a defence everything is home. The split adds little over "Attack on server 324" / "Defence at home".
2. 42% of the attack's history kills sit between rows on different servers a few minutes apart. Per-step attribution would leave a "server not clear" part about as large as the "away" part.
3. A wrong "at home" label risks blaming a member who did fight (D75).

Revisit if the follow-up SQL shows the interleaving is not A→B→A, or if the owner's battle reports show `sid` follows the city. Then build this plan:
- `lib/private/kvk-mud.ts`: from the rows `kvkMudView` already loads, classify each step's gainers into at home, on server N, not clear, or no row (one pure function, one test per class, plus one test that the parts sum to the D173 total).
- `lib/queries/kills-steps.ts`: return each member's gain as well as the uid set.
- Debrief: one line under "Fighting in the mud", EN/PT-BR/FR desk copy, desk only, inside `ph-no-capture`. Needs a D163 amendment (server per member at a step, desk only).

## Deviations
- The task named `docs/spikes/950-home-vs-away.md`. The repo has no `docs/spikes`, and every earlier spike is its handoff file (`docs/handoff/08zzh-spike-event-model.md`, `08zzr-…`, `08zzk-…`). The findings are here, in one file.
- COMMON.md says agents never connect to Neon. This task explicitly allowed one read-only, count-only SQL, so I ran exactly one.
- The counts use history kills, not D173 gains, to classify pairs. Joining D173's per-step gains needs the TypeScript rule (`killsBetween`), not SQL. The D173 version is the build's job.

## Verified
- The production SQL above returned 7 rows (counts only; no names, uids or places left the database).
- `pnpm check` passed (exit 0) through `heavy.sh`. This change is docs only.

## Open issues
- Whether `sid` alternates A→B→A during an attack (follow-up SQL below).
- Whether troops can fight on another server while the city stays home (owner, game fact).
- Events 129 and 263 have no side set (D174: they stay blank), so their "all home" can't be checked against a side.

## Next
- Orchestrator: run the follow-up SQL; if A→B→A runs dominate, close #950 as "don't build" with this file's link; if not, reopen the build plan above.
- Ask the owner for one battle report from the 2026-12-12 KvK to compare with that event's rows (names and coordinates stay out of the repo).

## SQL
Run (2026-12-01): the classification above.

```sql
with ev as (
  select id, event_at_utc as f, event_at_utc + interval '240 minutes' as t, side, fought_on_server
  from events
  where not is_test and not manual and event_at_utc > now() - interval '40 days' and event_at_utc < now()
),
home as (
  select union_id, uid, count(distinct home_sid) as n_home, max(home_sid) as home_sid,
         count(*) filter (where home_sid is null) as null_reads
  from player_reads where read_at > now() - interval '45 days'
  group by 1, 2
),
r as (
  select e.id as ev, e.side, e.fought_on_server as fs, h.union_id, h.uid, h.t, h.sid, h.kills,
         hm.home_sid, hm.n_home,
         lag(h.t) over w as pt, lag(h.sid) over w as psid, lag(h.kills) over w as pk
  from ev e
  join player_history h on h.t >= e.f and h.t < e.t and h.player_union_id = h.union_id
  left join home hm on hm.union_id = h.union_id and hm.uid = h.uid
  window w as (partition by e.id, h.union_id, h.uid order by h.t)
),
p as (
  select *, extract(epoch from t - pt) / 60 as gap, kills - pk as gain,
    case
      when home_sid is null or n_home <> 1 then 'home_unknown'
      when sid is null or psid is null then 'sid_unknown'
      when sid = home_sid and psid = home_sid then 'home'
      when sid <> home_sid and psid <> home_sid and sid = psid then 'away'
      else 'mixed'
    end as cls
  from r where pt is not null
)
select ev, side, fs, union_id, cls,
  count(distinct uid) as members, count(*) as pairs,
  count(*) filter (where gain > 0) as pairs_gain,
  coalesce(sum(gain) filter (where gain > 0), 0) as gain_sum,
  count(*) filter (where gain < 0) as pairs_fall,
  round(percentile_cont(0.5) within group (order by gap)::numeric, 1) as gap_p50,
  round(percentile_cont(0.9) within group (order by gap)::numeric, 1) as gap_p90,
  count(distinct sid) filter (where cls = 'away') as away_servers,
  count(*) filter (where cls = 'away' and sid = fs) as away_on_fought_server
from p group by 1, 2, 3, 4, 5;
```

Follow-up for the orchestrator (counts only): in event 354, how many members' rows go home → away → home (or the reverse) within 15 minutes, against members who switch server once.

```sql
with r as (
  select h.uid, h.t, h.sid,
         lag(h.sid) over w as s1, lead(h.sid) over w as s2,
         extract(epoch from lead(h.t) over w - lag(h.t) over w) / 60 as span
  from events e
  join player_history h on h.t >= e.event_at_utc and h.t < e.event_at_utc + interval '240 minutes'
    and h.player_union_id = h.union_id
  where e.id = 354
  window w as (partition by h.union_id, h.uid order by h.t)
),
m as (
  select uid,
    count(*) filter (where s1 = s2 and sid <> s1 and span <= 15) as flips,
    count(*) filter (where s1 is not null and sid <> s1) as switches
  from r group by uid
)
select count(*) filter (where flips > 0) as members_flipping,
       count(*) filter (where switches = 1) as members_one_switch,
       count(*) filter (where switches = 0) as members_no_switch,
       sum(flips) as flips_total
from m;
```

What was missing from the task prompt? That COMMON.md forbids Neon while the task allowed one query, and that the repo keeps spikes in docs/handoff, not docs/spikes.

PR: (added by the orchestrator)

## Orchestrator note (2026-12-01)
The confirming query was run on production (counts only), for event 354: 47 members flipping home → away → home within 15 minutes, 0 with exactly one switch, 19 with no switch, 164 flips in all. The panel decision is: don't build. #950 is closed by this PR.
