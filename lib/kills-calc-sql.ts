// The calculation in the independent SQL of kills gained (D173, issue 929): see lib/kills-check-sql.ts, whose
// plan comes first. Removed with the check.

/**
 * A join on a pair and a uid compares the whole key as one array: the planner expects one row per pair and
 * would otherwise match every uid with every other. Run it with `enable_nestloop` off, for the same reason.
 * Common table expressions after KILLS_PLAN_SQL and one named
 * `targets(event_id, window_n, from_id, to_id)`: everything kills gained says about each target, and about
 * the nearby ranges it shows. Two readings' ids name a pair.
 */
export const KILLS_CALC_SQL = `sought as (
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
)`;

/** After both: one row per target, with everything the check compares, and no name. */
export const KILLS_ANSWER_SQL = `select json_build_object(
  'state', (
    select json_build_array(s.why, s.f_min, s.f_max, s.t_min, s.t_max, s.no_from, s.no_to, s.alliances,
      case when not s.why && array['times_apart', 'overlap'] then (
        select sum(f.gain) from figures f where f.from_id = t.from_id and f.to_id = t.to_id
      ) end,
      (select count(f.gain) from figures f where f.from_id = t.from_id and f.to_id = t.to_id))
    from state s where s.from_id = t.from_id and s.to_id = t.to_id
  ),
  'links', (
    select coalesce(json_agg(json_build_array(l.kind, l.a_key, l.b_key) order by l.kind), '[]')
    from links l
    join state s on s.from_id = l.a_id and s.to_id = l.b_id and cardinality(s.why) = 0
    join state own on own.from_id = t.from_id and own.to_id = t.to_id and cardinality(own.why) > 0
    where l.from_id = t.from_id and l.to_id = t.to_id
  ),
  'alliances', (
    select coalesce(json_agg(json_build_array(f.union_id, f.f_at, f.t_at, f.gain, f.most, f.counted,
      f.unresolved, f.never, f.joined, f.left_n, f.gainers, f.top5, p.best, p.worst, f.split, (
        select coalesce(json_agg(json_build_array(n.kind, n.a_key, n.b_key, n.a_at, n.b_at, g.gain)
          order by n.kind), '[]')
        from near n
        join figures g on g.from_id = n.a_id and g.to_id = n.b_id and g.union_id = n.union_id
        where n.from_id = f.from_id and n.to_id = f.to_id and n.union_id = f.union_id
      ))), '[]')
    from figures f
    left join places p on p.from_id = f.from_id and p.to_id = f.to_id and p.kind = 'alliance'
      and p.id = f.union_id
    where f.from_id = t.from_id and f.to_id = t.to_id
  ),
  'members', (
    select coalesce(json_agg(json_build_array(a.uid, a.in_from, a.in_to, a.status, a.gain, a.most,
      p.best, p.worst)), '[]')
    from answers a
    left join places p on p.from_id = a.from_id and p.to_id = a.to_id and p.kind = 'member' and p.id = a.uid
    where a.from_id = t.from_id and a.to_id = t.to_id
  ),
  'own', (
    select coalesce(json_agg(json_build_array(x.union_id || ':' || a.uid, p.best, p.worst,
      case when not f.read or cardinality(s.why) = 0 then 0
        when not x.union_id = any(a.in_to) then 2
        when x.union_id = any(a.in_from) and a.status in ('counted', 'two_lists', 'unknown', 'fell') then 0
        else 1 end,
      case when f.read then coalesce(p.best, 1000000000) else 0 end,
      case when f.read then coalesce(p.worst, 1000000000) else coalesce(-a.gain, 1000000000000000) end
    )), '[]')
    from answers a
    join state s using (from_id, to_id)
    cross join lateral (select distinct u from unnest(a.in_from || a.in_to) as u) as x(union_id)
    join figures f on array[f.from_id, f.to_id, f.union_id] = array[a.from_id, a.to_id, x.union_id]
    left join places p on p.from_id = a.from_id and p.to_id = a.to_id
      and p.kind = 'own ' || x.union_id and p.id = a.uid
    where a.from_id = t.from_id and a.to_id = t.to_id
  )
) as answer
from targets t`;
