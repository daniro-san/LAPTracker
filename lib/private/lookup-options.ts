// What a person typed or picked in `/kills` and `/player` (issue 922), checked against the public reads:
// every option is untrusted text. An event, an alliance or a player is taken only when the public reads
// have it, so a hidden event's id typed by hand finds nothing. A time is one of the event's readings, or a
// moment between its first and last that has no reading (it was missed): the nearest one is used instead,
// and the answer says so. Pure.
import { nearestUsable, type RangeRead } from "../queries";
import type { PlayerName } from "../queries/player-names";
import { serverDay, serverInstant } from "../schedule";
import type { LookupAlliance, LookupEvent } from "./lookup-reads";

const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** An id as Discord's completion sends it: digits only, at most 15 (as the player page's address). */
const idOf = (typed: string) => (/^\d{1,15}$/.test(typed) ? Number(typed) : null);

const finished = (e: Pick<LookupEvent, "snapshots">, phase: "before" | "after") =>
  e.snapshots.some((s) => s.phase === phase && s.status !== "running");

/** The event's End was read; until then its figures are "so far". */
export const hasEnd = (e: Pick<LookupEvent, "snapshots">) => finished(e, "after");

/** The event's Start was read, so it has something to compare. */
export const hasStart = (e: Pick<LookupEvent, "snapshots">) => finished(e, "before");

export const findEvent = (events: readonly LookupEvent[], typed: string) =>
  events.find((e) => e.id === idOf(typed)) ?? null;

/** By its id, else by its tag (`OWL` or `[OWL]`) when only one alliance has it. */
export function findAlliance(
  alliances: readonly LookupAlliance[],
  typed: string,
): LookupAlliance | null {
  const byId = alliances.find((a) => a.id === idOf(typed));
  if (byId) return byId;
  const tag = typed.startsWith("[") && typed.endsWith("]") ? typed.slice(1, -1) : typed;
  const tagged = alliances.filter((a) => same(a.tag, tag));
  return tagged.length === 1 ? (tagged[0] ?? null) : null;
}

/**
 * The players `typed` names: the one with that id, else every one with exactly that name (two players may
 * share a name). An id the list does not hold is returned too: the player's own read decides.
 */
export function findPlayers(names: readonly PlayerName[], typed: string): number[] {
  if (!typed) return [];
  const id = idOf(typed);
  if (id !== null && names.some((n) => n.uid === id)) return [id];
  const named = names.filter((n) => same(n.name, typed)).map((n) => n.uid);
  return named.length === 0 && id !== null ? [id] : named;
}

const ORDER = { before: 0, sample: 1, after: 2 } as const;
/** Whether `a` comes before `b`, in the readings' own order (Start, samples by time, End). */
const earlier = (a: RangeRead, b: RangeRead) =>
  (ORDER[a.kind] - ORDER[b.kind] || a.at.getTime() - b.at.getTime()) < 0;

/** The moment `typed` names: "12:00" on the readings' server day (none when they span two), or a slot key. */
function momentOf(
  [first, last]: readonly [RangeRead, RangeRead],
  typed: string,
  serverTz: string,
): Date | null {
  const cfg = { SERVER_TZ: serverTz };
  const [, h, m] = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(typed) ?? [];
  if (h && m) {
    const day = serverDay(first.at, cfg);
    return day === serverDay(last.at, cfg)
      ? serverInstant(day, `${h.padStart(2, "0")}:${m}`, cfg)
      : null;
  }
  const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/.test(typed) ? new Date(typed) : null;
  return at && !Number.isNaN(at.getTime()) ? at : null;
}

/**
 * The reading `typed` names, by its key or its time. A time between the first and the last reading that no
 * reading has (it was missed) comes back as a reading that is not usable; any other text as null.
 */
export function findRead(
  reads: readonly RangeRead[],
  typed: string,
  serverTz: string,
): RangeRead | null {
  const byKey = reads.find((r) => r.key === typed);
  if (byKey) return byKey;
  const [first, last] = [reads[0], reads.at(-1)];
  const at = first && last ? momentOf([first, last], typed, serverTz) : null;
  if (!at || !first || !last || at < first.at || at > last.at) return null;
  const exact = reads.find((r) => r.at.getTime() === at.getTime());
  if (exact) return exact;
  const key = `${at.toISOString().slice(0, 16)}Z`;
  return { key, id: 0, kind: "sample", at, window: 0, usable: false };
}

export interface UsedRange {
  from: RangeRead;
  to: RangeRead;
  /** The chosen readings that were not read, each with the one used instead. */
  swaps: { asked: RangeRead; used: RangeRead }[];
}

/**
 * The two readings to compare: those asked for, each replaced by the nearest usable one on its side when it
 * was not read (the alliance page's own rule). `order`: the first is not the earlier one; null: there is no
 * usable pair.
 */
export function usedRange(
  reads: readonly RangeRead[],
  asked: { from: RangeRead; to: RangeRead },
): UsedRange | "order" | null {
  if (!earlier(asked.from, asked.to)) return "order";
  const before = reads.filter((r) => earlier(r, asked.to));
  const from = asked.from.usable ? asked.from : nearestUsable(before, asked.from);
  if (!from) return null;
  const later = reads.filter((r) => earlier(from, r));
  const to = asked.to.usable ? asked.to : nearestUsable(later, asked.to);
  if (!to) return null;
  const swaps = [
    { asked: asked.from, used: from },
    { asked: asked.to, used: to },
  ].filter((s) => s.asked !== s.used);
  return { from, to, swaps };
}
