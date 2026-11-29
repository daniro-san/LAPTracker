-- The read-only proof of kills gained (D173, issue 929, part V3). Run all of it, as it is, on one connection,
-- after every public End has its kills.check row. It changes nothing: one read-only repeatable-read
-- transaction, one statement. It returns alliance tags and totals, counts and causes: never a member's name,
-- uid, kills or place.
--
-- D may be released only when the 'proof' row says: ends = passed_in_full and above 0; old_figures_compared above
-- 0 and old_rules_compared = 9 (8 when no public event has only one window: 'matchup' needs one);
-- unexplained = 0; amounts_that_do_not_add_up = 0; never_sent_above_1000_elsewhere = 0. Anything else stops D.
-- The causes are D173's: joins, leaves, switches, nulls, conflicts, duplicates, windows and missing
-- alliances (an alliance with no newer data counts as missing). There is no "other".
--
-- "The check's two texts" below are KILLS_PLAN_SQL and KILLS_CALC_SQL of lib/kills-check-sql.ts, word for word:
-- lib/kills-proof.test.ts fails when they differ. If it takes too long, run it once per event: add
-- "and s.event_id = 123" to `picked`. Removed with the check (issue 929, PR G).

begin transaction isolation level repeatable read read only;
set local statement_timeout = '5min';
set local enable_nestloop = off;

with
-- KILLS_CHECK_VERSION in lib/kills-check.ts.
settings(version) as (values (1)),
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
  select m.event_id, m.window_n, c.n, c.kind, c.from_id, c.to_id
  from marks m join others o using (event_id, window_n)
  cross join lateral (values
    (1, 'whole', m.first_id, m.last_id),
    (2, 'before_noon', m.first_id, m.noon_id),
    (3, 'noon_to_two', m.noon_id, m.two_id),
    (4, 'after_noon', m.noon_id, m.last_id),
    (5, 'incomplete', case when m.gap_id = m.last_id then m.first_id else m.gap_id end, m.last_id),
    (6, 'one_step', m.steps[1], m.steps[2]),
    (7, 'other', case when o.other_id = m.last_id then m.first_id else o.other_id end, m.last_id)
  ) as c(n, kind, from_id, to_id)
  where m.last_id is not null and c.from_id is not null and c.to_id is not null and c.from_id <> c.to_id
),
plan as (
  select distinct on (c.event_id, c.window_n, c.from_id, c.to_id)
    c.event_id, c.window_n, c.n, c.kind, c.from_id, c.to_id, f.key as from_key, t.key as to_key
  from candidates c
  join readings f on f.reading = c.from_id
  join readings t on t.reading = c.to_id and t.pos > f.pos
  order by c.event_id, c.window_n, c.from_id, c.to_id, c.n
),
targets as (
  select m.event_id, m.window_n, m.first_id as from_id, m.last_id as to_id
  from marks m where m.first_id <> m.last_id
  union
  select r.event_id, r.window_n, m.first_id, r.reading
  from readings r join marks m using (event_id, window_n)
  where r.phase = 'sample' and m.first_id is not null
  union
  select r.event_id, r.window_n, p.reading, r.reading
  from readings r
  join readings p on p.event_id = r.event_id and p.window_n = r.window_n and p.pos = r.pos - 1
  where r.phase = 'sample'
),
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
  select r.event_id, r.window_n, r.reading, r.pos, r.key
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
    order by case k.kind when 'inside' then -w.pos else w.pos end limit 1
  ) b
  where a.pos < b.pos
),
pairs as (
  select event_id, window_n, from_id, to_id from targets
  union select event_id, window_n, a_id, b_id from near
  union select event_id, window_n, a_id, b_id from links
),
pair_rows as materialized (
  select p.event_id, p.window_n, p.from_id, p.to_id, x.union_id,
    f.row_id as f_row, f.at as f_at, f.total_kills as f_total,
    t.row_id as t_row, t.at as t_at, t.total_kills as t_total
  from pairs p
  join expected x on x.event_id = p.event_id
  left join usable f on f.reading = p.from_id and f.union_id = x.union_id
  left join usable t on t.reading = p.to_id and t.union_id = x.union_id and (f.at is null or t.at > f.at)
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
    case when count(r.union_id) = 0 then 'no_alliances'
      when count(r.f_row) < count(*) or count(r.t_row) < count(*) then 'not_read'
      when max(r.f_at) - min(r.f_at) > 300000 or max(r.t_at) - min(r.t_at) > 300000
        or min(r.t_at) <= max(r.f_at) then 'times' end as why
  from pairs p left join pair_rows r using (event_id, window_n, from_id, to_id)
  group by 1, 2, 3, 4
),
seen as materialized (
  select r.from_id, r.to_id, true as first, j.* from pair_rows r join judged j on j.row_id = r.f_row
  union all
  select r.from_id, r.to_id, false, j.* from pair_rows r join judged j on j.row_id = r.t_row
),
people as (
  select from_id, to_id, event_id, window_n, uid,
    coalesce(array_agg(distinct union_id) filter (where first), '{}') as in_from,
    coalesce(array_agg(distinct union_id) filter (where not first), '{}') as in_to,
    count(*) filter (where first) as n_from, count(*) filter (where not first) as n_to,
    max(kills) filter (where first) as k_from, max(kills) filter (where not first) as k_to,
    max(at) filter (where first) as t_from, max(at) filter (where not first) as t_to,
    bool_or(clash) as clash, count(*) - count(kills) as nulls, bool_or(ever) as ever,
    min(at) as starts, max(at) as ends
  from seen group by 1, 2, 3, 4, 5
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
  where s.why is null and a.status not in ('never', 'only_earlier', 'only_later')
  union all
  select f.from_id, f.to_id, 'alliance', f.union_id, f.gain is not null,
    coalesce(f.gain, 0)::float8, coalesce(f.most::float8, 'Infinity')
  from figures f join state s using (from_id, to_id) where s.why is null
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
-- ---------------------------------------------------------------------------------------------------------
-- The old rules (2026-11-28), each person's part of each figure. Nothing below is in the check.
-- ---------------------------------------------------------------------------------------------------------
shape as (
  select event_id, max(window_n) as windows, count(distinct window_n) as found from readings group by 1
),
-- Every member of every stored row that has no error, fresh or not: some old rules used rows that weren't fresh.
old_rows as (
  select r.event_id, r.window_n, r.reading, r.phase, r.pos, r.key, a.id as row_id, a.union_id, a.is_fresh,
    a.total_kills, a.total_power,
    dense_rank() over (partition by r.event_id order by r.window_n, r.pos) as k
  from readings r join alliance_snapshots a on a.snapshot_id = r.reading and a.error is null
),
old_members as materialized (
  select o.event_id, o.window_n, o.reading, o.phase, o.key, o.k, o.union_id, o.row_id, o.is_fresh,
    m.uid, m.kills, m.power
  from old_rows o join member_snapshots m on m.alliance_snapshot_id = o.row_id where o.phase <> 'sample'
  union all
  select o.event_id, o.window_n, o.reading, o.phase, o.key, o.k, o.union_id, o.row_id, o.is_fresh,
    m.uid, m.kills, m.power
  from old_rows o join alliance_snapshots a on a.id = o.row_id
  cross join lateral unnest(a.member_uids, a.member_kills, a.member_power) as m(uid, kills, power)
  where o.phase = 'sample' and m.uid is not null
),
-- Start → End figures exist once every window has a Before and an After with a usable row.
done as (
  select s.event_id, s.windows from shape s
  where s.windows = s.found and not exists (
    select from marks m left join readings e on e.reading = m.last_id
    where m.event_id = s.event_id and (m.first_id is null or e.phase is distinct from 'after')
  ) and (select count(*) from marks m where m.event_id = s.event_id) = s.windows
),
sides as (
  select o.*, o.phase = 'after' as is_end from old_members o join done d using (event_id)
  where o.phase <> 'sample' and o.is_fresh
),
side_rows as (
  select o.* from old_rows o join done d using (event_id) where o.phase <> 'sample' and o.is_fresh
),
full_rows as (
  select r.event_id, r.union_id, d.windows from side_rows r join done d using (event_id)
  group by 1, 2, 3
  having count(*) = 2 * d.windows
),
-- What changed between windows (D160), which the old event figures took out.
between_windows as (
  select event_id, uid, count(*) as n, count(kills) as n_kills, count(power) as n_power,
    sum(case when is_end then -coalesce(kills, 0) else coalesce(kills, 0) end) as change
  from (
    select distinct on (s.event_id, s.reading, s.uid) s.event_id, s.uid, s.kills, s.power, s.is_end
    from sides s join done d using (event_id)
    where s.is_end and s.window_n < d.windows or not s.is_end and s.window_n > 1
    order by s.event_id, s.reading, s.uid, s.row_id desc
  ) b group by 1, 2
),
first_side as (
  select distinct on (event_id, union_id, uid) * from sides
  where not is_end and window_n = 1 order by event_id, union_id, uid, row_id
),
last_side as (
  select distinct on (s.event_id, s.union_id, s.uid) s.*, d.windows
  from sides s join done d using (event_id)
  where s.is_end and s.window_n = d.windows order by s.event_id, s.union_id, s.uid, s.row_id
),
-- 'total': the ledger, alliance movers, compare, alliance history, link cards and the End post.
total_shown as (
  select f.event_id, f.union_id from full_rows f
  join side_rows r using (event_id, union_id)
  group by 1, 2, f.windows
  having count(r.total_kills) = 2 * f.windows and count(r.total_power) = 2 * f.windows
),
total_parts as (
  select s.event_id, s.union_id, s.uid,
    sum(case when s.is_end then 1 else -1 end * coalesce(s.kills, 0)) as amount
  from sides s join total_shown t using (event_id, union_id) group by 1, 2, 3
),
-- A stored total that isn't its members' sum belongs to nobody: it has no cause, so it is never explained.
total_rest as (
  select t.event_id, t.union_id, (
    select sum(case when r.phase = 'after' then 1 else -1 end * r.total_kills)
    from side_rows r where r.event_id = t.event_id and r.union_id = t.union_id
  ) - coalesce((
    select sum(p.amount) from total_parts p where p.event_id = t.event_id and p.union_id = t.union_id
  ), 0) as amount
  from total_shown t
),
stayed as (
  select e.event_id, e.union_id, e.uid, e.windows, s.kills as k_from, e.kills as k_to, b.change, b.n
  from last_side e
  join first_side s on array[s.event_id, s.union_id, s.uid] = array[e.event_id, e.union_id, e.uid]
  left join between_windows b on array[b.event_id, b.uid] = array[e.event_id, e.uid]
),
by_window as (
  select e.event_id, e.window_n, e.union_id, e.uid,
    greatest(coalesce(e.kills, 0) - coalesce(s.kills, 0), 0) as amount
  from sides e
  join sides s on array[s.event_id, s.window_n, s.union_id, s.uid]
    = array[e.event_id, e.window_n, e.union_id, e.uid] and not s.is_end
  where e.is_end
),
share_shown as (
  select b.event_id, b.union_id from by_window b join done d using (event_id)
  group by 1, 2, d.windows having count(distinct b.window_n) = d.windows
),
-- Personal rules: matched by uid over every alliance, and counted in the alliance at the End (D53).
person_from as (
  select distinct on (event_id, uid) * from first_side order by event_id, uid, row_id desc
),
range_from as (
  select distinct on (s.event_id, s.uid) s.* from first_side s join full_rows f using (event_id, union_id)
  order by s.event_id, s.uid, s.union_id desc
),
range_to as (
  select distinct on (s.event_id, s.uid) s.* from last_side s join full_rows f using (event_id, union_id)
  order by s.event_id, s.uid, s.union_id desc
),
event_parts as (
  select 'total' as rule, event_id, union_id, uid, amount from total_parts
  union all
  -- 'turnout': War turnout, its post and image, the recap and the debrief.
  select 'turnout', event_id, union_id, uid,
    greatest(coalesce(k_to, 0) - coalesce(k_from, 0) - coalesce(change, 0), 0)
  from stayed where windows = 1 or n = 2 * (windows - 1)
  union all
  -- 'share': kill share, summed over the windows.
  select 'share', b.event_id, b.union_id, b.uid, b.amount
  from by_window b join share_shown s using (event_id, union_id)
  union all
  -- 'matchup': our side of the KvK matchup.
  select 'matchup', event_id, union_id, uid, greatest(k_to - k_from, 0)
  from stayed where windows = 1 and k_from is not null and k_to is not null
  union all
  -- 'movers': members in Movers, and the player pages' change; a null might hid the kills too.
  select 'movers', e.event_id, e.union_id, e.uid, e.kills - s.kills - coalesce(b.change, 0)
  from last_side e
  join person_from s on array[s.event_id, s.uid] = array[e.event_id, e.uid]
  left join between_windows b on array[b.event_id, b.uid] = array[e.event_id, e.uid]
  where e.kills is not null and s.kills is not null and e.power is not null and s.power is not null
    and (e.windows = 1 or least(b.n_kills, b.n_power) = 2 * (e.windows - 1))
  union all
  -- 'range': Kills by time from Start to End.
  select 'range', e.event_id, e.union_id, e.uid, e.kills - s.kills - coalesce(b.change, 0)
  from range_to e
  join range_from s on array[s.event_id, s.uid] = array[e.event_id, e.uid]
  left join between_windows b on array[b.event_id, b.uid] = array[e.event_id, e.uid]
  where e.kills is not null and s.kills is not null
    and (e.windows = 1 or b.n_kills = 2 * (e.windows - 1))
),
-- The live rules: an event's Start, then its samples, whatever their window.
live_members as (
  select o.*, coalesce(o.kills, 0) as amount,
    first_value(coalesce(o.kills, 0)) over w as first_amount,
    lag(coalesce(o.kills, 0)) over w as last_amount, lag(o.reading) over w as last_reading
  from old_members o
  where o.key = 'start' or o.phase = 'sample'
  window w as (partition by o.event_id, o.union_id, o.uid order by o.k, o.row_id)
),
live_rows as (
  select * from old_rows where (key = 'start' or phase = 'sample') and is_fresh
),
-- Each alliance's newest fresh sample at each sample: what its row said then.
live_shown as (
  select distinct on (r.reading, v.union_id) r.event_id, r.window_n, r.reading, v.union_id, v.row_id
  from readings r
  join live_rows v on v.event_id = r.event_id and v.phase = 'sample'
    and (v.window_n, v.pos) <= (r.window_n, r.pos)
  where r.phase = 'sample' and exists (
    select from live_rows s where s.event_id = r.event_id and s.union_id = v.union_id and s.key = 'start'
  )
  order by r.reading, v.union_id, v.k desc
),
steps_shown as (
  select b.event_id, b.window_n, b.reading, p.reading as last_reading, b.union_id, b.row_id
  from live_rows b
  join readings p on p.event_id = b.event_id and p.window_n = b.window_n and p.pos = b.pos - 1
  join live_rows a on a.reading = p.reading and a.union_id = b.union_id
  where b.phase = 'sample'
),
live_parts as (
  -- 'live': the live strip and the standings, from each member's first reading in the alliance.
  select 'live' as rule, s.event_id, s.reading, s.union_id, m.uid, sum(m.amount - m.first_amount) as amount
  from live_shown s join live_members m on m.row_id = s.row_id group by 1, 2, 3, 4, 5
  union all
  -- 'live_turnout': War turnout so far.
  select 'live_turnout', s.event_id, s.reading, s.union_id, m.uid, max(greatest(m.amount - coalesce(f.kills, 0), 0))
  from live_shown s join live_members m on m.row_id = s.row_id
  join old_members f on array[f.event_id, f.union_id, f.uid] = array[m.event_id, m.union_id, m.uid]
    and f.key = 'start' and f.is_fresh
  group by 1, 2, 3, 4, 5
  union all
  -- 'step': the pulse and the fight clock, between two readings in a row.
  select 'step', s.event_id, s.reading, s.union_id, m.uid, sum(m.amount - m.last_amount)
  from steps_shown s join live_members m on m.row_id = s.row_id and m.last_reading = s.last_reading
  group by 1, 2, 3, 4, 5
),
-- Each comparison: an old rule's figure at one reading, and the new ranges that replace it.
compared as (
  select r.rule, d.event_id, 'Start to End' as label, m.window_n, m.first_id as from_id, m.last_id as to_id
  from done d join marks m using (event_id)
  cross join (values ('total'), ('turnout'), ('share'), ('matchup'), ('movers'), ('range')) as r(rule)
  where r.rule <> 'matchup' or d.windows = 1
  union all
  select l.rule, r.event_id, r.key, r.window_n, m.first_id, r.reading
  from readings r join marks m using (event_id, window_n)
  cross join (values ('live'), ('live_turnout')) as l(rule)
  where r.phase = 'sample' and m.first_id is not null
  union all
  select 'step', r.event_id, r.key, r.window_n, p.reading, r.reading
  from readings r
  join readings p on p.event_id = r.event_id and p.window_n = r.window_n and p.pos = r.pos - 1
  where r.phase = 'sample'
),
old_parts as (
  select rule, event_id, 'Start to End' as label, union_id, uid, amount from event_parts
  union all
  select 'total', event_id, 'Start to End', union_id, -1, amount from total_rest where amount <> 0
  union all
  select p.rule, p.event_id, r.key, p.union_id, p.uid, p.amount
  from live_parts p join readings r on r.reading = p.reading
),
old_shown as (
  select 'total' as rule, event_id, 'Start to End' as label, union_id from total_shown
  union select rule, event_id, label, union_id from old_parts
  union select 'live', s.event_id, r.key, s.union_id from live_shown s join readings r using (reading)
),
personal(rule) as (values ('movers'), ('range')),
new_parts as (
  select c.rule, c.event_id, c.label, l.union_id, l.uid, l.gain as amount
  from compared c join roll l on l.from_id = c.from_id and l.to_id = c.to_id and l.counts
  where c.rule not in (select rule from personal)
  union all
  select c.rule, c.event_id, c.label, a.in_to[1], a.uid, a.gain
  from compared c join answers a on a.from_id = c.from_id and a.to_id = c.to_id and a.gain is not null
  where c.rule in (select rule from personal)
),
parts as materialized (
  select rule, event_id, label, union_id, uid, sum(old) as old, sum(new) as new
  from (
    select rule, event_id, label, union_id, uid, amount as old, 0 as new from old_parts
    union all select rule, event_id, label, union_id, uid, 0, amount from new_parts
  ) p group by 1, 2, 3, 4, 5
),
-- What is true of each person in an alliance over every range of a comparison.
facts as (
  select c.rule, c.event_id, c.label, r.union_id, l.uid,
    bool_or(l.status = 'two_lists') as two, bool_or(l.status = 'fell') as fell,
    bool_or(l.status in ('unknown', 'never')) as no_value,
    bool_or(l.status in ('switched', 'not_newer')) as moved,
    bool_or(l.n_from = 0) as joined, bool_or(l.n_to = 0) as went
  from compared c
  join pair_rows r on r.from_id = c.from_id and r.to_id = c.to_id
  join roll l on array[l.from_id, l.to_id, l.union_id] = array[r.from_id, r.to_id, r.union_id]
  group by 1, 2, 3, 4, 5
),
people_facts as (
  select c.rule, c.event_id, c.label, a.uid,
    bool_or(a.status = 'not_read') as unread, bool_or(a.status = 'two_lists') as two,
    bool_or(a.status = 'fell') as fell, bool_or(a.status in ('unknown', 'never')) as no_value,
    bool_or(a.status in ('switched', 'not_newer')) as moved,
    bool_or(a.status = 'only_later') as joined, bool_or(a.status = 'only_earlier') as went
  from compared c join answers a on a.from_id = c.from_id and a.to_id = c.to_id
  where c.rule in (select rule from personal)
  group by 1, 2, 3, 4
),
alliance_facts as (
  select c.rule, c.event_id, c.label, r.union_id,
    bool_or(r.f_row is null or r.t_row is null) as unread, bool_or(s.why = 'not_read') as any_unread
  from compared c
  join pair_rows r on r.from_id = c.from_id and r.to_id = c.to_id
  join state s on s.from_id = c.from_id and s.to_id = c.to_id
  group by 1, 2, 3, 4
),
-- The old movers also left out a member whose might is missing.
no_might as (
  select distinct event_id, uid from sides where power is null
),
causes as (
  select p.rule, p.event_id, p.label, p.union_id, p.uid, p.old, p.new, p.old - p.new as change,
    case
      when p.old = p.new then null
      when p.uid = -1 or a.union_id is null then 'unexplained'
      when a.unread or o.union_id is null then 'missing_alliance'
      when p.rule in (select rule from personal) then case
        when q.unread then 'missing_alliance'
        when q.two then 'duplicate'
        when q.fell then 'conflict'
        when q.no_value or p.rule = 'movers' and m.uid is not null then 'null'
        when a.any_unread then 'missing_alliance'
        when s.windows > 1 then 'windows'
        when q.joined then 'join'
        when q.went then 'leave'
        else 'unexplained' end
      when f.two then 'duplicate'
      when f.fell then 'conflict'
      when f.no_value then 'null'
      when f.moved then 'switch'
      when f.joined then 'join'
      when f.went then 'leave'
      when s.windows > 1 then 'windows'
      else 'unexplained' end as cause
  from parts p
  join shape s using (event_id)
  left join alliance_facts a using (rule, event_id, label, union_id)
  left join old_shown o using (rule, event_id, label, union_id)
  left join facts f on (f.rule, f.event_id, f.label, f.union_id, f.uid)
    = (p.rule, p.event_id, p.label, p.union_id, p.uid)
  left join people_facts q on (q.rule, q.event_id, q.label, q.uid) = (p.rule, p.event_id, p.label, p.uid)
  left join no_might m on array[m.event_id, m.uid] = array[p.event_id, p.uid]
),
differences as materialized (
  select rule, event_id, label, union_id, sum(old) as old, sum(new) as new,
    coalesce(sum(change) filter (where cause = 'join'), 0) as joins,
    coalesce(sum(change) filter (where cause = 'leave'), 0) as leaves,
    coalesce(sum(change) filter (where cause = 'switch'), 0) as switches,
    coalesce(sum(change) filter (where cause = 'null'), 0) as nulls,
    coalesce(sum(change) filter (where cause = 'conflict'), 0) as conflicts,
    coalesce(sum(change) filter (where cause = 'duplicate'), 0) as duplicates,
    coalesce(sum(change) filter (where cause = 'windows'), 0) as windows,
    coalesce(sum(change) filter (where cause = 'missing_alliance'), 0) as missing,
    coalesce(sum(change) filter (where cause = 'unexplained'), 0) as unexplained,
    count(*) filter (where cause = 'unexplained') as unexplained_people,
    count(*) filter (where cause is not null) as people
  from causes group by 1, 2, 3, 4
),
-- ---------------------------------------------------------------------------------------------------------
-- The check's rows, the values and the readings
-- ---------------------------------------------------------------------------------------------------------
ends as (
  select r.event_id, r.window_n, r.reading, trunc(extract(epoch from r.done_at) * 1000)::bigint as done_ms,
    (select count(*) from plan p where p.event_id = r.event_id and p.window_n = r.window_n) as planned
  from readings r where r.phase = 'after'
),
checked as (
  select e.*, l.data from ends e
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
live_targets as (
  select distinct c.from_id, c.to_id from compared c
),
report as (
  select 1 as section, 'check' as part, coalesce(c.event_id::text, '') || ' w' || c.window_n as item,
    json_build_object('result', coalesce(c.data ->> 'result', 'no row'), 'reason', c.data ->> 'reason',
      'planned_now', c.planned, 'planned', (c.data ->> 'ranges_planned')::int,
      'compared', (c.data ->> 'ranges')::int, 'members', (c.data ->> 'members')::int,
      'statuses', c.data -> 'statuses', 'mismatches', c.data -> 'mismatches') as detail
  from checked c
  union all
  select 2, 'proof', 'all', json_build_object(
    'ends', (select count(*) from ends),
    'passed_in_full', (
      select count(*) from checked
      where data ->> 'result' = 'pass' and planned > 0 and (data ->> 'ranges')::int = planned
        and (data ->> 'ranges_planned')::int = planned
    ),
    'old_figures_compared', (select count(*) from differences),
    'old_rules_compared', (select count(distinct rule) from differences),
    'changed', (select count(*) from differences where old <> new or people > 0),
    'unexplained', (select count(*) from differences where unexplained <> 0 or unexplained_people > 0),
    'amounts_that_do_not_add_up', (
      select count(*) from differences
      where old - new <> joins + leaves + switches + nulls + conflicts + duplicates + windows + missing + unexplained
    ),
    'never_sent_members', (select count(*) from never_sent),
    'never_sent_with_kills_elsewhere', (select count(distinct uid) from elsewhere),
    'never_sent_above_1000_elsewhere', (select count(distinct uid) from elsewhere where kills > 1000)
  )
  union all
  select 3, 'values', e.event_id || ' w' || e.window_n, json_build_object(
    'listings', count(*), 'conflicting_values', count(*) filter (where j.clash),
    'members_with_a_conflict', count(distinct j.uid) filter (where j.clash),
    'missing_values', count(*) - count(j.kills),
    'members_never_sent', count(distinct j.uid) filter (where not j.ever)
  )
  from ends e join judged j using (event_id, window_n) group by e.event_id, e.window_n
  union all
  select 4, 'readings', g.event_id || ' w' || g.window_n, json_build_object(
    'samples', count(*) filter (where r.phase = 'sample'),
    'incomplete_samples', count(*) filter (where r.phase = 'sample' and cardinality(g.absent) > 0),
    'samples_more_than_5_min_apart', count(*) filter (where r.phase = 'sample' and (
      select max(u.at) - min(u.at) > 300000 from usable u where u.reading = r.reading)),
    'ranges', (
      select count(*) from live_targets t join state s using (from_id, to_id)
      where s.event_id = g.event_id and s.window_n = g.window_n
    ),
    'ranges_with_no_comparison', (
      select count(*) from live_targets t join state s using (from_id, to_id)
      where s.event_id = g.event_id and s.window_n = g.window_n and s.why is not null and not exists (
        select from links l join state x on x.from_id = l.a_id and x.to_id = l.b_id and x.why is null
        where l.from_id = t.from_id and l.to_id = t.to_id
      )
    )
  )
  from gaps g join readings r using (event_id, window_n, reading, pos) group by g.event_id, g.window_n
  union all
  select 5, 'rule', d.rule, json_build_object('figures', count(*),
    'changed', count(*) filter (where d.old <> d.new or d.people > 0), 'old', sum(d.old), 'new', sum(d.new),
    'unexplained', count(*) filter (where d.unexplained <> 0 or d.unexplained_people > 0))
  from differences d group by d.rule
  union all
  select 6, 'difference', d.rule || ' | event ' || d.event_id || ' | ' || d.label || ' | '
      || coalesce((
        select a.tag from alliance_snapshots a join snapshots s on s.id = a.snapshot_id
        where s.event_id = d.event_id and a.union_id = d.union_id and a.tag is not null
        order by a.id desc limit 1
      ), 'no tag'),
    json_build_object('old', d.old, 'new', d.new, 'old_minus_new', d.old - d.new, 'joins', d.joins,
      'leaves', d.leaves, 'switches', d.switches, 'nulls', d.nulls, 'conflicts', d.conflicts,
      'duplicates', d.duplicates, 'windows', d.windows, 'missing_alliance', d.missing,
      'unexplained', d.unexplained, 'members_behind_it', d.people)
  from differences d where d.old <> d.new or d.people > 0
)
select part, item, detail from report order by section, item;

commit;
