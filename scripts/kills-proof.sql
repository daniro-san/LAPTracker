-- The read-only report on the production check of kills gained (D173, issue 929, parts V2 and V3). Run all of
-- it, as it is, on one connection, after every public End has its kills.check row. It changes nothing: one
-- read-only repeatable-read transaction, one statement. It returns alliance tags and figures, counts and fixed
-- codes: never a member's name, uid, kills or place.
--
-- The 'proof' row says if the new figures are proven. D may be released only when:
--   ends = proven, and above 0. An End is proven when its row is a full pass, for this version and this finish
--     time, and its readings still have the ids, states and finish times the check used. It compared ranges,
--     alliances, members and timelines, or it proved that nothing is usable, which this query checks again;
--   no_end = 0: no public window has a finished Start or sample but no finished After. Pages show its figures,
--     and no check can have proved them. The 'no_end' rows name each one, and say if its End is being read;
--   events_on = 0: no public event is on now. Between two windows nothing else says so;
--   off_list = 0, in every public window, finished or not. Any other count stops D until its cause is known;
--   stopped = 0: no member whose kills were never sent in a window has more than 1,000 kills stored elsewhere.
-- Changed old figures don't need an explanation (owner, 2026-11-28).
--
-- 'counts' adds up what the check's rows say about the reasons and the figures they hide. When the 80% rule
-- alone hides something ("overlap_only" above 0), the reviewers decide again before D. Never change the 80%
-- just to make more ranges pass. 'range' is what this query finds itself. 'figure' is each alliance's own
-- figure on each planned range, to compare released pages with.
--
-- "The check's two texts" below are KILLS_PLAN_SQL (lib/kills-check-sql.ts) and KILLS_CALC_SQL
-- (lib/kills-calc-sql.ts), word for word: lib/kills-proof.test.ts fails when they differ. Removed with the check (issue 929, PR G).

begin transaction isolation level repeatable read read only;
set local statement_timeout = '5min';
set local enable_nestloop = off;

with recursive
-- KILLS_CHECK_VERSION in lib/kills-check.ts.
settings(version) as (values (2)),
picked(event_id, window_n) as (
  select distinct s.event_id, s.window_n
  from snapshots s join events e on e.id = s.event_id
  where s.phase = 'after' and s.status in ('complete', 'partial', 'failed')
    and not e.is_test and e.visibility in ('standalone', 'history')
),
-- The check's two texts, 1 of 2.
readings as (
  select s.event_id, s.window_n, s.id as reading, s.phase, coalesce(s.finished_at, s.started_at) as done_at,
    case when s.phase = 'sample' then to_char(s.slot_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI"Z"')
      when s.between_windows then 'w' || s.window_n || case s.phase when 'before' then '-start' else '-end' end
      else case s.phase when 'before' then 'start' else 'end' end end as key,
    case when s.phase = 'sample' then (s.slot_at at time zone 'Etc/GMT+2')::time end as clock,
    row_number() over (
      partition by s.event_id, s.window_n
      order by array_position(array['before', 'sample', 'after'], s.phase), s.slot_at
    ) as pos
  from picked p
  join events e on e.id = p.event_id
  join snapshots s on s.event_id = p.event_id and s.window_n = p.window_n
  where not e.is_test and e.visibility in ('standalone', 'history')
    and s.status in ('complete', 'partial', 'failed')
),
expected as (
  select distinct e.id as event_id, x.union_id
  from events e cross join lateral unnest(e.alliance_ids) as x(union_id)
  where e.id in (select event_id from picked)
),
off_list as (
  select s.event_id, s.window_n, a.id
  from picked p
  join snapshots s on s.event_id = p.event_id and s.window_n = p.window_n
  join alliance_snapshots a on a.snapshot_id = s.id
  where not exists (
    select from expected x where x.event_id = s.event_id and x.union_id = a.union_id
  )
),
usable as (
  select r.event_id, r.window_n, r.reading, r.phase, r.pos, r.key, a.id as row_id, a.union_id, a.total_kills,
    trunc(extract(epoch from a.source_updated_at) * 1000)::bigint as at
  from readings r
  join expected x on x.event_id = r.event_id
  join alliance_snapshots a on a.snapshot_id = r.reading and a.union_id = x.union_id
  where a.is_fresh and a.error is null and a.source_updated_at is not null
),
listed as (
  select u.event_id, u.window_n, u.reading, u.row_id, u.union_id, u.at, m.uid, m.kills
  from usable u join member_snapshots m on m.alliance_snapshot_id = u.row_id
  where u.phase in ('before', 'after')
  union all
  select u.event_id, u.window_n, u.reading, u.row_id, u.union_id, u.at, v.uid, v.kills
  from usable u
  join alliance_snapshots a on a.id = u.row_id
  cross join lateral rows from (unnest(a.member_uids), unnest(a.member_kills)) as v(uid, kills)
  where u.phase = 'sample' and v.uid is not null
),
judged as materialized (
  select l.*,
    coalesce(max(kills) over (w range between unbounded preceding and 1 preceding) > kills, false)
      or coalesce(min(kills) over (w range between 1 following and unbounded following) < kills, false)
      or coalesce(min(kills) over (w range between current row and current row)
        <> max(kills) over (w range between current row and current row), false) as clash,
    count(kills) over (partition by event_id, window_n, uid) > 0 as ever
  from listed l
  window w as (partition by event_id, window_n, uid order by at)
),
gaps as (
  select r.event_id, r.window_n, r.reading, r.pos,
    array(
      select x.union_id from expected x
      where x.event_id = r.event_id
        and not exists (select from usable u where u.reading = r.reading and u.union_id = x.union_id)
      order by 1
    ) as absent,
    r.reading in (select j.reading from judged j where j.kills is null) as has_null
  from readings r
),
closing as (
  select distinct on (r.event_id, r.window_n) r.event_id, r.window_n, r.reading as last_id
  from readings r
  where r.phase in ('after', 'sample') and r.reading in (select u.reading from usable u)
  order by r.event_id, r.window_n, r.phase = 'after' desc, r.pos desc
),
ranged as (
  select g.*, r.phase, r.clock, c.last_id
  from gaps g join readings r using (event_id, window_n, reading, pos)
  left join closing c using (event_id, window_n)
  where r.phase <> 'after' or r.reading = c.last_id
),
marks as (
  select r.event_id, r.window_n,
    max(r.reading) filter (where r.phase = 'before') as first_id, max(r.last_id) as last_id,
    max(r.reading) filter (where r.clock = time '12:00') as noon_id,
    max(r.reading) filter (where r.clock = time '14:00') as two_id,
    (array_agg(r.reading order by r.pos) filter (where r.phase = 'sample'))[1:2] as steps,
    (array_agg(r.reading order by r.pos) filter (where cardinality(r.absent) > 0))[1] as gap_id
  from ranged r
  group by r.event_id, r.window_n
),
others as (
  select m.event_id, m.window_n, (
    select g.reading from ranged g
    left join ranged first on first.reading = m.gap_id
    where g.event_id = m.event_id and g.window_n = m.window_n
      and g.reading is distinct from m.gap_id
      and (cardinality(g.absent) > 0 and g.absent <> first.absent or g.has_null)
    order by (cardinality(g.absent) > 0 and g.absent <> coalesce(first.absent, '{}')) desc, g.pos
    limit 1
  ) as other_id
  from marks m
),
candidates as (
  select m.event_id, m.window_n, c.n, c.kind, c.from_id, c.to_id, c.none
  from marks m join others o using (event_id, window_n)
  cross join lateral (values
    (1, 'whole', m.first_id, m.last_id, case when m.first_id is null then 'no_start' else 'no_end_data' end),
    (2, 'before_noon', m.first_id, m.noon_id,
      case when m.noon_id is null then 'no_noon_sample' else 'no_start' end),
    (3, 'noon_to_two', m.noon_id, m.two_id,
      case when m.noon_id is null then 'no_noon_sample' else 'no_two_sample' end),
    (4, 'after_noon', m.noon_id, m.last_id,
      case when m.noon_id is null then 'no_noon_sample' else 'no_end_data' end),
    (5, 'incomplete', case when m.gap_id = m.last_id then m.first_id else m.gap_id end, m.last_id,
      case when m.gap_id is null then 'none_incomplete' when m.last_id is null then 'no_end_data'
        else 'no_start' end),
    (6, 'one_step', m.steps[1], m.steps[2], 'no_two_samples'),
    (7, 'other', case when o.other_id = m.last_id then m.first_id else o.other_id end, m.last_id,
      case when o.other_id is null then 'no_other_reading' when m.last_id is null then 'no_end_data'
        else 'no_start' end)
  ) as c(n, kind, from_id, to_id, none)
),
plan as (
  select distinct on (c.event_id, c.window_n, c.from_id, c.to_id)
    c.event_id, c.window_n, c.n, c.kind, c.from_id, c.to_id, f.key as from_key, t.key as to_key
  from candidates c
  join readings f on f.reading = c.from_id
  join readings t on t.reading = c.to_id and t.pos > f.pos
  order by c.event_id, c.window_n, c.from_id, c.to_id, c.n
),
kinds as (
  select c.event_id, c.window_n, c.n, c.kind, p.n as plan_n,
    case when p.n is not null then null
      when c.from_id is null or c.to_id is null then c.none else 'not_later' end as reason
  from candidates c
  left join plan p on p.event_id = c.event_id and p.window_n = c.window_n
    and p.from_id = c.from_id and p.to_id = c.to_id
),
targets as (select event_id, window_n, from_id, to_id from plan),
-- The check's two texts, 2 of 2.
sought as (
  select t.event_id, t.window_n, t.from_id, t.to_id, f.pos as from_pos, g.pos as to_pos
  from targets t join readings f on f.reading = t.from_id join readings g on g.reading = t.to_id
),
near as (
  select s.from_id, s.to_id, s.event_id, s.window_n, x.union_id, k.kind, a.reading as a_id, b.reading as b_id,
    a.key as a_key, b.key as b_key, a.at as a_at, b.at as b_at
  from sought s
  join expected x on x.event_id = s.event_id
  left join usable f on f.reading = s.from_id and f.union_id = x.union_id
  left join usable t on t.reading = s.to_id and t.union_id = x.union_id and (f.at is null or t.at > f.at)
  cross join (values ('inside'), ('around')) as k(kind)
  cross join lateral (
    select u.* from usable u
    where u.event_id = s.event_id and u.window_n = s.window_n and u.union_id = x.union_id
      and case k.kind when 'inside' then u.pos >= s.from_pos else u.pos <= s.from_pos end
    order by case k.kind when 'inside' then u.pos else -u.pos end limit 1
  ) a
  cross join lateral (
    select u.* from usable u
    where u.event_id = s.event_id and u.window_n = s.window_n and u.union_id = x.union_id
      and u.pos > a.pos and u.at > a.at
      and case k.kind when 'inside' then u.pos <= s.to_pos else u.pos >= s.to_pos end
    order by case k.kind when 'inside' then -u.pos else u.pos end limit 1
  ) b
  where f.row_id is null or t.row_id is null
),
whole_readings as (
  select r.event_id, r.window_n, r.reading, r.pos, r.key, min(u.at) as lo, max(u.at) as hi
  from readings r join usable u on u.reading = r.reading
  group by 1, 2, 3, 4, 5
  having count(*) = (select count(*) from expected x where x.event_id = r.event_id)
    and max(u.at) - min(u.at) <= 300000
),
links as (
  select s.from_id, s.to_id, s.event_id, s.window_n, k.kind, a.reading as a_id, b.reading as b_id,
    a.key as a_key, b.key as b_key
  from sought s
  cross join (values ('inside'), ('around')) as k(kind)
  cross join lateral (
    select w.* from whole_readings w
    where w.event_id = s.event_id and w.window_n = s.window_n
      and case k.kind when 'inside' then w.pos >= s.from_pos else w.pos <= s.from_pos end
    order by case k.kind when 'inside' then w.pos else -w.pos end limit 1
  ) a
  cross join lateral (
    select w.* from whole_readings w
    where w.event_id = s.event_id and w.window_n = s.window_n
      and case k.kind when 'inside' then w.pos <= s.to_pos else w.pos >= s.to_pos end
      -- Some time shared by all also means newer data for each, so this is the whole rule.
      and w.pos > a.pos and w.lo > a.hi and 5 * (w.lo - a.hi) >= 4 * (w.hi - a.lo)
    order by case k.kind when 'inside' then -w.pos else w.pos end limit 1
  ) b
),
pairs as (
  select event_id, window_n, from_id, to_id from targets
  union select event_id, window_n, a_id, b_id from near
  union select event_id, window_n, a_id, b_id from links
),
pair_rows as materialized (
  select p.event_id, p.window_n, p.from_id, p.to_id, x.union_id,
    f.row_id as f_row, f.at as f_at, f.total_kills as f_total,
    t.row_id as t_row, t.at as t_at, t.total_kills as t_total, o.row_id as old_row
  from pairs p
  join expected x on x.event_id = p.event_id
  left join usable f on f.reading = p.from_id and f.union_id = x.union_id
  left join usable t on t.reading = p.to_id and t.union_id = x.union_id and (f.at is null or t.at > f.at)
  left join usable o on o.reading = p.to_id and o.union_id = x.union_id and o.at <= f.at
),
state as materialized (
  select p.event_id, p.window_n, p.from_id, p.to_id, count(r.union_id) as alliances,
    min(r.f_at) as f_min, max(r.f_at) as f_max, min(r.t_at) as t_min, max(r.t_at) as t_max,
    coalesce(json_agg(r.union_id order by r.union_id)
      filter (where r.union_id is not null and r.f_row is null), '[]') as no_from,
    coalesce(json_agg(r.union_id order by r.union_id)
      filter (where r.union_id is not null and r.t_row is null), '[]') as no_to,
    coalesce(bool_or(r.f_row is null), true) as gap_from,
    coalesce(bool_or(r.t_row is null), true) as gap_to,
    case when count(r.union_id) = 0 then array['no_alliances'] else array_remove(array[
      case when count(r.f_row) < count(*) or count(r.t_row) < count(*) then 'not_read' end,
      case when max(r.f_at) - min(r.f_at) > 300000 or max(r.t_at) - min(r.t_at) > 300000 then 'times_apart' end,
      case when min(r.t_at) - max(r.f_at) <= 0
        or 5 * (min(r.t_at) - max(r.f_at)) < 4 * (max(r.t_at) - min(r.f_at)) then 'overlap' end
    ], null) end as why
  from pairs p left join pair_rows r using (event_id, window_n, from_id, to_id)
  group by 1, 2, 3, 4
),
seen as materialized (
  select r.from_id, r.to_id, true as first, false as spare, j.*
  from pair_rows r join judged j on j.row_id = r.f_row
  union all
  select r.from_id, r.to_id, false, false, j.* from pair_rows r join judged j on j.row_id = r.t_row
  union all
  select r.from_id, r.to_id, false, true, j.* from pair_rows r join judged j on j.row_id = r.old_row
),
people as (
  select from_id, to_id, event_id, window_n, uid,
    coalesce(array_agg(distinct union_id) filter (where first), '{}') as in_from,
    case when count(*) filter (where not first and not spare) > 0
      then array_agg(distinct union_id) filter (where not first) else '{}' end as in_to,
    count(*) filter (where first) as n_from,
    case when count(*) filter (where not first and not spare) > 0
      then count(*) filter (where not first) else 0 end as n_to,
    max(kills) filter (where first) as k_from, max(kills) filter (where not first) as k_to,
    max(at) filter (where first) as t_from, max(at) filter (where not first) as t_to,
    bool_or(clash) as clash, count(*) - count(kills) as nulls, bool_or(ever) as ever,
    min(at) as starts, max(at) as ends
  from seen group by 1, 2, 3, 4, 5
  having count(*) filter (where not spare) > 0
),
told as materialized (
  select p.*, case
    when p.n_from = 0 then case when s.gap_from then 'not_read' else 'only_later' end
    when p.n_to = 0 then case when s.gap_to then 'not_read' else 'only_earlier' end
    when not p.ever then 'never'
    when p.n_from > 1 or p.n_to > 1 then 'two_lists'
    when p.nulls > 0 then 'unknown'
    when p.clash then 'fell'
    when p.t_to <= p.t_from then 'not_newer'
    when p.in_from <> p.in_to then 'switched'
    else 'counted' end as status
  from people p join state s using (from_id, to_id)
),
limits as (
  select t.from_id, t.to_id, t.uid,
    greatest(0, min(j.kills) filter (where j.at >= t.ends)
      - coalesce(max(j.kills) filter (where j.at <= t.starts), 0))
      * case when bool_or(j.at >= t.ends) then 1 end as most
  from told t
  join judged j on j.event_id = t.event_id and j.window_n = t.window_n and j.uid = t.uid
  where t.status in ('two_lists', 'unknown', 'fell', 'not_newer') and j.kills is not null and not j.clash
  group by 1, 2, 3
),
answers as materialized (
  select t.from_id, t.to_id, t.event_id, t.window_n, t.uid, t.in_from, t.in_to, t.status,
    case when t.status in ('counted', 'switched') then t.k_to - t.k_from end as gain,
    case when t.status in ('counted', 'switched') then t.k_to - t.k_from else l.most end as most
  from told t
  left join limits l on array[l.from_id, l.to_id, l.uid] = array[t.from_id, t.to_id, t.uid]
),
lists as (
  select s.from_id, s.to_id, s.union_id, s.uid,
    count(*) filter (where s.first) as n_from, count(*) filter (where not s.first) as n_to,
    sum(coalesce(s.kills, 0)) filter (where s.first) as k_from,
    sum(coalesce(s.kills, 0)) filter (where not s.first) as k_to
  from seen s join pair_rows r using (from_id, to_id, union_id)
  where r.f_row is not null and r.t_row is not null
  group by 1, 2, 3, 4
),
roll as (
  select l.*, a.status, a.gain, a.most, l.n_from > 0 and l.n_to > 0 as stayed,
    l.n_from > 0 and l.n_to > 0 and a.status = 'counted' as counts,
    row_number() over (
      partition by l.from_id, l.to_id, l.union_id, l.n_from > 0 and l.n_to > 0 and a.status = 'counted'
      order by a.gain desc nulls last, l.uid
    ) as nth
  from lists l
  join answers a on array[a.from_id, a.to_id, a.uid] = array[l.from_id, l.to_id, l.uid]
),
sums as (
  select from_id, to_id, union_id,
    sum(gain) filter (where counts) as gain,
    coalesce(sum(gain) filter (where counts), 0)
      + coalesce(sum(most) filter (where stayed and status <> 'never' and not counts), 0) as reach,
    coalesce(bool_or(most is null) filter (where stayed and status <> 'never' and not counts), false) as endless,
    count(*) filter (where counts) as counted,
    count(*) filter (where stayed and not counts and status <> 'never') as unresolved,
    count(*) filter (where stayed and status = 'never') as never,
    count(*) filter (where n_from = 0) as joined, count(*) filter (where n_to = 0) as left_n,
    count(*) filter (where counts and gain > 0) as gainers,
    coalesce(sum(gain) filter (where counts and nth <= 5), 0) as top5,
    coalesce(sum(k_to) filter (where n_from = 0), 0) as joined_kills,
    coalesce(sum(k_from) filter (where n_to = 0), 0) as left_kills,
    coalesce(sum(k_to - k_from) filter (where stayed and not counts), 0) as other,
    sum(coalesce(k_from, 0)) as f_sum, sum(coalesce(k_to, 0)) as t_sum,
    bool_or(n_from > 1 or n_to > 1) as repeated
  from roll group by 1, 2, 3
),
figures as materialized (
  select r.from_id, r.to_id, r.event_id, r.window_n, r.union_id, r.f_at, r.t_at, x.read, s.gain,
    case when x.read and not coalesce(s.endless, false) then coalesce(s.reach, 0) end as most,
    coalesce(s.counted, 0) as counted, coalesce(s.unresolved, 0) as unresolved, coalesce(s.never, 0) as never,
    coalesce(s.joined, 0) as joined, coalesce(s.left_n, 0) as left_n, coalesce(s.gainers, 0) as gainers,
    coalesce(s.top5, 0) as top5,
    case when x.read and not coalesce(s.repeated, false)
      and r.f_total = coalesce(s.f_sum, 0) and r.t_total = coalesce(s.t_sum, 0)
      then json_build_array(coalesce(s.gain, 0), coalesce(s.joined, 0), coalesce(s.joined_kills, 0),
        coalesce(s.left_n, 0), coalesce(s.left_kills, 0), coalesce(s.other, 0)) end as split
  from pair_rows r
  left join sums s using (from_id, to_id, union_id)
  cross join lateral (select r.f_row is not null and r.t_row is not null as read) x
),
contest as (
  select a.from_id, a.to_id, 'member' as kind, a.uid as id, a.gain is not null as known,
    coalesce(a.gain, 0)::float8 as low, coalesce(a.most::float8, 'Infinity') as high
  from answers a join state s using (from_id, to_id)
  where cardinality(s.why) = 0 and a.status not in ('never', 'only_earlier', 'only_later', 'not_newer')
  union all
  select a.from_id, a.to_id, 'own ' || x.union_id, a.uid, a.gain is not null,
    coalesce(a.gain, 0)::float8, coalesce(a.most::float8, 'Infinity')
  from answers a
  join state s using (from_id, to_id)
  cross join lateral unnest(a.in_to) as x(union_id)
  join figures f on array[f.from_id, f.to_id, f.union_id] = array[a.from_id, a.to_id, x.union_id]
  where f.read and case when cardinality(s.why) = 0
    then a.status not in ('never', 'only_earlier', 'only_later', 'not_newer')
    else x.union_id = any(a.in_from) and a.status in ('counted', 'two_lists', 'unknown', 'fell') end
  union all
  select f.from_id, f.to_id, 'alliance', f.union_id, f.gain is not null,
    coalesce(f.gain, 0)::float8, coalesce(f.most::float8, 'Infinity')
  from figures f join state s using (from_id, to_id) where cardinality(s.why) = 0
),
above_high as (
  select from_id, to_id, kind, id, asks, sum(case when asks then 0 else 1 end) over (
    partition by from_id, to_id, kind order by v desc, asks desc rows unbounded preceding) as n
  from (
    select from_id, to_id, kind, id, low as v, false as asks from contest
    union all select from_id, to_id, kind, id, high, true from contest
  ) q
),
above_low as (
  select from_id, to_id, kind, id, asks, sum(case when asks then 0 else 1 end) over (
    partition by from_id, to_id, kind order by v desc, asks desc rows unbounded preceding) as n
  from (
    select from_id, to_id, kind, id, high as v, false as asks from contest
    union all select from_id, to_id, kind, id, low, true from contest
  ) q
),
places as materialized (
  select from_id, to_id, kind, id, 1 + sum(high_n) as best, 1 + sum(low_n) - sum(itself) as worst
  from (
    select from_id, to_id, kind, id, n as high_n, 0 as low_n, 0 as itself, false as known
    from above_high where asks
    union all select from_id, to_id, kind, id, 0, n, 0, false from above_low where asks
    union all select from_id, to_id, kind, id, 0, 0, case when high > low then 1 else 0 end, known from contest
  ) q
  group by 1, 2, 3, 4 having bool_or(known)
),
public_windows as (
  select s.event_id, s.window_n,
    bool_or(s.phase <> 'after' and s.status <> 'running') as has_figures,
    bool_or(s.phase = 'after' and s.status <> 'running') as has_end,
    bool_or(s.phase = 'after' and s.status = 'running') as end_running,
    coalesce(sum((
      select count(*) from alliance_snapshots a
      where a.snapshot_id = s.id and (a.union_id = any(e.alliance_ids)) is not true
    )), 0)::int as off_list
  from events e join snapshots s on s.event_id = e.id
  where not e.is_test and e.visibility in ('standalone', 'history')
  group by s.event_id, s.window_n
),
no_end as (
  select * from public_windows where has_figures and not has_end
),
ends as (
  select r.event_id, r.window_n, r.reading, trunc(extract(epoch from r.done_at) * 1000)::bigint as done_ms,
    (
      select jsonb_agg(jsonb_build_array(
        s.id, s.status, trunc(extract(epoch from s.finished_at) * 1000)::bigint
      ) order by s.id)
      from readings o join snapshots s on s.id = o.reading
      where o.event_id = r.event_id and o.window_n = r.window_n
    ) as used,
    (select count(*) from plan p where p.event_id = r.event_id and p.window_n = r.window_n) as planned
  from readings r where r.phase = 'after'
),
checked as (
  select e.*, l.data, l.data -> 'snapshots' = e.used as same_snapshots,
    case when (l.data ->> 'nothing_usable')::boolean then
      e.planned = 0 and (l.data ->> 'readings')::int > 0 and not exists (
        select from usable u
        where u.event_id = e.event_id and u.window_n = e.window_n and u.phase <> 'before'
      )
    else least((l.data ->> 'ranges')::int, (l.data ->> 'alliances')::int, (l.data ->> 'members')::int,
      (l.data ->> 'timelines')::int) > 0 end as did_its_work
  from ends e
  left join run_logs l on l.snapshot_id = e.reading and l.code = 'kills.check'
    and (l.data ->> 'version')::int = (select version from settings)
    and (l.data ->> 'end_finished_at')::bigint = e.done_ms
),
never_sent as (
  select distinct uid from judged where not ever
),
elsewhere as (
  select n.uid, v.kills
  from never_sent n join (
    select uid, kills from member_snapshots
    union all select u.uid, u.kills from alliance_snapshots a, unnest(a.member_uids, a.member_kills) as u(uid, kills)
    union all select u.uid, u.kills from daily_rosters a, unnest(a.member_uids, a.member_kills) as u(uid, kills)
    union all select u.uid, u.kills from kvk_reads a, unnest(a.member_uids, a.member_kills) as u(uid, kills)
    union all select u.uid, u.kills from raid_reads a, unnest(a.member_uids, a.member_kills) as u(uid, kills)
    union all select uid, kills from player_reads
    union all select uid, kills from player_history
  ) v on v.uid = n.uid
  where v.kills is not null
),
report as (
  select 1 as section, 'proof' as part, 'all' as item, json_build_object(
    'ends', (select count(*) from ends),
    'proven', (
      select count(*) from checked
      where data ->> 'result' = 'pass' and same_snapshots and did_its_work
        and (data ->> 'off_list')::int = 0
        and (data ->> 'ranges')::int = planned and (data ->> 'ranges_planned')::int = planned
    ),
    'no_end', (select count(*) from no_end),
    'events_on', (
      select count(*) from events e
      where not e.is_test and e.visibility in ('standalone', 'history')
        and now() >= e.before_at and now() < e.after_at
    ),
    'off_list', (select coalesce(sum(w.off_list), 0)::int from public_windows w),
    'never_sent_members', (select count(*) from never_sent),
    'never_sent_with_kills_elsewhere', (select count(distinct uid) from elsewhere),
    'never_sent_above_1000_elsewhere', (select count(distinct uid) from elsewhere where kills > 1000),
    'stopped', (select count(distinct uid) from elsewhere where kills > 1000)
  ) as detail
  union all
  select 2, 'check', c.event_id || ' w' || c.window_n, json_build_object(
    'result', coalesce(c.data ->> 'result', 'no row'), 'reason', c.data ->> 'reason',
    'code_version', c.data ->> 'code_version', 'same_snapshots', coalesce(c.same_snapshots, false),
    'nothing_usable', (c.data ->> 'nothing_usable')::boolean, 'did_its_work', coalesce(c.did_its_work, false),
    'readings', (c.data ->> 'readings')::int, 'planned_now', c.planned, 'ranges', (c.data ->> 'ranges')::int, 'range_types', c.data -> 'range_types',
    'members', (c.data ->> 'members')::int, 'timelines', (c.data ->> 'timelines')::int,
    'timelines_read', (c.data ->> 'timelines_read')::int, 'statuses', c.data -> 'statuses',
    'mismatches', c.data -> 'mismatches')
  from checked c
  union all
  select 2, 'no_end', n.event_id || ' w' || n.window_n, json_build_object(
    'end', case when n.end_running then 'running' else 'no reading' end, 'off_list', n.off_list)
  from no_end n
  union all
  select 3, 'counts', 'all', json_object_agg(k.name, k.n)
  from (
    select x.key as name, sum(x.value::int) as n
    from checked c
    cross join lateral (
      select * from jsonb_each_text(c.data -> 'reasons')
      union all select 'hidden_' || h.key, h.value from jsonb_each_text(c.data -> 'hidden') h
    ) x group by x.key
  ) k having count(*) > 0
  union all
  select 4, 'values', e.event_id || ' w' || e.window_n, json_build_object(
    'listings', count(*), 'conflicting_values', count(*) filter (where j.clash),
    'members_with_a_conflict', count(distinct j.uid) filter (where j.clash),
    'missing_values', count(*) - count(j.kills),
    'members_never_sent', count(distinct j.uid) filter (where not j.ever)
  )
  from ends e join judged j using (event_id, window_n) group by e.event_id, e.window_n
  union all
  select 5, 'readings', g.event_id || ' w' || g.window_n, json_build_object(
    'samples', count(*) filter (where r.phase = 'sample'),
    'incomplete_samples', count(*) filter (where r.phase = 'sample' and cardinality(g.absent) > 0),
    'samples_more_than_5_min_apart', count(*) filter (where r.phase = 'sample' and (
      select max(u.at) - min(u.at) > 300000 from usable u where u.reading = r.reading)))
  from gaps g join readings r using (event_id, window_n, reading, pos) group by g.event_id, g.window_n
  union all
  select 6, 'range', p.event_id || ' w' || p.window_n || ' | ' || p.from_key || ' → ' || p.to_key,
    json_build_object('kind', p.kind, 'why', s.why, 'has_nearby_comparison', cardinality(s.why) = 0 or exists (
      select from links l where l.from_id = p.from_id and l.to_id = p.to_id))
  from plan p join state s using (from_id, to_id)
  union all
  select 7, 'figure', p.event_id || ' w' || p.window_n || ' | ' || p.from_key || ' → ' || p.to_key || ' | '
      || coalesce(a.tag, b.tag, 'no tag'),
    json_build_object('from_at', f.f_at, 'to_at', f.t_at, 'gain', f.gain, 'counted', f.counted,
      'unresolved', f.unresolved, 'never', f.never, 'best', x.best, 'worst', x.worst)
  from plan p
  join figures f using (from_id, to_id)
  left join alliance_snapshots a on a.snapshot_id = p.to_id and a.union_id = f.union_id
  left join alliance_snapshots b on b.snapshot_id = p.from_id and b.union_id = f.union_id
  left join places x on x.from_id = p.from_id and x.to_id = p.to_id and x.kind = 'alliance'
    and x.id = f.union_id
)
select part, item, detail from report order by section, item;

commit;
