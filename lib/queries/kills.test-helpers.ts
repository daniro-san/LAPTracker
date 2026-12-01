// Test-only: stores invented event windows (lib/kills.test-helpers.ts) as the collector does, with a sample's
// members as arrays and a Before's or After's as member rows, and counts a reader's selects.
import { sql, type SQL } from "drizzle-orm";

import type { Db } from "../db";
import type { KillsReading, KillsRow } from "../kills";
import { allianceSnapshots, events, memberSnapshots, snapshots } from "../schema";

const HOUR = 3_600_000;

export interface StoredEvent {
  /** Events need different days. */
  day: number;
  expected: number[];
  readings: readonly KillsReading[];
  /** Of readings by key; `complete` otherwise. */
  status?: Record<string, "running" | "complete" | "partial" | "failed">;
  values?: Partial<typeof events.$inferInsert>;
}

export interface StoredRow extends KillsRow {
  isFresh?: boolean;
  error?: string;
}

const phaseOf = (key: string) =>
  key.endsWith("start") ? "before" : key.endsWith("end") ? "after" : "sample";

/** A member's might when the reading gives none (`undefined`; a null stays unknown): other pages need one. */
const STORED_MIGHT = 1;
const storedMight = (might: number | null | undefined) =>
  might === undefined ? STORED_MIGHT : might;

/** The readings as stored: each member's might as `storeEvent` keeps it, to compare with the pure module. */
export const asStored = (readings: readonly KillsReading[]): KillsReading[] =>
  readings.map((r) => ({
    ...r,
    rows: r.rows.map((row) => ({
      ...row,
      members: row.members.map((m) => ({ ...m, might: storedMight(m.might) })),
    })),
  }));

/** A bigint array as SQL: Drizzle would store a null element as 0. */
const bigints = (values: (number | null)[]): SQL<number[]> =>
  sql`${`{${values.map((v) => v ?? "NULL").join(",")}}`}::bigint[]`;

export async function storeRow(db: Db, snapshotId: number, sample: boolean, r: StoredRow) {
  const [stored] = await db
    .insert(allianceSnapshots)
    .values({
      snapshotId,
      unionId: r.unionId,
      tag: r.tag,
      name: r.name,
      totalKills: r.totalKills,
      totalPower: r.members.length,
      source: "v1",
      sourceUpdatedAt: new Date(r.at),
      isFresh: r.isFresh ?? true,
      error: r.error ?? null,
      rawJson: { secret: "raw" },
      ...(sample && {
        memberUids: bigints(r.members.map((m) => m.uid)) as unknown as number[],
        memberNames: r.members.map((m) => m.name),
        memberKills: bigints(r.members.map((m) => m.kills)) as unknown as number[],
        memberPower: bigints(r.members.map((m) => storedMight(m.might))) as unknown as number[],
        memberX: r.members.map(() => 77_777),
        memberY: r.members.map(() => 88_888),
      }),
    })
    .returning({ id: allianceSnapshots.id });
  const allianceSnapshotId = (stored as { id: number }).id;
  if (!sample && r.members.length > 0)
    await db.insert(memberSnapshots).values(
      r.members.map(({ uid, name, kills, might }) => ({
        allianceSnapshotId,
        uid,
        name,
        kills,
        power: storedMight(might),
        avatarUrl: "https://photos.test/secret",
      })),
    );
}

/** The event's id, and its readings' snapshot ids by key. */
export async function storeEvent(db: Db, e: StoredEvent) {
  const start = new Date(Date.UTC(2026, 0, 1 + e.day, 12));
  const [event] = await db
    .insert(events)
    .values({
      name: `Event ${e.day}`,
      eventAtUtc: start,
      allianceIds: e.expected,
      beforeAt: start,
      afterAt: new Date(start.getTime() + 2 * HOUR),
      ...e.values,
    })
    .returning({ id: events.id });
  const eventId = (event as { id: number }).id;
  const ids = new Map<string, number>();
  for (const r of e.readings) {
    const phase = phaseOf(r.key);
    const status = e.status?.[r.key] ?? "complete";
    const [snapshot] = await db
      .insert(snapshots)
      .values({
        eventId,
        phase,
        slotAt: phase === "sample" ? new Date(r.key) : null,
        windowN: r.window,
        betweenWindows: /^w\d-/.test(r.key),
        startedAt: start,
        finishedAt: status === "running" ? null : start,
        status,
      })
      .returning({ id: snapshots.id });
    const snapshotId = (snapshot as { id: number }).id;
    ids.set(r.key, snapshotId);
    for (const row of r.rows) await storeRow(db, snapshotId, phase === "sample", row);
  }
  return { eventId, ids };
}

/** `db` with every select inside its transactions counted, and the isolation it ran in. */
export function watched(db: Db) {
  const seen = { selects: 0, states: new Set<string>() };
  type Transaction = Db["transaction"];
  const transaction: Transaction = (run, config) =>
    db.transaction((tx) => {
      const execute = async (query: SQL) => {
        seen.selects++;
        const { rows } = await tx.execute<{ state: string }>(sql`
          select current_setting('transaction_isolation') || ', read only '
            || current_setting('transaction_read_only') as state`);
        seen.states.add(rows[0]?.state ?? "");
        return tx.execute(query);
      };
      return run(new Proxy(tx, { get: (t, k) => (k === "execute" ? execute : Reflect.get(t, k)) }));
    }, config);
  const proxy = new Proxy(db, {
    get: (t, k) => (k === "transaction" ? transaction : Reflect.get(t, k)),
  });
  return { db: proxy, seen };
}
