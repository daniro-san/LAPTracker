// Kills gained per 15-minute step for Fighting in the mud (issue 1005): D173's reader (lib/queries/kills.ts)
// and rules (lib/kills.ts) on each pair of consecutive samples. Uids stay on the server: callers return counts.
import type { Db } from "../db";
import { killsBetween, type KillsResult } from "../kills";
import { inOneState, withMembers } from "./kills";
import { readHistory, readIndex, readMembers, type Head } from "./kills-rows";

/** Each alliance's members counted in it at both readings with a known gain above 0 (D173). */
function gainersOf(result: KillsResult): Map<number, Set<number>> {
  const byAlliance = new Map<number, Set<number>>();
  for (const m of result.members) {
    const id = m.to[0];
    if (m.status !== "counted" || m.gain === null || m.gain <= 0 || id === undefined) continue;
    byAlliance.set(id, (byAlliance.get(id) ?? new Set<number>()).add(m.uid));
  }
  return byAlliance;
}

/**
 * Who gained kills in each step from one sample to the next, `stepMs` later in the same window (Fighting in
 * the mud, issue 1005): by the From sample's slot (epoch ms), each alliance's members with a known gain above
 * 0 under D173's rules, so never a fall and never an unknown. A sample whose next one is missing has no step.
 * Null when the event is not public. Three selects. Uids stay on the server: callers return counts only.
 */
export const stepGainers = (
  db: Db,
  eventId: number,
  stepMs: number,
): Promise<Map<number, Map<number, Set<number>>> | null> =>
  inOneState(db, async (tx) => {
    const index = await readIndex(tx, eventId);
    if (!index) return null;
    const samples = index.readings.filter((r) => r.kind === "sample" && r.slotAt !== null);
    const steps = samples.flatMap((from) => {
      const at = (from.slotAt ?? 0) + stepMs;
      const to = samples.find((r) => r.window === from.window && r.slotAt === at);
      return to ? [{ from, to }] : [];
    });
    const ids = steps.flatMap((s) => [...s.from.rows, ...s.to.rows].map((row) => row.id));
    const members = await readMembers(tx, [...new Set(ids)]);
    const histories = await readHistory(tx, index.readings);
    const membersOf = (row: Head) => members.get(row.id) ?? [];
    return new Map(
      steps.map(({ from, to }) => [
        from.slotAt ?? 0,
        gainersOf(
          killsBetween({
            expected: index.expected,
            labels: index.labels,
            from: withMembers(from, membersOf),
            to: withMembers(to, membersOf),
            nearby: [],
            complete: [],
            history: histories.get(from.window) ?? new Map(),
          }),
        ),
      ]),
    );
  });
