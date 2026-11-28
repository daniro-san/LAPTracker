// Which results the top of an event's page and of its alliance pages links to (ResultLinks, issue 939), in
// the order people ask for them: who got the kills comes first. The readings come from the shared cache
// entries the page reads anyway.
import type { Dictionary } from "@/lib/copy";
import { isRunning, latestRead, type MoverLists, type RangeRead } from "@/lib/queries";

import { kvkOf } from "./kills-range-choice";
import { KILLS_BY_TIME_ID } from "./KillsByTime";
import { LIVE_DURING_ID } from "./LiveProgress";
import { drillHref, MEMBERS_ID } from "./member-views";
import { MOVERS_ID, WHO_CARRIED_ID, WHO_FOUGHT_ID } from "./mover-lists";
import { sharedRangeReads } from "./public-reads";
import { type ResultLink, ResultLinks } from "./ResultLinks";

/** "Results" sounds final, so an event with no End says "so far". */
async function titleOf(eventId: number, reads: RangeRead[] | null, copy: Dictionary) {
  const l = copy.ledger;
  const running = reads !== null && isRunning(reads);
  return (await kvkOf(eventId))
    ? running
      ? l.resultsKvkSoFar
      : l.resultsKvk
    : running
      ? l.resultsEventSoFar
      : l.resultsEvent;
}

/** Kills by time shows from two readings on, as `pickRange` needs. */
const hasRange = (reads: RangeRead[] | null) =>
  reads !== null && reads.length > 1 && latestRead(reads) !== reads[0];

const shownOf = (all: readonly [boolean, ResultLink][]) =>
  all.flatMap(([on, link]) => (on ? [link] : []));

/** `has`: the sections the page has. Kills by time is a section of the event's own page (`kills`); from `/`
 * its link opens that page. */
export async function EventResults({
  eventId,
  has,
  copy,
}: {
  eventId: number;
  has: { kills: boolean; movers: boolean; turnout: boolean; carried: boolean; during: boolean };
  copy: Dictionary;
}) {
  const l = copy.ledger;
  const reads = await sharedRangeReads(eventId, null);
  const title = await titleOf(eventId, reads, copy);
  const kills = `${has.kills ? "" : `/events/${eventId}`}#${KILLS_BY_TIME_ID}`;
  return (
    <ResultLinks
      title={title}
      links={shownOf([
        [hasRange(reads), { href: kills, label: l.resultsKills }],
        [has.movers, { href: `#${MOVERS_ID}`, label: l.resultsChanges }],
        [has.turnout, { href: `#${WHO_FOUGHT_ID}`, label: l.fought }],
        [has.carried, { href: `#${WHO_CARRIED_ID}`, label: l.resultsCarried }],
        [has.during, { href: `#${LIVE_DURING_ID}`, label: l.livePulse }],
      ])}
    />
  );
}

/** An alliance's event page: Kills by time is its member list sorted by kills, or by their change when the
 * list has one (`compared`). */
export async function AllianceResults({
  eventId,
  unionId,
  page,
  movers,
  compared,
  copy,
}: {
  eventId: number;
  unionId: number;
  /** The page's own address, without the query. */
  page: string;
  /** Its Biggest changes lists, by tab. */
  movers: MoverLists<unknown> | null;
  compared: boolean;
  copy: Dictionary;
}) {
  const l = copy.ledger;
  const reads = await sharedRangeReads(eventId, unionId);
  const title = await titleOf(eventId, reads, copy);
  const ranged = hasRange(reads);
  const kills = drillHref(page, { sort: compared ? "killsDelta" : "kills" });
  return (
    <ResultLinks
      title={title}
      links={shownOf([
        [ranged, { href: kills, label: l.resultsKills, here: true }],
        [
          Object.values(movers ?? {}).some((list) => list.length > 0),
          { href: `#${MOVERS_ID}`, label: l.resultsChanges },
        ],
        // Kills by time opens the same list.
        [!ranged, { href: `#${MEMBERS_ID}`, label: l.members }],
      ])}
    />
  );
}
