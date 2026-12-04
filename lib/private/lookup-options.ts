// What a person typed or picked in `/kills` and `/player` (issue 922), checked against the public reads:
// every option is untrusted text. An event, an alliance or a player is taken only when the public reads
// have it, so a hidden event's id typed by hand finds nothing. A time is one of the event's own readings: a
// moment with no reading finds nothing, and no other reading stands in for it (D173 point 4). Pure.
import type { RangeRead } from "../queries";
import type { PlayerName, PlayerNames } from "../queries/player-names";
import { serverDay, serverInstant } from "../schedule";
import type { LookupAlliance, LookupEvent } from "./lookup-reads";

const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** An id as Discord's completion sends it: digits only, at most 15 (as the player page's address). */
const idOf = (typed: string) => (/^\d{1,15}$/.test(typed) ? Number(typed) : null);

const finished = (e: Pick<LookupEvent, "snapshots">, phase: "before" | "after") =>
  e.snapshots.some((s) => s.phase === phase && (s.status === "complete" || s.status === "partial"));

/** The event's End was read; until then its figures are "so far". A failed End is not an End. */
export const hasEnd = (e: Pick<LookupEvent, "snapshots">) => finished(e, "after");

/** The event's Start was read, so it has something to compare. */
export const hasStart = (e: Pick<LookupEvent, "snapshots">) => finished(e, "before");

/** The event's readings, without an End that failed. */
export const readsOf = (e: Pick<LookupEvent, "snapshots">, reads: RangeRead[] | null) =>
  (reads ?? []).filter((r) => r.kind !== "after" || hasEnd(e));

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

/** "ID 10", as the completion sends it and an answer writes it: an id, whatever anyone is called. */
const EXPLICIT_ID = /^id[ :]*(\d{1,15})$/i;
export const idAsked = (typed: string) => {
  const id = EXPLICIT_ID.exec(typed)?.[1];
  return id === undefined ? null : Number(id);
};

/** The player's earlier name that `matches`, when their newest does not. */
export const earlierName = (p: PlayerName, matches: (name: string) => boolean) =>
  matches(p.name) ? null : (p.earlier.find(matches) ?? null);

/** Whether `typed` is a name this player has, or had. */
const hadName = (p: PlayerName, typed: string) =>
  [p.name, ...p.earlier].some((n) => same(n, typed));

/**
 * The players `typed` may mean: the one with that id, and every one who has, or ever had, exactly that name.
 * `ask`: the person must say which, because there are several, or because the list may lack another
 * player with that name. An explicit id ("ID 10") is never asked about, and one the list does not hold is
 * returned too: the player's own read decides.
 */
export function findPlayers(
  { players, complete }: PlayerNames,
  typed: string,
): { uids: number[]; ask: boolean } {
  const explicit = idAsked(typed);
  if (explicit !== null) return { uids: [explicit], ask: false };
  if (!typed) return { uids: [], ask: false };
  const id = idOf(typed);
  const named = players.filter((p) => hadName(p, typed)).map((p) => p.uid);
  const known = id !== null && players.some((p) => p.uid === id);
  const byId = id !== null && (known || named.length === 0) ? [id] : [];
  const uids = [...new Set([...byId, ...named])];
  return { uids, ask: uids.length > 1 || (named.length > 0 && !complete) };
}

const ORDER = { before: 0, sample: 1, after: 2 } as const;
/** Whether `a` comes before `b`, in the readings' own order (Start, samples by time, End). */
const earlier = (a: RangeRead, b: RangeRead) =>
  (ORDER[a.kind] - ORDER[b.kind] || a.at.getTime() - b.at.getTime()) < 0;

const DAY_MS = 24 * 60 * 60_000;

/** "12:00" or "2026-11-14 12:00". */
const TYPED_TIME = /^(?:(\d{4}-\d{2}-\d{2}) +)?(\d|[01]\d|2[0-3]):([0-5]\d)$/;
const SLOT_KEY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/;

interface Moment {
  /** The server day. */
  day: string;
  at: Date;
}

/** The typed server time, and the moments between the first and the last reading it may be: one for each
 * server day that has it, or only the typed day's. */
function momentsOf(
  [first, last]: readonly [RangeRead, RangeRead],
  typed: string,
  serverTz: string,
): { time: string; moments: Moment[] } {
  const cfg = { SERVER_TZ: serverTz };
  const [, asked, h = "", m = ""] = TYPED_TIME.exec(typed) ?? [];
  if (!h) return { time: "", moments: [] };
  const time = `${h.padStart(2, "0")}:${m}`;
  const days = new Set([serverDay(last.at, cfg)]);
  for (let t = first.at.getTime(); t < last.at.getTime(); t += DAY_MS)
    days.add(serverDay(new Date(t), cfg));
  const moments = [...days]
    .filter((day) => !asked || day === asked)
    .sort()
    .map((day) => ({ day, at: serverInstant(day, time, cfg) }));
  return { time, moments: moments.filter(({ at }) => at >= first.at && at <= last.at) };
}

/**
 * The reading `typed` names: by its key, or by its server time, with its day or not. `days`: the time is on
 * each of these days, so the person must say which. Null: no reading at that moment.
 */
export function findRead(
  reads: readonly RangeRead[],
  typed: string,
  serverTz: string,
): RangeRead | { days: string[]; time: string } | null {
  const byKey = reads.find((r) => r.key === typed);
  const [first, last] = [reads[0], reads.at(-1)];
  if (byKey || !first || !last || SLOT_KEY.test(typed)) return byKey ?? null;
  const { time, moments } = momentsOf([first, last], typed, serverTz);
  if (moments.length > 1) return { days: moments.map((x) => x.day), time };
  const at = moments[0]?.at.getTime();
  return reads.find((r) => r.at.getTime() === at) ?? null;
}

/**
 * The two readings to compare, as asked. `order`: the first is not the earlier one; `windows`: they are in
 * different windows of the event, and kills gained are never added across them (D173 point 6).
 */
export function pairOf(
  from: RangeRead,
  to: RangeRead,
): { from: RangeRead; to: RangeRead } | "order" | "windows" {
  if (!earlier(from, to)) return "order";
  return from.window === to.window ? { from, to } : "windows";
}
