// The read-only proof of `listGain` (D173, issue 929; PR C's release condition 4) on the stored lists of KvK
// opponents (`kvk_reads`) and raid sides (`raid_reads`). One SELECT (`PROOF_SQL`, one database state) returns,
// for every Start and End pair with both member lists, the two lists and an independent SQL's figures written
// from D173's rule; `listGain` then runs on the same lists and the two are compared in memory. It prints counts
// only: never a figure, a uid, a tag or a name. `proven` needs at least one pair compared and no mismatch.
//   tsx scripts/kills-list-proof.ts --sql          prints the SELECT, to run read-only (the Neon MCP)
//   tsx scripts/kills-list-proof.ts --json <file>  compares its rows (a JSON array, or `{ "rows": [...] }`)
//   tsx scripts/kills-list-proof.ts                reads DATABASE_URL from the environment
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
 * The pairs, with D173's rule for two standalone lists written from the decision: a member in both lists counts
 * when listed once in each, with a value in each, and the later one not lower; the gain is the sum of those,
 * none with nobody. The lists come back as JSON arrays, so an export reads the same everywhere.
 */
export const PROOF_SQL = `with ${PAIRS},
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
),
figures as (
  select l.key, sum(l.gain) filter (where l.ok) as gain,
    count(*) filter (where l.ok) as counted, count(*) filter (where not l.ok) as unresolved
  from listed l group by l.key
)
select p.source, p.key, to_json(p.uids0) as uids0, to_json(p.kills0) as kills0,
  to_json(p.uids1) as uids1, to_json(p.kills1) as kills1,
  f.gain, coalesce(f.counted, 0) as counted, coalesce(f.unresolved, 0) as unresolved
from pairs p left join figures f on f.key = p.key`;

/** One row of PROOF_SQL. Numbers may come as strings (bigint). */
export type ProofRow = {
  source: string;
  key: string;
  uids0: unknown[];
  kills0: unknown[] | null;
  uids1: unknown[];
  kills1: unknown[] | null;
  gain: unknown;
  counted: unknown;
  unresolved: unknown;
};

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const list = (uids: unknown[], kills: unknown[] | null) =>
  uids.map((uid, i) => ({ uid: Number(uid), name: "", kills: num(kills?.[i]) }));

export interface ListProof {
  pairs: { kvk: number; raid: number };
  compared: number;
  mismatches: number;
  proven: boolean;
}

/** `listGain` on each row's lists against the row's SQL figures; counts only. */
export function compareRows(rows: readonly ProofRow[]): ListProof {
  const mismatches = rows.filter((r) => {
    const ts = listGain(list(r.uids0, r.kills0), list(r.uids1, r.kills1));
    return !(
      num(r.gain) === ts.gain &&
      Number(r.counted) === ts.counted &&
      Number(r.unresolved) === ts.unresolved
    );
  }).length;
  const count = (source: string) => rows.filter((r) => r.source === source).length;
  return {
    pairs: { kvk: count("kvk"), raid: count("raid") },
    compared: rows.length,
    mismatches,
    proven: rows.length > 0 && mismatches === 0,
  };
}

/** PROOF_SQL on `db`, compared in memory. */
export async function listProof(db: Db): Promise<ListProof> {
  return compareRows((await db.execute<ProofRow>(sql.raw(PROOF_SQL))).rows);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (name: string) => process.argv[process.argv.indexOf(name) + 1];
  if (process.argv.includes("--sql")) {
    console.log(`${PROOF_SQL};`);
  } else if (process.argv.includes("--json")) {
    const { readFileSync } = await import("node:fs");
    const read = JSON.parse(readFileSync(arg("--json") ?? "", "utf8")) as
      ProofRow[] | { rows: ProofRow[] };
    console.log(JSON.stringify(compareRows(Array.isArray(read) ? read : read.rows)));
  } else {
    const { openDb } = await import("../lib/db");
    const url = process.env.DATABASE_URL;
    if (!url) {
      console.error("kills-list-proof: DATABASE_URL is required, or --json <file>");
      process.exit(2);
    }
    const { db, close } = openDb(url);
    try {
      console.log(JSON.stringify(await listProof(db)));
    } finally {
      await close();
    }
  }
}
