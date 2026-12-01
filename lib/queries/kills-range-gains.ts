// Kills by time on D173's kills gained (issue 929, while `D173_FIGURES_ON` is on): one `KillsResult` of the
// range's two readings as the list's `KillsRange`, so the event page's server list and an alliance's list show
// lib/kills.ts's gains, places, order and totals (D173 point 7). Pure. Only the kills at the later reading
// (`total`) and an unread alliance's member count come from today's read of the same readings: neither is a gain.
import { ownMembers, type KillsMember, type KillsResult, type Place } from "../kills";
import { coverageOf } from "./coverage";
import type { KillsRange, RangeAlliance, RangedMember } from "./kills-range";

/** A member as a row of the list: in the alliance that lists them at the later reading, else the earlier. */
function rowOf(
  result: KillsResult,
  totals: ReadonlyMap<number, number | null>,
  m: KillsMember,
  place: Place | null,
): RangedMember {
  const unionId = m.to[0] ?? m.from[0] ?? 0;
  return {
    uid: m.uid,
    name: m.name || String(m.uid),
    unionId,
    tag: result.alliances.find((a) => a.unionId === unionId)?.tag ?? null,
    kills: m.gain ?? 0,
    total: totals.get(m.uid) ?? null,
    place: place?.[0] ?? 0,
    places: place,
    ...(m.status === "switched" && { switched: true as const }),
    ...(m.might !== undefined && { might: m.might }),
  };
}

/**
 * The range's list: members with a known gain in lib/kills.ts's order (the server's, or `unionId`'s own list,
 * `ownMembers`), the rest after them with no figure. The total is the server's known gain, null when the
 * alliances' times don't allow adding them, or the alliance's own. `today`: today's `killsRange` of the same
 * readings for the whole server. A null result (the two readings are in different windows: D173 point 6, or
 * no longer a range) has no figures.
 */
export function rangeFromGains(
  result: KillsResult | null,
  today: KillsRange,
  unionId: number | null,
): KillsRange {
  const empty = { ranked: [], unpaired: [], alliances: [], unread: [], coverage: null };
  const none = { why: [], covers: null, counted: 0, compare: null };
  if (!result) return { ...empty, total: null, windows: today.windows, gains: none };
  const totals = new Map(today.ranked.map((m) => [m.uid, m.total]));
  const sizes = new Map([...today.alliances, ...today.unread].map((a) => [a.unionId, a.members]));
  const own = unionId === null ? null : ownMembers(result, unionId);
  const members = own?.members ?? result.members;
  const known = members.filter((m) => m.gain !== null);
  const shown = result.alliances.filter((a) => unionId === null || a.unionId === unionId);
  const label = (a: (typeof shown)[number]): RangeAlliance => ({
    unionId: a.unionId,
    tag: a.tag,
    name: a.name,
    members: sizes.get(a.unionId) ?? null,
  });
  const read = shown.filter((a) => a.fromAt !== null && a.toAt !== null);
  return {
    ranked: known.map((m) => rowOf(result, totals, m, m.place)),
    unpaired: members
      .filter((m) => m.gain === null)
      .map(({ uid, ...m }) => {
        const { name, unionId: id, tag } = rowOf(result, totals, { uid, ...m }, null);
        return { uid, name, unionId: id, tag };
      }),
    alliances: read.map(label),
    unread: shown.filter((a) => !read.includes(a)).map(label),
    coverage:
      unionId === null
        ? coverageOf(
            result.alliances.map((a) => a.unionId),
            read.map((a) => a.unionId),
          )
        : null,
    total: unionId === null ? result.server.gain : (read[0]?.gain ?? null),
    windows: 1,
    gains: {
      why: result.why,
      covers: own?.covers ?? null,
      counted: read.reduce((n, a) => n + a.counted, 0),
      compare: unionId === null ? result.compare : null,
    },
  };
}
