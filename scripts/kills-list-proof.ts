// `tsx --env-file-if-exists=.env.local scripts/kills-list-proof.ts`: the read-only proof of `listGain` (D173,
// issue 929; PR C's release condition 4) on the stored lists of KvK opponents (`kvk_reads`) and raid sides
// (`raid_reads`). In one read-only repeatable-read transaction it compares, for every Start and End pair with
// both member lists, `listGain` with an independent SQL written from D173's rule, in memory. It prints counts
// only: never a figure, a uid, a tag or a name. `proven` needs at least one pair compared and no mismatch.
// Removed with the check (issue 929, PR G).
import { sql } from "drizzle-orm";

import type { Db } from "../lib/db";
import { listGain } from "../lib/kills";

/** Every Start and End pair with both lists: a KvK opponent's tag, or one raid side, under one text key. */
const PAIRS = `pairs as (
  select 'kvk' as source, s.id || '-' || e.id as key,
    s.member_uids as uids0, s.member_kills as kills0, e.member_uids as uids1, e.member_kills as kills1
  from kvk_reads s
  join kvk_reads e on e.opponent_id = s.opponent_id and e.tag = s.tag and e.phase = 'after'
  where s.phase = 'before' and s.error is null and e.error is null
    and s.member_uids is not null and e.member_uids is not null
  union all
  select 'raid', s.workspace_id || '-' || s.saturday || '-' || s.side,
    s.member_uids, s.member_kills, e.member_uids, e.member_kills
  from raid_reads s
  join raid_reads e on e.workspace_id = s.workspace_id and e.saturday = s.saturday and e.side = s.side
    and e.union_id = s.union_id and e.phase = 'end'
  where s.phase = 'start' and s.error is null and e.error is null
    and s.member_uids is not null and e.member_uids is not null
)`;

/**
 * D173's rule for two standalone lists, from the decision: a member in both lists counts when listed once in
 * each, with a value in each, and the later one not lower; the gain is the sum of those, none with nobody.
 */
const GAINS = `with ${PAIRS},
was as (
  select p.key, u.uid, count(*) as n, count(u.kills) as known, min(u.kills) as kills
  from pairs p, unnest(p.uids0, p.kills0) as u(uid, kills) where u.uid is not null group by p.key, u.uid
),
now as (
  select p.key, u.uid, count(*) as n, count(u.kills) as known, min(u.kills) as kills
  from pairs p, unnest(p.uids1, p.kills1) as u(uid, kills) where u.uid is not null group by p.key, u.uid
),
listed as (
  select was.key, (was.n = 1 and now.n = 1 and was.known = 1 and now.known = 1
      and now.kills >= was.kills) as ok, now.kills - was.kills as gain
  from was join now on now.key = was.key and now.uid = was.uid
)
select p.source, p.key, sum(l.gain) filter (where l.ok) as gain,
  count(l.key) filter (where l.ok) as counted, count(l.key) filter (where not l.ok) as unresolved
from pairs p left join listed l on l.key = p.key
group by p.source, p.key`;

type Lists = {
  key: string;
  uids0: unknown[];
  kills0: unknown[] | null;
  uids1: unknown[];
  kills1: unknown[] | null;
};
type Figures = { gain: number | null; counted: number; unresolved: number };

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const list = (uids: unknown[], kills: unknown[] | null) =>
  uids.map((uid, i) => ({ uid: Number(uid), name: "", kills: num(kills?.[i]) }));

export interface ListProof {
  pairs: { kvk: number; raid: number };
  compared: number;
  mismatches: number;
  proven: boolean;
}

/** Both sides on one database state, compared in memory; counts only. */
export async function listProof(db: Db): Promise<ListProof> {
  return db.transaction(
    async (tx) => {
      const lists = await tx.execute<Lists>(
        sql.raw(`with ${PAIRS} select key, uids0, kills0, uids1, kills1 from pairs`),
      );
      const sqlSide = await tx.execute<{
        source: string;
        key: string;
        gain: unknown;
        counted: unknown;
        unresolved: unknown;
      }>(sql.raw(GAINS));
      const bySql = new Map<string, Figures>(
        sqlSide.rows.map((r) => [
          r.key,
          { gain: num(r.gain), counted: Number(r.counted), unresolved: Number(r.unresolved) },
        ]),
      );
      let mismatches = 0;
      for (const r of lists.rows) {
        const ts = listGain(list(r.uids0, r.kills0), list(r.uids1, r.kills1));
        const other = bySql.get(r.key);
        const same =
          other !== undefined &&
          other.gain === ts.gain &&
          other.counted === ts.counted &&
          other.unresolved === ts.unresolved;
        if (!same) mismatches++;
      }
      const count = (source: string) => sqlSide.rows.filter((r) => r.source === source).length;
      const compared = lists.rows.length;
      return {
        pairs: { kvk: count("kvk"), raid: count("raid") },
        compared,
        mismatches: mismatches + Math.abs(bySql.size - compared),
        proven: compared > 0 && mismatches === 0 && bySql.size === compared,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { openDb } = await import("../lib/db");
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("kills-list-proof: DATABASE_URL is required");
    process.exit(2);
  }
  const { db, close } = openDb(url);
  try {
    console.log(JSON.stringify(await listProof(db)));
  } finally {
    await close();
  }
}
