// `/kills` (issue 922, D169): the most kills gained between two readings of a public event, from the same read
// as Kills by time on the event and alliance pages (`sharedKillsRange`, D173's figures). Every figure, place,
// order and total is lib/kills.ts's: nothing is ranked, summed or estimated here. Both readings are real ones
// the person picked; a reading an alliance lacks is said, never replaced (D173 point 4), and two windows are
// never added together (point 6). While the gains are paused (point 8) the answer says they are not known.
// Only gains are listed, with no reason given for any (D75), and the answer links to the page with them.
import { topOf } from "../kills";
import { bothListsNote, placeText, whyNotes } from "../kills-shown";
import { RANGE_PARAMS, type KillsRange, type RangedMember, type RangeRead } from "../queries";
import type { PlayerName } from "../queries/player-names";
import { fill } from "../words";
import { findAlliance, findEvent, findRead, hasEnd, pairOf, readsOf } from "./lookup-options";
import type { LookupAlliance, LookupEvent, LookupReads } from "./lookup-reads";
import {
  eventHeading,
  nameKey,
  noFigures,
  safeName,
  safeTag,
  type LookupAnswer,
  type LookupAsk,
  type LookupWords,
} from "./lookup-words";

/** Members listed at most: the top places, as `topOf` gives them. */
export const TOP = 10;
/** Alliances named as not read; the rest are counted. */
const UNREAD_NAMED = 8;

type KillsAsk = Extract<LookupAsk, { kind: "kills" }>;

/** What the answer is about, every part of the question found. */
interface Found {
  event: LookupEvent;
  alliance: LookupAlliance | null;
  reads: RangeRead[];
  from: RangeRead;
  to: RangeRead;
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

/** The two readings asked for; else why there are none. */
function findRange(
  event: LookupEvent,
  reads: readonly RangeRead[],
  ask: KillsAsk,
  w: LookupWords,
): { from: RangeRead; to: RangeRead } | string {
  const { t } = w;
  if (reads.length < 2) return t["lookup.kills.few"];
  const from = findRead(reads, ask.from, w.serverTz);
  const to = findRead(reads, ask.to, w.serverTz);
  if (!from || !to || "days" in from || "days" in to) return badTime(event, reads, [from, to], w);
  const pair = pairOf(from, to);
  if (pair === "order") return t["lookup.kills.order"];
  return pair === "windows" ? t["lookup.kills.windows"] : pair;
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
  const alliance = ask.alliance
    ? findAlliance(await source.alliances(event.id), ask.alliance)
    : null;
  if (ask.alliance && !alliance) return noFigures(t["lookup.badAlliance"]);
  const reads = readsOf(event, await source.rangeReads(event.id, alliance?.id ?? null));
  const range = findRange(event, reads, ask, w);
  return typeof range === "string" ? noFigures(range) : { event, alliance, reads, ...range };
}

/** The page with the same figures: Kills by time on the event page, or the alliance's members by ± Kills. */
function pageOf({ event, alliance, from, to }: Found, origin: string): string {
  const query = new URLSearchParams({ [RANGE_PARAMS.from]: from.key, [RANGE_PARAMS.to]: to.key });
  const page = `${origin}/events/${event.id}`;
  if (!alliance) return `${page}?${query}#kills-by-time`;
  query.set("sort", "killsDelta");
  return `${page}/alliances/${alliance.id}?${query}#members`;
}

const allianceText = (a: LookupAlliance) => `${safeTag(a.tag)} ${safeName(a.name)}`.trim();

/** A reading asked for that the alliance (else every alliance) has no usable row at; null when both have. */
function notReadLine({ event, alliance, reads, from, to }: Found, w: LookupWords): string | null {
  const missed = [from, to].find((r) => !r.usable);
  if (!missed) return null;
  const time = w.moment(missed, w.withDay(event, reads));
  return alliance
    ? fill(w.page.killsRange.missing, { time })
    : fill(w.t["lookup.kills.notReadAll"], { time });
}

/** The alliances left out of the server's figures, named up to UNREAD_NAMED; with one alliance asked for,
 * none are. */
function unreadLines(data: KillsRange, labels: LookupAlliance[], w: LookupWords): string[] {
  if (data.unread.length === 0) return [];
  const named = data.unread.slice(0, UNREAD_NAMED).map((a) => {
    const known = labels.find((l) => l.id === a.unionId);
    const tag = a.tag ?? known?.tag;
    return tag ? safeTag(tag).trim() : safeName(a.name ?? known?.name ?? String(a.unionId));
  });
  const rest = data.unread.length - named.length;
  const list = [...named, ...(rest > 0 ? [fill(w.t["lookup.kills.more"], { n: rest })] : [])];
  const { killsRange } = w.page;
  return [`${killsRange.unread}: ${list.join(", ")}. ${killsRange.unreadNote}`];
}

/**
 * What follows a name that could be taken for another player's: the ID when another member of the answer, or
 * another player's newest name, reads the same; and the newest name, with the ID, when it has changed since
 * the later reading.
 */
function identities(
  { event, to }: Found,
  members: readonly { uid: number; name: string }[],
  players: readonly PlayerName[],
  w: LookupWords,
) {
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
    (p.end && p.at.getTime() === event.eventAtUtc.getTime() && to.kind !== "after");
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

/** The top places of lib/kills.ts's list, or the line for why there are none to show. With no places, a range
 * that can't be compared lists no member (D173 point 3): its reasons already say why, or one alliance wasn't
 * read (`noPlaces`). */
function topRows(data: KillsRange, w: LookupWords) {
  const placed = data.ranked.flatMap((m) =>
    m.places ? [{ member: m, gain: m.kills, place: m.places }] : [],
  );
  const rows = topOf(placed, TOP);
  const empty = w.page.ledger.killsEmpty;
  const why = data.gains?.why ?? [];
  if (rows.length > 0) return { rows, empty: null };
  if (placed.length > 0)
    return { rows, empty: placed.some((m) => m.gain > 0) ? empty.tied : empty.none };
  if (why.includes("times_apart") || why.includes("overlap")) return { rows, empty: null };
  return { rows, empty: why.includes("not_read") ? w.t["lookup.kills.noPlaces"] : empty.unknown };
}

/** The figures over the list: the known gain (its absence said, never 0), the members and alliances in it. */
function totalsLine(data: KillsRange, found: Found, w: LookupWords): string {
  const c = w.page.killsRange;
  const total = data.total === null ? w.t["lookup.notKnown"] : `**${w.signed(data.total)}**`;
  const counted = w.compact(data.gains?.counted ?? data.ranked.length);
  const parts = [`${c.total}: ${total}`, `${c.counted}: ${counted}`];
  if (!found.alliance) parts.push(`${c.alliancesCounted}: ${w.compact(data.alliances.length)}`);
  return parts.join(" · ");
}

/** What the answer says besides its figures. */
interface Context {
  labels: LookupAlliance[];
  players: PlayerName[];
  url: string;
}

function killsText(
  found: Found,
  data: KillsRange,
  { labels, players, url }: Context,
  w: LookupWords,
): string {
  const { t, page } = w;
  const { event, alliance, reads, from, to } = found;
  const withDay = w.withDay(event, reads);
  const identity = identities(found, [...data.ranked, ...data.unpaired], players, w);
  const tagOf = (m: RangedMember) => (alliance ? "" : safeTag(m.tag));
  const switched = (m: RangedMember) => (m.switched ? ` · ${page.ledger.killsSwitched}` : "");
  const { rows, empty } = topRows(data, w);
  const range = fill(t["lookup.kills.range"], {
    from: w.moment(from, withDay),
    to: w.moment(to, withDay),
  });
  const tracker = w.tracker(from.tracker, to.tracker, event.eventAtUtc);
  const notes = [
    ...whyNotes(data.gains?.why, page),
    ...[bothListsNote(data.gains?.covers, page)].filter((n) => n !== null),
    ...(alliance ? [] : unreadLines(data, labels, w)),
  ];
  return [
    `**${t["lookup.kills.title"]}** · ${eventHeading(w, event, hasEnd(event))}`,
    `${range} · ${alliance ? allianceText(alliance) : t["lookup.kills.all"]}`,
    ...(tracker ? [tracker] : []),
    ...notes,
    totalsLine(data, found, w),
    "",
    ...(empty !== null
      ? [empty]
      : rows.map(
          ({ member: m, gain, place }) =>
            `\`${placeText(place)}\` ${safeName(m.name)}${tagOf(m)}${identity(m)} **${w.signed(gain)}**${switched(m)}`,
        )),
    "",
    ...(data.unpaired.length > 0
      ? [fill(t["lookup.kills.unpaired"], { n: w.compact(data.unpaired.length) })]
      : []),
    t["lookup.causes"],
    `[${t["lookup.page"]}](${url})`,
  ].join("\n");
}

/** A line with no figures, then the page that has what there is. */
const withPage = (text: string, url: string, w: LookupWords) =>
  noFigures(`${text}\n[${w.t["lookup.page"]}](${url})`);

export async function killsAnswer(
  source: LookupReads,
  ask: KillsAsk,
  w: LookupWords,
  origin: string,
): Promise<LookupAnswer> {
  const found = await findAsked(source, ask, w);
  if ("text" in found) return found;
  const { event, alliance, from, to } = found;
  const url = pageOf(found, origin);
  const notRead = notReadLine(found, w);
  if (notRead) return withPage(notRead, url, w);
  if (await source.paused()) return withPage(w.t["lookup.paused"], url, w);
  const data = await source.killsRange(event.id, from, to, alliance?.id ?? null);
  // No result for these two readings: the alliance's later data isn't newer, or the End is being read again.
  if (data.alliances.length === 0) return withPage(w.t["lookup.kills.noPair"], url, w);
  const context = {
    url,
    labels: data.unread.length > 0 ? await source.alliances(event.id) : [],
    players: (await source.names()).players,
  };
  return {
    text: killsText(found, data, context, w),
    ask: {
      kind: "kills",
      event: String(event.id),
      from: from.key,
      to: to.key,
      alliance: alliance ? String(alliance.id) : "",
    },
  };
}
