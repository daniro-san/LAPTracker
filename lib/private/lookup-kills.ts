// `/kills` (issue 922, D169): the most kills gained between two readings of a public event, from the figures
// the event pages show (Kills by time, #917). Only members with kills in both readings are compared. The
// answer names both readings used, says when one asked for was not read, and links to the page that shows the
// same figures. No reason is given for a gain, and only gains are listed (D75).
import { rankBy } from "../compute";
import { RANGE_PARAMS, type KillsRange, type RangedMember, type RangeRead } from "../queries";
import { fill, plural } from "../words";
import {
  findAlliance,
  findEvent,
  findRead,
  hasEnd,
  usedRange,
  type UsedRange,
} from "./lookup-options";
import type { LookupAlliance, LookupEvent, LookupReads } from "./lookup-reads";
import {
  eventHeading,
  noFigures,
  safeName,
  safeTag,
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

/** The two readings to compare, from the question's times; else why there are none. */
function findRange(reads: readonly RangeRead[], ask: KillsAsk, w: LookupWords): UsedRange | string {
  const { t } = w;
  const [first, last] = [reads[0], reads.at(-1)];
  if (!first || !last || first === last) return t["lookup.kills.few"];
  const from = findRead(reads, ask.from, w.serverTz);
  const to = findRead(reads, ask.to, w.serverTz);
  if (!from || !to) {
    const withDay = w.twoDays(reads);
    return fill(t["lookup.kills.badTime"], {
      from: w.moment(first, withDay),
      to: w.moment(last, withDay),
    });
  }
  const used = usedRange(reads, { from, to });
  return used === "order" ? t["lookup.kills.order"] : (used ?? t["lookup.kills.noPair"]);
}

/** The question's parts in the public reads; else why there are no figures. */
async function findAsked(
  source: LookupReads,
  ask: KillsAsk,
  w: LookupWords,
): Promise<Found | string> {
  const { t } = w;
  const event = findEvent(await source.events(), ask.event);
  if (!event) return t["lookup.badEvent"];
  const alliance = ask.alliance
    ? findAlliance(await source.alliances(event.id), ask.alliance)
    : null;
  if (ask.alliance && !alliance) return t["lookup.badAlliance"];
  const reads = (await source.rangeReads(event.id, alliance?.id ?? null)) ?? [];
  const used = findRange(reads, ask, w);
  return typeof used === "string" ? used : { event, alliance, reads, used };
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
  if (!alliance) return { ranked: data.ranked, unpaired: data.unpaired.length };
  const own = data.ranked.filter((m) => m.unionId === alliance.id);
  const places = rankBy(own.map((m) => [m.uid, m.kills] as const));
  return {
    ranked: own.map((m) => ({ ...m, place: places.get(m.uid) ?? m.place })),
    unpaired: data.unpaired.filter((m) => m.unionId === alliance.id).length,
  };
}

/** A line for each reading asked for that was not read, with the one used instead. */
function swapLines({ alliance, reads, used }: Found, w: LookupWords): string[] {
  const withDay = w.twoDays([...reads, ...used.swaps.map((s) => s.asked)]);
  return used.swaps.map((s) => {
    const times = { asked: w.moment(s.asked, withDay), used: w.moment(s.used, withDay) };
    return alliance
      ? fill(w.t["lookup.kills.swapped"], { who: allianceText(alliance), ...times })
      : fill(w.t["lookup.kills.swappedAll"], times);
  });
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

const memberLine = (m: RangedMember, withTag: boolean, w: LookupWords) =>
  `\`${m.place}\` ${safeName(m.name)}${withTag ? safeTag(m.tag) : ""} **${w.signed(m.kills)}**`;

function killsText(
  found: Found,
  data: KillsRange,
  labels: LookupAlliance[],
  url: string,
  w: LookupWords,
): string {
  const { t } = w;
  const { event, alliance, reads, used } = found;
  const { ranked, unpaired } = membersOf(data, alliance);
  const withDay = w.twoDays(reads);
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
    ...swapLines(found, w),
    "",
    ...(top.length > 0
      ? top.map((m) => memberLine(m, alliance === null, w))
      : [t["lookup.kills.none"]]),
    "",
    fill(compared, { n: w.compact(ranked.length) }),
    ...(unpaired > 0 ? [fill(t["lookup.kills.unpaired"], { n: w.compact(unpaired) })] : []),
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
  if (typeof found === "string") return noFigures(found);
  const { event, alliance, used } = found;
  const { scope, url } = pageOf(found, origin);
  const data = await source.killsRange(event.id, used.from, used.to, scope);
  const read = alliance
    ? data.alliances.some((a) => a.unionId === alliance.id)
    : data.alliances.length > 0;
  // Read at both times, so only a reading between the event's windows can be missing; without an alliance,
  // no alliance may have been read at both.
  if (!read) return noFigures(w.t[data.windows > 1 ? "lookup.kills.gap" : "lookup.kills.noPair"]);
  const labels = data.unread.length > 0 ? await source.alliances(event.id) : [];
  const [from, to] = [used.from, used.to].map((r) => {
    return used.swaps.find((s) => s.used === r)?.asked.key ?? r.key;
  });
  return {
    text: killsText(found, data, labels, url, w),
    ask: {
      kind: "kills",
      event: String(event.id),
      from: from ?? used.from.key,
      to: to ?? used.to.key,
      alliance: alliance ? String(alliance.id) : "",
    },
  };
}
