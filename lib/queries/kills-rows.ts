// The selects behind lib/queries/kills.ts (D173, issue 929) and lib/queries/kills-steps.ts, the only modules that import this one.
// Each takes the transaction it must run in. Every answer is JSON, so its numbers don't depend on the driver.
// Columns read: ids, the alliance's tag, name and total kills, the tracker's time, and each member's uid, name
// and kills, and in `readMembers` their might (issue 920). raw_json and the map-place arrays are never read.
import { and, eq, sql, type SQL } from "drizzle-orm";

import type { Db } from "../db";
import type { KillsHistory, KillsInput, KillsListing, KillsRow } from "../kills";
import type { SnapshotPhase } from "../repo";
import { events } from "../schema";
import { publicEvent } from "./visibility";

export type Tx = Pick<Db, "execute">;

/** Epoch ms, as a JavaScript date has it: two times are the same to SQL and to lib/kills.ts alike. */
const ms = (column: string) => sql.raw(`floor(extract(epoch from ${column}) * 1000)::bigint`);

/** A usable row without its members; `id` is the alliance_snapshots row's. */
export type Head = Omit<KillsRow, "members"> & { id: number };
/** One reading: `slotAt` is a sample's slot, epoch ms. */
export interface Found {
  key: string;
  kind: SnapshotPhase;
  window: number;
  slotAt: number | null;
  finished: boolean;
  rows: Head[];
}
export interface Index {
  expected: number[];
  labels: KillsInput["labels"];
  /** The event's finished readings, in time order. */
  readings: Found[];
  unfinished: string[];
  /** Each window's planned After; null for a manual round, which has none. */
  windows: { window: number; afterAt: number | null }[];
}

interface StoredRead {
  phase: SnapshotPhase;
  running: boolean;
  slot: number | null;
  window: number;
  between: boolean;
  rows: [id: number, unionId: number, at: number, string | null, string | null, number | null][];
}

const ORDER: Record<SnapshotPhase, number> = { before: 0, sample: 1, after: 2 };

function keyOf({ phase, slot, window, between }: StoredRead): string {
  if (phase === "sample") return `${new Date(slot ?? 0).toISOString().slice(0, 16)}Z`;
  const name = phase === "before" ? "start" : "end";
  return between ? `w${window}-${name}` : name;
}

const headOf = ([id, unionId, at, tag, name, totalKills]: StoredRead["rows"][number]): Head => ({
  id,
  unionId,
  at,
  tag,
  name,
  totalKills,
});

/** One select: the public event's list, labels, readings and usable expected rows; null when not public. */
export async function readIndex(tx: Tx, eventId: number): Promise<Index | null> {
  const found = await tx.execute<{
    found: {
      expected: number[];
      labels: [number, string | null, string | null][];
      reads: StoredRead[];
      windows: [n: number, afterAt: number | null][];
    };
  }>(sql`
    select json_build_object(
      'expected', to_json(${events.allianceIds}),
      'labels', (
        select coalesce(json_agg(json_build_array(l.union_id, l.tag, l.name)), '[]'::json)
        from alliances l where l.union_id = any(${events.allianceIds})
      ),
      'windows', coalesce(
        (
          select json_agg(json_build_array(
            w.n, case when not ${events.manual} then ${ms("w.after_at")} end
          ) order by w.n)
          from event_windows w where w.event_id = ${events.id}
        ),
        json_build_array(json_build_array(
          1, case when not ${events.manual} then ${ms("events.after_at")} end
        ))
      ),
      'reads', (
        select coalesce(json_agg(json_build_object(
          'phase', s.phase, 'running', s.status = 'running', 'slot', ${ms("s.slot_at")},
          'window', s.window_n, 'between', s.between_windows,
          'rows', (
            select coalesce(json_agg(json_build_array(
              a.id, a.union_id, ${ms("a.source_updated_at")}, a.tag, a.name, a.total_kills
            )), '[]'::json)
            from alliance_snapshots a
            where a.snapshot_id = s.id and s.status <> 'running' and a.error is null
              and a.is_fresh and a.source_updated_at is not null
              and a.union_id = any(${events.allianceIds})
          )
        )), '[]'::json)
        from snapshots s where s.event_id = ${events.id}
      )
    ) as found
    from ${events} where ${and(eq(events.id, eventId), publicEvent)}`);
  const stored = found.rows[0]?.found;
  if (!stored) return null;
  const readings = stored.reads
    .map((r): Found => ({
      key: keyOf(r),
      kind: r.phase,
      window: r.window,
      slotAt: r.slot,
      finished: !r.running,
      rows: r.rows.map(headOf),
    }))
    .sort(
      (a, b) =>
        a.window - b.window || ORDER[a.kind] - ORDER[b.kind] || (a.slotAt ?? 0) - (b.slotAt ?? 0),
    );
  const finished = readings.filter((r) => r.finished);
  return {
    expected: stored.expected,
    // The event's own newest label, else the ranks board's.
    labels: new Map([
      ...stored.labels.map(([id, tag, name]) => [id, { tag, name }] as const),
      ...finished.flatMap((r) =>
        r.rows.map(({ unionId, tag, name }) => [unionId, { tag, name }] as const),
      ),
    ]),
    readings: finished,
    unfinished: readings.filter((r) => !r.finished).map((r) => r.key),
    windows: stored.windows.map(([window, afterAt]) => ({ window, afterAt })),
  };
}

/** A list of integers as one array value; a value is always one parameter, however long the list. */
export const list = (ids: readonly number[]) => sql`${`{${ids.join(",")}}`}::bigint[]`;

/** Every listing in these alliance rows, from a sample's arrays or an End's member rows; `uid`: only theirs. */
export const listings = (ids: readonly number[], uid?: number): SQL => sql`
  select a.id, a.snapshot_id, s.window_n, ${ms("a.source_updated_at")} as at, u.uid, u.kills
  from alliance_snapshots a
  join snapshots s on s.id = a.snapshot_id and s.phase = 'sample'
  cross join lateral unnest(a.member_uids, a.member_kills) as u(uid, kills)
  where a.id = any(${list(ids)}) and u.uid is not null
    ${uid === undefined ? sql`` : sql`and ${uid} = any(a.member_uids) and u.uid = ${uid}`}
  union all
  select a.id, a.snapshot_id, s.window_n, ${ms("a.source_updated_at")} as at, m.uid, m.kills
  from alliance_snapshots a
  join snapshots s on s.id = a.snapshot_id and s.phase <> 'sample'
  join member_snapshots m on m.alliance_snapshot_id = a.id
  where a.id = any(${list(ids)})
    ${uid === undefined ? sql`` : sql`and m.uid = ${uid}`}`;

export type Listed = [rowId: number, kills: number | null];

/** Row ids back to the listings lib/kills.ts knows. */
function toListings(readings: readonly Found[], stored: readonly Listed[]): KillsListing[] {
  const heads = new Map(
    readings.flatMap((r) =>
      r.rows.map(({ id, unionId, at }) => [id, { reading: r.key, unionId, at }] as const),
    ),
  );
  return stored.flatMap(([id, kills]) => {
    const head = heads.get(id);
    return head ? [{ ...head, kills }] : [];
  });
}

/**
 * One select: each window's history (`KillsHistory`). Sorted by time, then value, a uid's neighbours show
 * every conflict: a fall somewhere means a fall between two neighbours, or two values at one time.
 */
export async function readHistory(
  tx: Tx,
  readings: readonly Found[],
): Promise<Map<number, KillsHistory>> {
  const ids = readings.flatMap((r) => r.rows.map((row) => row.id));
  const { rows } = await tx.execute<{ window_n: number; uid: string; listed: Listed[] }>(sql`
    with listed as materialized (${listings(ids)}),
    seen as (
      select window_n, uid, snapshot_id, at, kills, lag(at) over w as last_at, lag(kills) over w as last
      from listed window w as (partition by window_n, uid order by at, kills)
    ),
    unusual as (
      select window_n, uid from seen group by window_n, uid
      having bool_or(kills is null) or bool_or(kills < last) or bool_or(at = last_at and kills <> last)
        or count(*) > count(distinct snapshot_id)
    )
    select l.window_n, l.uid, json_agg(json_build_array(l.id, l.kills)) as listed
    from listed l join unusual using (window_n, uid)
    group by l.window_n, l.uid`);
  const out = new Map<number, Map<number, KillsListing[]>>();
  for (const r of rows) {
    const own = out.get(Number(r.window_n)) ?? new Map<number, KillsListing[]>();
    out.set(Number(r.window_n), own.set(Number(r.uid), toListings(readings, r.listed)));
  }
  return out;
}

/** One select: the members of these alliance rows, by row id, with their might (issue 920). */
export async function readMembers(
  tx: Tx,
  ids: readonly number[],
): Promise<Map<number, KillsRow["members"]>> {
  const { rows } = await tx.execute<{
    id: number;
    members: [uid: number, name: string | null, kills: number | null, might: number | null][];
  }>(sql`
    select a.id,
      coalesce(json_agg(json_build_array(m.uid, m.name, m.kills, m.might)), '[]'::json) as members
    from alliance_snapshots a
    join snapshots s on s.id = a.snapshot_id
    cross join lateral (
      select u.uid, u.name, u.kills, u.might
      from unnest(a.member_uids, a.member_names, a.member_kills, a.member_power)
        as u(uid, name, kills, might)
      where s.phase = 'sample' and u.uid is not null
      union all
      select ms.uid, ms.name, ms.kills, ms.power from member_snapshots ms
      where s.phase <> 'sample' and ms.alliance_snapshot_id = a.id
    ) m
    where a.id = any(${list(ids)})
    group by a.id`);
  return new Map(
    rows.map((r) => [
      Number(r.id),
      r.members.map(([uid, name, kills, might]) => ({ uid, name: name ?? "", kills, might })),
    ]),
  );
}

export type Sum = { counted: number; gain: number };
/** Two rows of one alliance, and with `within` its rows at the range whose members alone count (issue 1124). */
export type RowPair = { from: number; to: number; within?: readonly [number, number] };

/**
 * One select: for each pair of rows of one alliance, the gains of its members outside every history; with
 * `within`, only of those also in its two rows there.
 */
export async function readOrdinary(
  tx: Tx,
  pairs: readonly RowPair[],
  histories: ReadonlyMap<number, KillsHistory>,
): Promise<Map<number, Sum>> {
  const unusual = [...histories].flatMap(([window, own]) =>
    [...own.keys()].map((uid) => ({ window, uid })),
  );
  const ids = [...new Set(pairs.flatMap((p) => [p.from, p.to, ...(p.within ?? [])]))];
  const within = pairs.some((p) => p.within);
  // A pair with no `within` keeps its own two rows, so the joins leave it as it is.
  const keep = (i: 0 | 1) => list(pairs.map((p) => p.within?.[i] ?? (i === 0 ? p.from : p.to)));
  const { rows } = await tx.execute<{ n: number } & Sum>(sql`
    with pairs as (
      select * from unnest(
        ${list(pairs.map((_, i) => i))}, ${list(pairs.map((p) => p.from))}, ${list(pairs.map((p) => p.to))},
        ${keep(0)}, ${keep(1)}
      ) as p(n, from_id, to_id, within_from, within_to)
    ),
    unusual as (
      select * from unnest(
        ${list(unusual.map((u) => u.window))}, ${list(unusual.map((u) => u.uid))}
      ) as u(window_n, uid)
    ),
    listed as materialized (
      select l.id, l.uid, l.kills from (${listings(ids)}) l
      where not exists (select from unusual u where u.window_n = l.window_n and u.uid = l.uid)
    )
    select p.n::int, count(*)::int as counted, sum(t.kills - f.kills)::float8 as gain
    from pairs p
    join listed f on f.id = p.from_id
    join listed t on t.id = p.to_id and t.uid = f.uid
    ${
      within
        ? sql`join listed wf on wf.id = p.within_from and wf.uid = f.uid
    join listed wt on wt.id = p.within_to and wt.uid = f.uid`
        : sql``
    }
    group by p.n`);
  return new Map(
    rows.map((r) => [Number(r.n), { counted: Number(r.counted), gain: Number(r.gain) }]),
  );
}
