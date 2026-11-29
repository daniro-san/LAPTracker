// One player's timeline (D173, issue 929): the event rule between pairs of readings, and no rule of its own.
// Pure. Import it from lib/kills.ts.
import { compareKeys, groupBy, membersOf, sidesOf } from "./kills-rules";
import type { KillsHistory, KillsReading, PlayerStep, StepsInput } from "./kills-types";

type Window = readonly KillsReading[];
type Player = Omit<StepsInput, "shown">;

/** The event rule's answer for one player between two readings of a window: the only rule a step has. */
function stepBetween(
  { uid, expected }: Player,
  history: KillsHistory,
  a: KillsReading,
  b: KillsReading,
): Omit<PlayerStep, "largest"> | null {
  const sides = sidesOf(expected, a, b);
  const m = membersOf(a.key, b.key, sides, history).find((x) => x.uid === uid);
  const [f, t] = [sides.from.get(m?.from[0] ?? -1), sides.to.get(m?.to[0] ?? -1)];
  if (!m || m.gain === null || !f || !t) return null;
  return {
    window: a.window,
    from: a.key,
    to: b.key,
    fromAt: f.at,
    toAt: t.at,
    minutes: Math.round((t.at - f.at) / 60_000),
    gain: m.gain,
    switched: m.status === "switched",
  };
}

type Known = (a: KillsReading, b: KillsReading) => Omit<PlayerStep, "largest"> | null;

/**
 * One window's steps. From each start, the last reading with a known gain from it is the whole; each reading
 * between them that is known both from the step before and to the whole's end makes a part. So the parts of a
 * known whole always add up to it.
 */
function windowSteps(known: Known, readings: Window): PlayerStep[] {
  const steps: Omit<PlayerStep, "largest">[] = [];
  for (let start = 0; start < readings.length - 1;) {
    const first = readings[start] as KillsReading;
    const last = readings.findLastIndex((b, i) => i > start && known(first, b) !== null);
    const end = readings[last];
    if (!end) {
      start++;
      continue;
    }
    let previous = first;
    for (const x of [...readings.slice(start + 1, last), end]) {
      const step = x === end || known(x, end) ? known(previous, x) : null;
      if (!step) continue;
      steps.push(step);
      previous = x;
    }
    start = last;
  }
  const most = Math.max(0, ...steps.map((s) => s.gain));
  const unique = most > 0 && steps.filter((s) => s.gain === most).length === 1;
  return steps.map((s) => ({ ...s, largest: unique && s.gain === most }));
}

/** One window's readings that list the player, in order, and the event rule between two of them. */
function windowOf(input: Player, readings: Window): { seen: KillsReading[]; known: Known } {
  const { uid, expected } = input;
  const own = readings
    .map((r) => ({
      ...r,
      rows: r.rows.map((x) => ({ ...x, members: x.members.filter((m) => m.uid === uid) })),
    }))
    .sort((a, b) => compareKeys(a.key, b.key));
  const listings = own.flatMap((r) =>
    r.rows
      .filter((x) => expected.includes(x.unionId))
      .flatMap(({ unionId, at, members }) =>
        members.map(({ kills }) => ({ reading: r.key, unionId, at, kills })),
      ),
  );
  const history = new Map([[uid, listings]]);
  const found = new Map<string, ReturnType<Known>>();
  const known: Known = (a, b) => {
    const pair = `${a.key} ${b.key}`;
    const before = found.get(pair);
    if (before !== undefined) return before;
    const step = stepBetween(input, history, a, b);
    found.set(pair, step);
    return step;
  };
  // A reading that doesn't list the player has no known gain.
  return { seen: own.filter((r) => r.rows.some((x) => x.members.length > 0)), known };
}

/**
 * One player's own timeline between any of their windows' readings, window by window: no step crosses the time
 * between two windows. Asked for several ranges, it works out each pair of readings once.
 */
export function playerTimeline(input: Player): (shown: readonly string[]) => PlayerStep[] {
  const windows = [...groupBy(input.readings, (r) => r.window)]
    .sort(([a], [b]) => a - b)
    .map(([, readings]) => windowOf(input, readings));
  return (shown) =>
    windows.flatMap(({ seen, known }) =>
      windowSteps(
        known,
        seen.filter((r) => shown.includes(r.key)),
      ),
    );
}

export const playerSteps = ({ shown, ...player }: StepsInput): PlayerStep[] =>
  playerTimeline(player)(shown);
