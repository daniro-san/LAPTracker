// `/player` (issue 922, D169): one player's kills and might at each reading of an event, from the same
// readings, kills gains and lines as "Through the event" on the player page (`throughEvent` with D173's steps),
// with the window's largest rise as lib/kills.ts marks it. Each change names the reading it is counted from. A
// missing reading is "no reading" and an unknown gain shows no change, never 0; while the gains are paused
// (D173 point 8) the answer says they are not known and can't be posted. No reason is given for a change
// (D75). The events are the page's own: those with 15-minute readings the player was in.
import type { PlayerStep } from "../kills";
import {
  throughEvent,
  type PlayerEventReading,
  type ThroughLine,
  type ThroughReading,
} from "../queries";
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
  const since = (at: Date, key: "lookup.player.since" | "lookup.player.killsSince") =>
    ` · ${fill(w.t[key], { time: w.time(at, withDay) })}`;
  return [
    line,
    changed && r.since ? since(r.since, "lookup.player.since") : "",
    r.dKills !== null && r.killsSince ? since(r.killsSince, "lookup.player.killsSince") : "",
    r.switched ? ` · ${w.page.ledger.killsSwitched}` : "",
  ].join("");
}

function lineText(line: ThroughLine, withDay: boolean, w: LookupWords): string {
  if (line.kind === "reading") return readingLine(line.reading, withDay, w);
  const word = w.t[line.kind === "still" ? "lookup.player.still" : "lookup.player.missing"];
  const from = w.time(line.from, withDay);
  return `${line.n > 1 ? `${from} – ${w.time(line.to, withDay)}` : from} · ${word}`;
}

/** Each window's largest kills rise, as lib/kills.ts marks it (`PlayerStep.largest`), with its tracker times
 * and minutes; none when kills never rose or two rises tie. */
function largestLines(steps: readonly PlayerStep[], event: LookupEvent, w: LookupWords): string[] {
  return steps
    .filter((s) => s.largest)
    .map((s) => {
      const [from, to] = [new Date(s.fromAt), new Date(s.toAt)];
      const withDay = w.withDay(event, [{ at: from }, { at: to }]);
      const text = fill(w.t["lookup.player.biggest"], {
        kills: w.signed(s.gain),
        from: w.time(from, withDay),
        to: w.time(to, withDay),
        minutes: w.compact(s.minutes),
      });
      return `**${text}**`;
    });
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

/** The newest MAX_LINES lines, and how many older ones are left out. */
function shownLines(lines: readonly ThroughLine[]) {
  const left = Math.max(0, lines.length - MAX_LINES);
  return { shown: lines.slice(left), left };
}

function playerText(
  lines: readonly ThroughLine[],
  /** Null while the gains are paused; undefined while D173 is off. */
  steps: readonly PlayerStep[] | null | undefined,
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
    ...(steps === null ? [w.t["lookup.paused"]] : largestLines(steps ?? [], event, w)),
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

/** The page's lines with D173's kills gains (`steps`); null steps while they are paused, when no gain is read
 * and every kills change shows as not known, as on the page. */
async function timelineOf(
  source: LookupReads,
  uid: number,
  event: LookupEvent,
  readings: readonly PlayerEventReading[],
) {
  const steps = (await source.paused()) ? null : await source.playerSteps(uid, event.id);
  // An End still ahead was not missed: until it is read, it is no line.
  const shown = readings.filter((r) => r.kind !== "after" || hasEnd(event));
  return { lines: throughEvent(shown, steps === null ? [] : steps), steps };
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
  const { lines, steps } = await timelineOf(source, uid, event, readings);
  // The name and the alliance as they were at this event.
  const then = rows.find((r) => r.eventId === event.id) ?? current;
  const who = [`**${safeName(then.name)}${safeTag(then.tag)}** · ID ${uid}`];
  if (then.name !== current.name)
    who.push(fill(t["lookup.player.newest"], { name: safeName(current.name) }));
  const url = `${page}?through=${event.id}#through`;
  const text = playerText(lines, steps, who, event, url, w);
  if (steps === null) return noFigures(text);
  return { text, ask: { kind: "player", name: `ID ${uid}`, event: String(event.id) } };
}
