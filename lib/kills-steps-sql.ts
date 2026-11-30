// The independent SQL of players' timelines (D173, issue 929), written from the decision and not from the module:
// see lib/kills-check-sql.ts. Removed with the check.

/**
 * After `with recursive picked(...)` of one window, KILLS_PLAN_SQL and `targets`: for each target and player
 * with a step, `[from key, to key, uid, md5]`. The md5 is of the player's steps, each as from key, to key, from
 * time, to time, gain, switched, largest. It is compared in memory and never stored (lib/kills-compare.ts).
 * - `spots`: each player's safe listings (known, not contradicted, listed once in the reading).
 * - `hops`: the pairs with a known gain: later data, and no row of the second alliance at the first reading
 *   that is as new.
 * - `walk`: from a start, the last reading with a known gain is the goal. Each next stop is the first reading
 *   known both from the last stop and to the goal, else the goal; the walk starts again at the goal.
 */
export const KILLS_STEPS_SQL = `spots as materialized (
  select * from (
    select j.uid, r.pos::int as pos, r.key, j.reading, j.union_id, j.at, j.kills, j.clash,
      count(*) over (partition by j.reading, j.uid) as listings
    from judged j join readings r on r.reading = j.reading
  ) l where listings = 1 and kills is not null and not clash
),
hops as materialized (
  select a.uid, a.pos as a, b.pos as b
  from spots a
  join spots b on b.uid = a.uid and b.pos > a.pos and b.at > a.at
  left join usable u on array[u.reading, u.union_id] = array[a.reading, b.union_id]
  where u.at is null or u.at < b.at
),
onward as materialized (
  select uid, a, array_agg(b) as nexts, max(b) as far from hops group by 1, 2
),
back as materialized (
  select uid, b, array_agg(a) as prevs from hops group by 1, 2
),
wanted as (
  select row_number() over ()::int as n, f.key as from_key, l.key as to_key, f.pos as lo, l.pos as hi
  from targets t
  join readings f on f.reading = t.from_id
  join readings l on l.reading = t.to_id
),
starts as materialized (
  select n, uid, array_agg(a order by a) as froms, array_agg(goal order by a) as goals
  from (
    select w.n, o.uid, o.a, case when o.far <= w.hi then o.far
      else (select max(x) from unnest(o.nexts) as x where x <= w.hi) end as goal
    from wanted w join onward o on o.a between w.lo and w.hi
  ) g
  where goal is not null group by 1, 2
),
walk(n, uid, here, goal, a) as (
  select n, uid, froms[1], goals[1], null::int from starts
  union all
  select w.n, w.uid, x.here, x.goal, x.a
  from walk w
  join starts s on array[s.n, s.uid] = array[w.n, w.uid]
  left join onward o on array[o.uid, o.a] = array[w.uid, w.here]
  left join back k on array[k.uid, k.b] = array[w.uid, w.goal]
  cross join lateral (
    (
      select coalesce(min(y), w.goal) as here, w.goal as goal, w.here as a
      from unnest(o.nexts) as y where y < w.goal and y = any(k.prevs)
      having w.here < w.goal
    )
    union all
    (
      select q.f, q.g, null::int from unnest(s.froms, s.goals) as q(f, g)
      where w.here = w.goal and q.f >= w.here order by q.f limit 1
    )
  ) x
),
steps as (
  select w.n, w.uid, a.pos, a.key as from_key, b.key as to_key, a.at as from_at, b.at as to_at,
    b.kills - a.kills as gain, a.union_id <> b.union_id as switched
  from walk w
  join spots a on array[a.uid, a.pos] = array[w.uid, w.a]
  join spots b on array[b.uid, b.pos] = array[w.uid, w.here]
  where w.a is not null
),
lines as (
  select s.*, gain > 0 and gain = max(gain) over (partition by n, uid)
    and count(*) over (partition by n, uid, gain) = 1 as largest
  from steps s
)
select coalesce(json_agg(json_build_array(w.from_key, w.to_key, l.uid, l.hash)), '[]') as steps
from (
  select n, uid, md5(string_agg(concat_ws('|', from_key, to_key, from_at, to_at, gain,
    switched::int, largest::int), ',' order by pos)) as hash
  from lines group by n, uid
) l join wanted w on w.n = l.n`;
