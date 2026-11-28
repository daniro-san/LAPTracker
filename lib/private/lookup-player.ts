// `/player` (issue 922, D169): one player's kills and might at each reading of an event, from the same
// readings and lines as "Through the event" on the player page, with the biggest kills rise named as there.
// Each change names the reading it is counted from. A missing reading is "not read", never 0, and no reason is
// given for a change (D75). The events are the page's own: those with 15-minute readings the player was in.
import { throughEvent, type ThroughLine, type ThroughReading } from "../queries";
import type { PlayerName } from "../queries/player-names";
import { fill } from "../words";
import { findEvent, findPlayers, earlierName, hasEnd } from "./lookup-options";
import type { LookupEvent, LookupReads } from "./lookup-reads";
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

/** Lines shown: the Start's and the newest ones. The rest are on the page, and the answer says how many. */
export const MAX_LINES = 20;
/** Players with one name that the answer lists. */
const SAME_NAME = 5;

type PlayerAsk = Extract<LookupAsk, { kind: "player" }>;

/** `1.23M (+4.5K)`; no change when there is none to count, and "—" for an unknown figure. */
const figure = (n: number | null, d: number | null, w: LookupWords) => {
  if (n === null) return "—";
  return d === null ? w.compact(n) : `${w.compact(n)} (${w.signed(d)})`;
};

function readingLine(r: ThroughReading, withDay: boolean, w: LookupWords): string {
  const time = w.moment(r, withDay);
  if (!r.read) return `**${time}** · ${w.t["lookup.player.missing"]}`;
  const line = fill(w.t["lookup.player.reading"], {
    time,
    kills: figure(r.kills, r.dKills, w),
    might: figure(r.might, r.dMight, w),
  });
  if (!r.isFresh) return `${line} · ${w.t["lookup.player.stale"]}`;
  const changed = r.since && (r.dKills !== null || r.dMight !== null);
  return changed && r.since
    ? `${line} · ${fill(w.t["lookup.player.since"], { time: w.time(r.since, withDay) })}`
    : line;
}

function lineText(line: ThroughLine, withDay: boolean, w: LookupWords): string {
  if (line.kind === "reading") return readingLine(line.reading, withDay, w);
  const word = w.t[line.kind === "still" ? "lookup.player.still" : "lookup.player.missing"];
  const from = w.time(line.from, withDay);
  return `${line.n > 1 ? `${from} – ${w.time(line.to, withDay)}` : from} · ${word}`;
}

/** The biggest kills rise with both its changes, by the page's rule; none when kills never rose. */
function biggestLine(lines: readonly ThroughLine[], withDay: boolean, w: LookupWords): string[] {
  let best: { kills: number; might: number; from: Date; to: Date } | null = null;
  for (const line of lines) {
    if (line.kind !== "reading") continue;
    const { dKills, dMight, since, at } = line.reading;
    if (dKills === null || dKills <= 0 || dMight === null || !since) continue;
    if (!best || dKills > best.kills) best = { kills: dKills, might: dMight, from: since, to: at };
  }
  if (!best) return [];
  const text = fill(w.t["lookup.player.biggest"], {
    kills: w.signed(best.kills),
    might: w.signed(best.might),
    from: w.time(best.from, withDay),
    to: w.time(best.to, withDay),
  });
  return [`**${text}**`];
}

/** The players a typed name may mean: each with their newest name, alliance and id, and the earlier name
 * that matched, so the person can ask again. */
function whichText(
  players: readonly PlayerName[],
  uids: readonly number[],
  typed: string,
  w: LookupWords,
) {
  const listed = uids.slice(0, SAME_NAME).map((uid) => {
    const p = players.find((n) => n.uid === uid);
    if (!p) return `ID ${uid}`;
    const was = earlierName(p, (name) => nameKey(name) === nameKey(typed));
    const before = was ? ` · ${fill(w.t["lookup.player.was"], { name: safeName(was) })}` : "";
    return `${safeName(p.name)}${safeTag(p.tag)} · ID ${uid}${before}`;
  });
  const rest = uids.length - listed.length;
  const more = rest > 0 ? [fill(w.t["lookup.kills.more"], { n: rest })] : [];
  return [w.t["lookup.player.several"], ...listed, ...more].join("\n");
}

/** The lines shown, and how many are left out after the Start's. */
function shownLines(lines: readonly ThroughLine[]) {
  const left = Math.max(0, lines.length - MAX_LINES);
  return { shown: [...lines.slice(0, 1), ...lines.slice(1 + left)], left };
}

function playerText(
  lines: readonly ThroughLine[],
  who: string[],
  event: LookupEvent,
  url: string,
  w: LookupWords,
): string {
  const [name, ...newest] = who;
  const { t } = w;
  const moments = lines.flatMap((l) =>
    l.kind === "reading" ? [l.reading] : [{ at: l.from }, { at: l.to }],
  );
  const withDay = w.withDay(event, moments);
  const { shown, left } = shownLines(lines);
  const stale = lines.some((l) => l.kind === "reading" && l.reading.read && !l.reading.isFresh);
  return [
    `${name} · ${eventHeading(w, event, hasEnd(event))}`,
    ...newest,
    ...biggestLine(lines, withDay, w),
    "",
    ...shown.map((l) => lineText(l, withDay, w)),
    "",
    ...(left > 0 ? [fill(t["lookup.player.more"], { n: left })] : []),
    ...(stale ? [t["lookup.player.staleNote"]] : []),
    t["lookup.causes"],
    `[${t["lookup.page"]}](${url})`,
  ].join("\n");
}

/** The player's events with 15-minute readings, newest first, as the page's picker lists them. */
async function eventsOf(source: LookupReads, eventIds: readonly number[]) {
  const ids = new Set(eventIds);
  return (await source.events()).filter((e) => e.sampled && ids.has(e.id));
}

export async function playerAnswer(
  source: LookupReads,
  ask: PlayerAsk,
  w: LookupWords,
  origin: string,
): Promise<LookupAnswer> {
  const { t } = w;
  const names = await source.names();
  const { uids, ask: which } = findPlayers(names, ask.name);
  if (which) return noFigures(whichText(names.players, uids, ask.name, w));
  const uid = uids[0];
  const player = uid === undefined ? null : await source.player(uid);
  if (uid === undefined || !player) return noFigures(t["lookup.player.unknown"]);
  const { current, rows } = player.history;
  const name = `${safeName(current.name)} · ID ${uid}`;
  const page = `${origin}/players/${uid}`;
  const none = (key: "lookup.player.noEvent" | "lookup.player.noEvents") =>
    noFigures(`${fill(t[key], { name })}\n${page}`);
  const events = await eventsOf(
    source,
    rows.map((r) => r.eventId),
  );
  const event = ask.event ? findEvent(events, ask.event) : events[0];
  if (!event) return none(ask.event ? "lookup.player.noEvent" : "lookup.player.noEvents");
  const readings = await source.playerEvent(uid, event.id);
  if (!readings) return none("lookup.player.noEvent");
  // An End still ahead was not missed: until it is read, it is no line.
  const lines = throughEvent(readings.filter((r) => r.kind !== "after" || hasEnd(event)));
  // The name and the alliance as they were at this event.
  const then = rows.find((r) => r.eventId === event.id) ?? current;
  const who = [`**${safeName(then.name)}${safeTag(then.tag)}** · ID ${uid}`];
  if (then.name !== current.name)
    who.push(fill(t["lookup.player.newest"], { name: safeName(current.name) }));
  const url = `${page}?through=${event.id}#through`;
  return {
    text: playerText(lines, who, event, url, w),
    ask: { kind: "player", name: `ID ${uid}`, event: String(event.id) },
  };
}
