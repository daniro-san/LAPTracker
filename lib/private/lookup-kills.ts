// `/kills` (issue 922, D169): the most kills gained between two readings of a public event, from the figures
// the event pages show (Kills by time, #917). Only members with kills in both readings are compared. The
// answer names both readings used, says when one asked for was not read, and links to the page that shows the
// same figures. No reason is given for a gain, and only gains are listed (D75).
import { rankBy } from "../compute";
import { RANGE_PARAMS, type KillsRange, type RangedMember, type RangeRead } from "../queries";
import type { PlayerName } from "../queries/player-names";
import { fill, plural } from "../words";
import {
  endBeingRead,
  findAlliance,
  findEvent,
  findRead,
  hasEnd,
  readsOf,
  usedRange,
  type UsedRange,
} from "./lookup-options";
import type { LookupAlliance, LookupEvent, LookupReads } from "./lookup-reads";
import {
  endBeingReadAnswer,
  eventHeading,
  nameKey,
  noFigures,
  safeName,
  safeTag,
  swapLine,
  whyUnusable,
  type LookupAnswer,
  type LookupAsk,
  type LookupWords,
} from "./lookup-words";

/** Members listed. */
export const TOP = 10;
/** Alliances named as not read; the rest are counted. */
const UNREAD_NAMED = 8;

type KillsAsk = Extract<LookupAsk, { kind: "kills" }>;

/** What the answer is about, every part of the question found. */
interface Found {
  event: LookupEvent;
  alliance: LookupAlliance | null;
  reads: RangeRead[];
  used: UsedRange;
}

/** The line for a time that names no reading: which days it is on, or the readings there are. */
function badTime(
  event: LookupEvent,
  reads: readonly RangeRead[],
  found: ReturnType<typeof findRead>[],
  w: LookupWords,
): string {
  const { t } = w;
  for (const r of found)
    if (r && "days" in r)
      return fill(t["lookup.kills.whichDay"], { time: r.time, example: `${r.days[0]} ${r.time}` });
  const withDay = w.withDay(event, reads);
  const [from, to] = [reads[0], reads.at(-1)].map((r) => (r ? w.moment(r, withDay) : ""));
  return fill(t["lookup.kills.badTime"], { from: from ?? "", to: to ?? "" });
}

/** The two readings to compare, from the question's times; else why there are none. */
function findRange(
  event: LookupEvent,
  reads: readonly RangeRead[],
  ask: KillsAsk,
  w: LookupWords,
): UsedRange | string {
  const { t } = w;
  if (reads.length < 2) return t["lookup.kills.few"];
  const from = findRead(reads, ask.from, w.serverTz);
  const to = findRead(reads, ask.to, w.serverTz);
  if (!from || !to || "days" in from || "days" in to) return badTime(event, reads, [from, to], w);
  const used = usedRange(reads, { from, to });
  return used === "order" ? t["lookup.kills.order"] : (used ?? t["lookup.kills.noPair"]);
}

/** The question's parts in the public reads; else why there are no figures. */
async function findAsked(
  source: LookupReads,
  ask: KillsAsk,
  w: LookupWords,
): Promise<Found | LookupAnswer> {
  const { t } = w;
  const event = findEvent(await source.events(), ask.event);
  if (!event) return noFigures(t["lookup.badEvent"]);
  if ([ask.from, ask.to].includes("end") && endBeingRead(event, w.now))
    return endBeingReadAnswer(w);
  const alliance = ask.alliance
    ? findAlliance(await source.alliances(event.id), ask.alliance)
    : null;
  if (ask.alliance && !alliance) return noFigures(t["lookup.badAlliance"]);
  const reads = readsOf(event, await source.rangeReads(event.id, alliance?.id ?? null));
  const used = findRange(event, reads, ask, w);
  return typeof used === "string" ? noFigures(used) : { event, alliance, reads, used };
}

/**
 * Where the answer's figures are, and the range they come from. One alliance's page shows a range's kills
 * except from the first reading to the last: there it keeps its Start-to-End list, which counts an unknown
 * figure as 0. So that range, like every range without an alliance, is the event page's, and an alliance's
 * members are taken out of it.
 */
function pageOf({ event, alliance, reads, used }: Found, origin: string) {
  const whole = used.from === reads[0] && used.to === reads.at(-1);
  const scope = whole ? null : alliance;
  const query = new URLSearchParams({
    [RANGE_PARAMS.from]: used.from.key,
    [RANGE_PARAMS.to]: used.to.key,
  });
  const page = `${origin}/events/${event.id}`;
  if (!scope) return { scope: null, url: `${page}?${query}#kills-by-time` };
  // The member list offers ± Kills only with a Start and an End; its Kills sort shows the range as well.
  const both = reads[0]?.kind === "before" && reads[0].usable;
  const end = reads.at(-1);
  query.set("sort", both && end?.kind === "after" && end.usable ? "killsDelta" : "kills");
  return { scope: scope.id, url: `${page}/alliances/${scope.id}?${query}#members` };
}

/** The alliance's members of `data`, placed among themselves; every member without an alliance. */
function membersOf(data: KillsRange, alliance: LookupAlliance | null) {
  if (!alliance) return { ranked: data.ranked, unpaired: data.unpaired };
  const own = data.ranked.filter((m) => m.unionId === alliance.id);
  const places = rankBy(own.map((m) => [m.uid, m.kills] as const));
  return {
    ranked: own.map((m) => ({ ...m, place: places.get(m.uid) ?? m.place })),
    unpaired: data.unpaired.filter((m) => m.unionId === alliance.id),
  };
}

/** A line for each reading asked for that could not be used: why, and the one used instead. */
function swapLines(
  { event, alliance, reads, used }: Found,
  stale: readonly number[],
  w: LookupWords,
): string[] {
  const withDay = w.withDay(event, [...reads, ...used.swaps.map((s) => s.asked)]);
  return used.swaps.map((s) =>
    swapLine(w, whyUnusable(s.asked, stale), alliance && allianceText(alliance), {
      asked: w.moment(s.asked, withDay),
      used: w.moment(s.used, withDay),
    }),
  );
}

const allianceText = (a: LookupAlliance) => `${safeTag(a.tag)} ${safeName(a.name)}`.trim();

/** The alliances left out, named up to UNREAD_NAMED; with one alliance asked for, none are. */
function unreadLine(
  data: KillsRange,
  { alliance }: Found,
  labels: LookupAlliance[],
  w: LookupWords,
) {
  if (alliance || data.unread.length === 0) return [];
  const named = data.unread.slice(0, UNREAD_NAMED).map((a) => {
    const known = labels.find((l) => l.id === a.unionId);
    const tag = a.tag ?? known?.tag;
    return tag ? safeTag(tag).trim() : safeName(a.name ?? known?.name ?? String(a.unionId));
  });
  const rest = data.unread.length - named.length;
  const list = [...named, ...(rest > 0 ? [fill(w.t["lookup.kills.more"], { n: rest })] : [])];
  return [fill(w.t["lookup.kills.unread"], { list: list.join(", ") })];
}

/**
 * What follows a name that could be taken for another player's: the ID when another member of the answer, or
 * another player's newest name, reads the same; and the newest name, with the ID, when it has changed since
 * the later reading.
 */
function identities(
  found: Found,
  members: readonly { uid: number; name: string }[],
  players: readonly PlayerName[],
  w: LookupWords,
) {
  const { event, used } = found;
  const uids = new Map<string, Set<number>>();
  const add = ({ uid, name }: { uid: number; name: string }) => {
    const key = nameKey(name);
    uids.set(key, (uids.get(key) ?? new Set()).add(uid));
  };
  members.forEach(add);
  players.forEach(add);
  const byUid = new Map(players.map((p) => [p.uid, p]));
  const since = (p: PlayerName) =>
    p.at > event.eventAtUtc ||
    (p.end && p.at.getTime() === event.eventAtUtc.getTime() && used.to.kind !== "after");
  return ({ uid, name }: RangedMember) => {
    const newest = byUid.get(uid);
    const renamed = newest && newest.name !== name && since(newest);
    const shared = (uids.get(nameKey(name))?.size ?? 0) > 1;
    const now = renamed
      ? ` · ${fill(w.t["lookup.kills.now"], { name: safeName(newest.name) })}`
      : "";
    return `${shared || renamed ? ` · ID ${uid}` : ""}${now}`;
  };
}

/** What the answer says besides its figures. */
interface Context {
  labels: LookupAlliance[];
  players: PlayerName[];
  /** The readings with data too old to use. */
  stale: number[];
  url: string;
}

function killsText(
  found: Found,
  data: KillsRange,
  { labels, players, stale, url }: Context,
  w: LookupWords,
): string {
  const { t } = w;
  const { event, alliance, reads, used } = found;
  const { ranked, unpaired } = membersOf(data, alliance);
  const withDay = w.withDay(event, reads);
  const identity = identities(found, [...ranked, ...unpaired], players, w);
  const tagOf = (m: RangedMember) => (alliance ? "" : safeTag(m.tag));
  const top = ranked.filter((m) => m.kills > 0).slice(0, TOP);
  const compared = plural(
    ranked.length,
    { one: t["lookup.kills.compared.one"], other: t["lookup.kills.compared.other"] },
    w.language,
  );
  const range = fill(t["lookup.kills.range"], {
    from: w.moment(used.from, withDay),
    to: w.moment(used.to, withDay),
  });
  const { windows } = data;
  return [
    `**${t["lookup.kills.title"]}** · ${eventHeading(w, event, hasEnd(event))}`,
    `${range} · ${alliance ? allianceText(alliance) : t["lookup.kills.all"]}`,
    ...swapLines(found, stale, w),
    "",
    ...(top.length > 0
      ? top.map(
          (m) =>
            `\`${m.place}\` ${safeName(m.name)}${tagOf(m)}${identity(m)} **${w.signed(m.kills)}**`,
        )
      : [t["lookup.kills.none"]]),
    "",
    fill(compared, { n: w.compact(ranked.length) }),
    ...(unpaired.length > 0
      ? [fill(t["lookup.kills.unpaired"], { n: w.compact(unpaired.length) })]
      : []),
    ...unreadLine(data, found, labels, w),
    ...(windows > 1 ? [fill(t["lookup.kills.windows"], { n: windows })] : []),
    t["lookup.causes"],
    `[${t["lookup.page"]}](${url})`,
  ].join("\n");
}

export async function killsAnswer(
  source: LookupReads,
  ask: KillsAsk,
  w: LookupWords,
  origin: string,
): Promise<LookupAnswer> {
  const found = await findAsked(source, ask, w);
  if ("text" in found) return found;
  const { event, alliance, used } = found;
  const { scope, url } = pageOf(found, origin);
  const data = await source.killsRange(event.id, used.from, used.to, scope);
  const read = alliance
    ? data.alliances.some((a) => a.unionId === alliance.id)
    : data.alliances.length > 0;
  // Read at both times, so only a reading between the event's windows can be missing; without an alliance,
  // no alliance may have been read at both.
  if (!read) return noFigures(w.t[data.windows > 1 ? "lookup.kills.gap" : "lookup.kills.noPair"]);
  const context = {
    url,
    labels: data.unread.length > 0 ? await source.alliances(event.id) : [],
    players: (await source.names()).players,
    stale: used.swaps.length > 0 ? await source.staleReadings(event.id, alliance?.id ?? null) : [],
  };
  const [from, to] = [used.from, used.to].map((r) => {
    return used.swaps.find((s) => s.used === r)?.asked.key ?? r.key;
  });
  return {
    text: killsText(found, data, context, w),
    ask: {
      kind: "kills",
      event: String(event.id),
      from: from ?? used.from.key,
      to: to ?? used.to.key,
      alliance: alliance ? String(alliance.id) : "",
    },
  };
}
