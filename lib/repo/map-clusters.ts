// The alliances' centres on a map (issue 817, D163 amendment 2026-11-28; D187): for each alliance of a set,
// its tag, its member count and the centre of its members' places, from the stored daily rosters of one
// server day (no upstream call). The desk reads every alliance but its own; a war room reads its accepted
// alliances, the viewer's own included. The centre is averaged in the database, so no member's place, name
// or uid leaves it, and it is never stored.
import { sql } from "drizzle-orm";

import type { Db } from "../db";

/** The fewest placed members a cluster is drawn for: a mean of one or two places would show (or nearly
 * show) one member's own place. */
export const MIN_PLACED = 3;

/** An alliance on the map: its id (a room names its row by it, never by its tag), its tag, its members, and
 * the mean of their places in map squares. */
export interface MapCluster {
  unionId: number;
  tag: string;
  members: number;
  x: number;
  y: number;
}

/** The alliances a map reads: every one but `not` (the desk's other alliances), or those `in` the list (a
 * war room's accepted alliances). */
export type ClusterSet = { not: number } | { in: readonly number[] };

/**
 * The clusters of the alliances `which` names from the newest server day on or before `day` that has a usable roster
 * with raw_json, with that roster's newest time; none when there is no such day. One statement, bounded by
 * the day (daily_rosters_day_union_unique, D149). A member counts when the roster lists its uid and sent
 * both x and y as numbers. An alliance with fewer than MIN_PLACED placed members has no cluster.
 */
export async function mapClusters(
  db: Db,
  which: ClusterSet,
  day: string,
): Promise<{ at: Date | null; clusters: MapCluster[] }> {
  if ("in" in which && which.in.length === 0) return { at: null, clusters: [] };
  const alliances =
    "not" in which
      ? sql`r.union_id <> ${which.not}`
      : sql`r.union_id in (${sql.join(
          which.in.map((id) => sql`${id}`),
          sql`, `,
        )})`;
  const result = await db.execute<{
    union_id: string | number;
    tag: string;
    members: number;
    x: number;
    y: number;
    at: string | Date | null;
  }>(sql`
    with d as (
      select max(read_day) as day from daily_rosters
      where read_day <= ${day} and is_fresh and error is null and raw_json is not null
    ), placed as (
      select r.union_id, coalesce(r.tag, r.name) as tag, r.member_count, r.source_updated_at,
        case when jsonb_typeof(m->'x') = 'number' and jsonb_typeof(m->'y') = 'number'
          and exists (select 1 from unnest(r.member_uids) u where to_jsonb(u) = m->'uid')
          then 1 end as ok,
        case when jsonb_typeof(m->'x') = 'number' then (m->>'x')::float8 end as x,
        case when jsonb_typeof(m->'y') = 'number' then (m->>'y')::float8 end as y
      from daily_rosters r
      cross join lateral jsonb_array_elements(r.raw_json->'members') m
      where r.read_day = (select day from d) and ${alliances}
        and r.is_fresh and r.error is null and r.member_count > 0
    )
    select union_id, tag, member_count as members, avg(x) filter (where ok = 1) as x,
      avg(y) filter (where ok = 1) as y, max(source_updated_at) as at
    from placed
    where tag is not null
    group by union_id, tag, member_count
    having count(ok) >= ${MIN_PLACED}
    order by tag`);
  const times = result.rows.flatMap((r) => (r.at ? [new Date(r.at).getTime()] : []));
  return {
    at: times.length > 0 ? new Date(Math.max(...times)) : null,
    clusters: result.rows.map((r) => ({
      unionId: Number(r.union_id),
      tag: r.tag,
      members: Number(r.members),
      x: Number(r.x),
      y: Number(r.y),
    })),
  };
}
