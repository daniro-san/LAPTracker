// Everything the comparison page reads, in one call per page (plan Phase 5): the event, the
// selector's events, joined/left counts per alliance, ledger ranks, who gained kills, kill share vs might share, every alliance's
// name history and the previous event's totals (issue 473).
import { delta, windowedStartRows } from "../compute";
import type { Db } from "../db";
import type { KillsResult } from "../kills";
import { D173_FIGURES_ON } from "../kills-switch";
import { earlierRatios, gainsCarried, whoCarried } from "./carried";
import { coverageOf, expectedAlliances, type Coverage } from "./coverage";
import {
  getEventDetail,
  homeEvent,
  listEventsAt,
  previousEventTotals,
  type ListedEvent,
} from "./events";
import { eventMatchup } from "./kvk";
import { readingKey } from "./live";
import { allianceMovers, memberMovers, memberMoversSoFar, withMemberKills } from "./movers";
import { allianceNames } from "./names";
import { eventRanks } from "./ranks";
import { rosterChanges, type RosterChange } from "./rosters";
import { gainsTurnout, memberTurnout, memberTurnoutSoFar } from "./turnout";

/** The page's reads of one event, shared between requests (the page passes the public cache, D143): `key`
 * is the event's id and the section flags. `load` gets the connection to read with: a shared read can run
 * after this request's connection is closed. */
type Shared = <T>(
  key: [number, boolean, boolean, boolean, boolean],
  load: (db: Db) => Promise<T>,
) => Promise<T>;

type Phases = NonNullable<Awaited<ReturnType<typeof getEventDetail>>>;

/** Who gained kills: Start against End, or while there is no End, against each alliance's latest sample
 * (#307). */
function turnoutOf(db: Db, id: number, { snapshots, between }: Phases) {
  const before = snapshots.find((s) => s.phase === "before");
  if (snapshots.some((s) => s.phase === "after")) return memberTurnout(db, snapshots, between);
  return before ? memberTurnoutSoFar(db, id, before.id) : null;
}

/** Which war sections the page reads (their flags, D91); one left out is null and its rows are never read. */
interface Sections {
  turnout: boolean;
  carried: boolean;
  /** The KvK matchup (D152). */
  matchup?: boolean;
  /** D173 point 8: the kills gains are paused, so nothing built on them is read. */
  paused?: boolean;
}

/**
 * War turnout and kill share vs might share, while their flags are on. D173 (`D173_FIGURES_ON`): both come from
 * the page's kills result (`gainsSections`), and only the earlier events' ratios are read here.
 */
function warReads(db: Db, id: number, detail: Phases, sections: Sections) {
  const ended = detail.snapshots.some((s) => s.phase === "after");
  const turnoutRead = Promise.resolve(
    sections.turnout && !D173_FIGURES_ON ? turnoutOf(db, id, detail) : null,
  );
  return {
    turnoutRead,
    carriedRead: sections.carried && !D173_FIGURES_ON ? whoCarried(db, detail, turnoutRead) : null,
    earlierRead:
      sections.carried && D173_FIGURES_ON && !sections.paused && !detail.several && ended
        ? earlierRatios(db, detail.eventAtUtc).then((m) => [...m])
        : null,
  };
}

/**
 * What the page reads about one event; null for no such (public) event. War turnout and kill share vs might
 * share only while their flags are on; kill share vs might share takes each row's "with kills" figure from
 * the turnout, so without the turnout it has none. The Maps go as their entries, so the value is JSON.
 */
async function eventReads(db: Db, id: number, sections: Sections) {
  // Before any figure: a reading stored while these are read then shows as a newer one to the page's poll.
  // Not `key`: the pages spread this into EventView, where React would take it as its own.
  const reading = await readingKey(db, id);
  const detail = await getEventDetail(db, id);
  if (!detail) return null;
  const before = detail.snapshots.find((s) => s.phase === "before");
  const after = detail.snapshots.find((s) => s.phase === "after");
  const expected = (await expectedAlliances(db, [id])).get(id) ?? null;
  const read = detail.snapshots.flatMap((s) => s.alliances.map((a) => a.unionId));
  const unionIds = [...new Set([...read, ...(expected ?? [])])];
  const { turnoutRead, carriedRead, earlierRead } = warReads(db, id, detail, sections);
  const [names, ranks, changes, members, turnout, carried, previous, matchup, earlier] =
    await Promise.all([
      allianceNames(db, unionIds),
      eventRanks(db, id),
      before && after
        ? rosterChanges(db, id, {
            before: before.id,
            after: after.id,
            between: detail.between,
          })
        : Promise.resolve(new Map<number, RosterChange>()),
      before && !after
        ? memberMoversSoFar(db, id, before.id)
        : memberMovers(db, detail.snapshots, detail.between),
      turnoutRead,
      carriedRead,
      previousEventTotals(db, detail),
      sections.matchup ? eventMatchup(db, id, sections.paused) : null,
      earlierRead,
    ]);
  return {
    reading,
    expected,
    detail,
    names: [...names],
    ranks: [...ranks],
    changes: [...changes],
    members,
    turnout,
    carried,
    previous,
    matchup,
    earlier,
  };
}

/** The alliances with a change from Start to End, which the finished event's rankings are of, against the
 * event's; null until both are there. */
function endCoverage(
  from: readonly Cell[] | undefined,
  after: { alliances: readonly Cell[] } | undefined,
  expected: readonly number[] | null,
): Coverage | null {
  if (!from || !after) return null;
  const starts = new Map(from.map((a) => [a.unionId, a]));
  const compared = after.alliances.filter((a) => {
    const start = starts.get(a.unionId);
    return start && !start.failed && !a.failed && delta(start, a) !== null;
  });
  return coverageOf(
    expected,
    compared.map((a) => a.unionId),
  );
}

type Cell = Phases["snapshots"][number]["alliances"][number];

/** Biggest changes' alliance lists, once the End has run: from the Start shifted by what changed between
 * windows (D160), with D173's Kills list from `gains` (undefined keeps today's); null before the End. */
const endAllianceMovers = (
  from: readonly Cell[] | undefined,
  after: Phases["snapshots"][number] | undefined,
  ranks: Parameters<typeof allianceMovers>[2],
  gains: KillsResult | null | undefined,
) => (from && after ? allianceMovers(from, after.alliances, ranks, gains) : null);

type Read = NonNullable<Awaited<ReturnType<typeof eventReads>>>;

/**
 * War turnout and kill share vs might share: as read, or with D173's `gains` both from that one result, so the
 * two never disagree (`gainsTurnout`, `gainsCarried`). At the End the turnout is the End's only: none when
 * `end` is not the End (it has no usable row).
 */
function gainsSections(
  read: Read,
  on: Sections,
  gains: KillsResult | null | undefined,
): Pick<Read, "turnout" | "carried"> {
  if (gains === undefined) return { turnout: read.turnout, carried: read.carried };
  const { detail } = read;
  const ended = detail.snapshots.some((s) => s.phase === "after");
  const badges = new Map(
    detail.snapshots.flatMap((s) => s.alliances.map((a) => [a.unionId, a.badgeId] as const)),
  );
  const shown = ended && gains?.to !== "end" ? null : gains;
  const turnout = on.turnout ? gainsTurnout(shown, !ended, badges) : null;
  const carried = on.carried
    ? gainsCarried(detail, shown, new Map(read.earlier ?? []), turnout)
    : null;
  return { turnout, carried };
}

/** The selector's events, the home event and the page's event: `eventId`, else the home event. */
async function whichEvent(
  listed: Promise<ListedEvent[]>,
  eventId: number | null,
  windowMin: number,
) {
  const events = await listed;
  const homeId = homeEvent(events, new Date(), windowMin)?.id ?? null;
  return { events, homeId, id: eventId ?? homeId };
}

/**
 * `eventId` null = the home page's event (`homeEvent`, per request: it depends on `now`). Null page: no such
 * (public) event. `shared` keeps the event's reads for every viewer; by default it reads every time.
 * `windowMin` is SNAPSHOT_WINDOW_MIN, for `homeEvent`. `sections`: which war sections are read; it may still
 * be on its way, so the flags are read while the event list is. `listed`: the event list (the page passes the
 * shared one, D143). `gains`: the event's D173 kills gained (app/_ui/event-gains.ts), for Biggest changes,
 * War turnout and kill share vs might share; undefined keeps today's.
 */
export async function getEventPage(
  db: Db,
  eventId: number | null,
  windowMin: number,
  shared: Shared = (_key, load) => load(db),
  sections: Sections | PromiseLike<Sections> = { turnout: true, carried: true },
  listed: () => Promise<ListedEvent[]> = () => listEventsAt(db, new Date(), windowMin),
  gains: (id: number) => Promise<KillsResult | null | undefined> = async () => undefined,
) {
  const { events, homeId, id } = await whichEvent(listed(), eventId, windowMin);
  // The list holds every public event (the same `publicEvent` filter as getEventDetail): an id not in it is
  // never read, so a crawl of made-up ids costs nothing.
  if (id === null || !events.some((e) => e.id === id)) return { events, homeId, page: null };
  const on = await sections;
  const paused = on.paused === true;
  const read = await shared([id, on.turnout, on.carried, on.matchup === true, paused], (own) =>
    eventReads(own, id, on),
  );
  if (!read) return { events, homeId, page: null };
  const { reading, detail, members, matchup } = read;
  const ownGains = await gains(id);
  const { turnout, carried } = gainsSections(read, on, ownGains);
  const ranks = new Map(read.ranks);
  const before = detail.snapshots.find((s) => s.phase === "before");
  const after = detail.snapshots.find((s) => s.phase === "after");
  // D160: an alliance's change is the sum of its windows' changes.
  const changeFrom = before && windowedStartRows(before.alliances, detail.between ?? []);
  const movers = {
    alliances: endAllianceMovers(changeFrom, after, ranks, ownGains),
    members: withMemberKills(members, ownGains),
  };
  const coverage = endCoverage(changeFrom, after, read.expected);
  const names = new Map(read.names);
  const changes = new Map(read.changes);
  const previous = read.previous && { at: read.previous.at, rows: new Map(read.previous.rows) };
  return {
    events,
    homeId,
    page: {
      reading,
      detail,
      names,
      ranks,
      changes,
      movers,
      turnout,
      carried,
      previous,
      matchup,
      coverage,
    },
  };
}
