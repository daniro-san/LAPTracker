// Kills gained per 15-minute step for Fighting in the mud (issue 1005): D173's reader (lib/queries/kills.ts)
// and rules (lib/kills.ts) on each pair of consecutive samples. Uids stay on the server: public callers return
// counts; the desk debrief names its own members (issue 1114).
import type { Db } from "../db";
import { killsBetween, type KillsResult } from "../kills";
import { D173_FIGURES_ON } from "../kills-switch";
import { inOneState, withMembers } from "./kills";
import { readHistory, readIndex, readMembers, type Head } from "./kills-rows";

/** Each alliance read at both readings, with its members counted in it at both with a known gain above 0
 * (D173); an alliance not read at one of them is left out: its kills there are not known. */
function gainersOf(result: KillsResult): Map<number, Set<number>> {
  const byAlliance = new Map(
    result.alliances
      .filter((a) => a.fromAt !== null && a.toAt !== null)
      .map((a) => [a.unionId, new Set<number>()] as const),
  );
  for (const m of result.members) {
    const known = m.status === "counted" && m.gain !== null && m.gain > 0;
    if (known) byAlliance.get(m.to[0] ?? -1)?.add(m.uid);
  }
  return byAlliance;
}

/**
 * Who gained kills in each step from one sample to the next, `stepMs` later in the same window (Fighting in
 * the mud, issue 1005): by the From sample's slot (epoch ms), each alliance read at both samples, with its members whose
 * gain is known and above 0 under D173's rules, so never a fall and never an unknown. A sample whose next one is missing has no step.
 * Null when the event is not public. Three selects. Uids stay on the server: public callers return counts only.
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

/** `stepGainers` for Fighting in the mud: only while D173's switch is on and its gains aren't paused; else, and
 * for an event that isn't public, no step has a known gain. */
export const shownStepGainers = async (
  db: Db,
  eventId: number,
  stepMs: number,
  paused: boolean,
): Promise<Map<number, Map<number, Set<number>>>> =>
  (D173_FIGURES_ON && !paused && (await stepGainers(db, eventId, stepMs))) || new Map();
