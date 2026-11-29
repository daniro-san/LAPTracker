// The independent SQL of kills gained (D173, issue 929), written from the decision and not from the reader: it
// reads the stored tables only and shares no constant, helper or query with lib/kills*.ts or
// lib/queries/kills*.ts. lib/kills-check.ts compares it with the real reader. scripts/kills-proof.sql holds both
// texts word for word for the read-only proof (lib/kills-proof.test.ts fails when they differ), so change them
// together. Removed with the check after the first live event (issue 929, PR G).

/**
 * Common table expressions after one named `picked(event_id, window_n)`: the finished readings, their usable
 * rows, every stored row off the event's list, every listing with whether another value contradicts it, and `plan`, the ranges the check must cover.
 * The server's clock is UTC−2.
 */
export const KILLS_PLAN_SQL = `readings as (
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
)`;

/** After KILLS_PLAN_SQL, for one window: what the check must compare, and which stored readings it uses. */
export const KILLS_SCOPE_SQL = `select json_build_object(
  'kinds', (select json_agg(json_build_array(k.kind, k.plan_n, k.reason) order by k.n) from kinds k),
  'plan', (
    select coalesce(json_agg(json_build_array(p.n, p.from_key, p.to_key) order by p.n), '[]') from plan p
  ),
  'off_list', (select count(*) from off_list),
  'snapshots', (
    select coalesce(json_agg(json_build_array(
      s.id, s.status, trunc(extract(epoch from s.finished_at) * 1000)::bigint
    ) order by s.id), '[]')
    from readings r join snapshots s on s.id = r.reading
  ),
  'readings', (
    select coalesce(json_agg(json_build_array(r.key, x.ids, x.lo, x.hi,
      x.n > 0 and x.n = (select count(*) from expected) and x.hi - x.lo <= 300000, r.phase,
      (select trunc(extract(epoch from s.slot_at) * 1000)::bigint from snapshots s where s.id = r.reading)
    ) order by r.pos), '[]')
    from readings r
    cross join lateral (
      select coalesce(json_agg(u.union_id order by u.union_id), '[]') as ids, count(*) as n,
        min(u.at) as lo, max(u.at) as hi
      from usable u where u.reading = r.reading
    ) x
  ),
  'end', (select r.key from closing c join readings r on r.reading = c.last_id),
  'after', (select json_build_array(r.reading, r.key) from readings r where r.phase = 'after'),
  'end_failed', exists (
    select from readings r
    where r.phase = 'after' and r.reading not in (select u.reading from usable u)
  ),
  'newest', not exists (
    select from picked p
    join snapshots s on s.event_id = p.event_id and s.window_n > p.window_n and s.status <> 'running'
  ),
  'matchup', exists (
    select from picked p
    join events e on e.id = p.event_id and not e.manual
    join kvk_opponents k on k.event_at = e.event_at_utc
  )
) as scope`;

/** After KILLS_PLAN_SQL: each two readings in a row, as `targets` for KILLS_CALC_SQL. */
export const KILLS_PAIRS_SQL = `select a.event_id, a.window_n, a.reading as from_id, b.reading as to_id
  from readings a
  join readings b on b.event_id = a.event_id and b.window_n = a.window_n and b.pos = a.pos + 1`;

/**
 * For an End with no planned range: how many usable rows its window's finished samples and After have. It
 * stands alone and reads the stored tables itself, so a mistake in the plan can't hide a row from it.
 */
export const killsUsableSql = (
  eventId: number,
  window: number,
) => `select count(*)::int as usable_rows
  from events e
  join snapshots s on s.event_id = e.id
  join alliance_snapshots a on a.snapshot_id = s.id
  where e.id = ${eventId} and s.window_n = ${window} and s.phase <> 'before' and s.status <> 'running'
    and a.union_id = any(e.alliance_ids)
    and a.error is null and a.is_fresh and a.source_updated_at is not null`;
