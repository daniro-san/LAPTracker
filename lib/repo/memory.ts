// In-memory Repo with the same semantics as the Drizzle one (claim is compare-and-set, unique
// (snapshot, union_id), calls_used accumulates). Used by collector tests and `pnpm snapshot:dry`.
import { ClaimLostError, type RunClaim } from "./claim";
import type {
  AllianceRow,
  EventRow,
  MemberRow,
  OpponentInfo,
  OpponentRead,
  OpponentWrite,
  Phase,
  Repo,
  SnapshotPhase,
  SnapshotResult,
  SnapshotRow,
} from "./index";

interface StoredSnapshot extends SnapshotRow {
  eventId: number;
  phase: SnapshotPhase;
  /** The event window (D160); absent is window 1. */
  window?: number;
  /** A sample's slot (D69). */
  slotAt?: Date;
  result: SnapshotResult | null;
  callsUsed: number;
}

export interface MemoryTables {
  events: Map<number, EventRow>;
  snapshots: StoredSnapshot[];
  rows: Map<number, { row: AllianceRow; members: MemberRow[] }[]>;
  /** The KvK opponent per event id (D152), and its rows. */
  opponents: Map<number, OpponentInfo>;
  opponentReads: OpponentWrite[];
}

function claim(
  tables: MemoryTables,
  next: { eventId: number; phase: Phase; startedAt: Date; window: number },
  expected: SnapshotRow | null,
): number | null {
  const current = tables.snapshots.find(
    (x) => x.eventId === next.eventId && x.phase === next.phase && (x.window ?? 1) === next.window,
  );
  if (expected === null) {
    if (current) return null;
    const id = tables.snapshots.length + 1;
    tables.snapshots.push({ ...next, id, status: "running", result: null, callsUsed: 0 });
    return id;
  }
  const same =
    current?.id === expected.id &&
    current.status === expected.status &&
    current.startedAt.getTime() === expected.startedAt.getTime();
  if (!current || !same) return null;
  Object.assign(current, { status: "running", startedAt: next.startedAt, result: null });
  return current.id;
}

/** The run's row while its claim holds it; a lost claim stores nothing (INVARIANT run.claimed-writes-only). */
function claimed(tables: MemoryTables, claim: RunClaim): StoredSnapshot {
  const s = tables.snapshots.find((x) => x.id === claim.id);
  if (s?.startedAt.getTime() !== claim.startedAt.getTime()) throw new ClaimLostError();
  return s;
}

/** The KvK opponent's part of the Repo (D152); unique (opponent, phase, tag), as the table. */
const opponentMethods = (tables: MemoryTables) =>
  ({
    opponentFor: async (eventId) => tables.opponents.get(eventId) ?? null,
    opponentReads: async (id) => tables.opponentReads.filter((r) => r.opponentId === id),
    insertOpponentRead: async (row, claim) => {
      claimed(tables, claim);
      if (tables.opponentReads.some((r) => sameKey(r, row))) return false;
      tables.opponentReads.push(row);
      return true;
    },
    updateOpponentRead: async (row) => {
      const i = tables.opponentReads.findIndex((r) => sameKey(r, row));
      if (i >= 0) tables.opponentReads[i] = row;
    },
  }) satisfies Pick<
    Repo,
    "opponentFor" | "opponentReads" | "insertOpponentRead" | "updateOpponentRead"
  >;

const sameKey = (a: OpponentRead, b: OpponentRead) =>
  a.opponentId === b.opponentId && a.phase === b.phase && a.tag === b.tag;

/** The tables of a new repo; a test sets an event's opponent in `opponents` (D152). */
const newTables = (seedEvents: EventRow[]): MemoryTables => ({
  events: new Map(seedEvents.map((e) => [e.id, { ...e }])),
  snapshots: [],
  rows: new Map(),
  opponents: new Map(),
  opponentReads: [],
});

/** `tracked`: the tracked set a Before copies (D133); `labels`: the alliances' tags and names; `rosters`:
 * each alliance's newest daily roster uids. */
export function createMemoryRepo(
  seedEvents: EventRow[] = [],
  tracked: number[] = [],
  labels: Map<number, { tag: string | null; name: string | null }> = new Map(),
  rosters: Map<number, number[]> = new Map(),
): Repo & { tables: MemoryTables } {
  const tables = newTables(seedEvents);
  const rowsOf = (id: number) => tables.rows.get(id) ?? [];

  return {
    tables,
    getEvent: async (id) => tables.events.get(id) ?? null,
    setFirstAllianceIds: async (id, ids, claim, window = 1) => {
      claimed(tables, claim);
      const event = tables.events.get(id);
      const read = tables.snapshots.some((s) => s.eventId === id && rowsOf(s.id).length > 0);
      if (event?.allianceIds.length === 0 && (window === 1 || !read)) event.allianceIds = [...ids];
      return event?.allianceIds ?? [];
    },
    // The memory repo keeps no window rows: every event is one window (D160).
    eventWindows: async () => [],
    findSnapshot: async (eventId, phase, window = 1) => {
      const s = tables.snapshots.find(
        (x) => x.eventId === eventId && x.phase === phase && (x.window ?? 1) === window,
      );
      return s ? { id: s.id, status: s.status, startedAt: s.startedAt } : null;
    },
    startSnapshot: async (eventId, phase, startedAt, expected, window = 1) =>
      claim(tables, { eventId, phase, startedAt, window }, expected),
    clearAllianceRows: async (claim) => void tables.rows.delete(claimed(tables, claim).id),
    clearFailedAllianceRows: async (claim, stale) => {
      const { id } = claimed(tables, claim);
      const kept = rowsOf(id).filter(({ row }) => row.error === null && (!stale || row.isFresh));
      tables.rows.set(id, kept);
    },
    listAllianceRows: async (id) =>
      rowsOf(id).map(({ row }) => ({
        unionId: row.unionId,
        tag: row.tag,
        isFresh: row.isFresh,
        error: row.error,
      })),
    startSample: async (eventId, slotAt, startedAt) => {
      const taken = tables.snapshots.some(
        (x) => x.eventId === eventId && x.slotAt?.getTime() === slotAt.getTime(),
      );
      if (taken) return null;
      const id = tables.snapshots.length + 1;
      const s = { id, eventId, phase: "sample", slotAt, startedAt, status: "running" } as const;
      tables.snapshots.push({ ...s, result: null, callsUsed: 0 });
      return id;
    },
    // The arrays are a storage form: the memory repo keeps the members as given.
    insertSampleRow: async (id, row, members) => {
      tables.rows.set(id, [...rowsOf(id), { row, members }]);
    },
    insertAllianceRow: async (claim, row, members) => {
      const { id } = claimed(tables, claim);
      if (rowsOf(id).some((r) => r.row.unionId === row.unionId)) {
        throw new Error(`duplicate (snapshot_id, union_id) = (${id}, ${row.unionId})`);
      }
      tables.rows.set(id, [...rowsOf(id), { row, members }]);
    },
    finishSnapshot: async (claim, result) => {
      const s = claimed(tables, claim);
      if (s.status !== "running") throw new ClaimLostError();
      Object.assign(s, {
        status: result.status,
        result,
        callsUsed: s.callsUsed + result.callsUsed,
      });
    },
    closedBy: async (claim) => {
      const s = tables.snapshots.find((x) => x.id === claim.id);
      return s?.startedAt.getTime() === claim.startedAt.getTime() && s.status !== "running";
    },
    trackedAllianceIds: async () => [...tracked],
    allianceLabels: async (ids) => new Map([...labels].filter(([id]) => ids.includes(id))),
    lastMemberUids: async (ids) => new Map([...rosters].filter(([id]) => ids.includes(id))),
    ...opponentMethods(tables),
  };
}
