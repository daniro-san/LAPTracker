// The event alliance page's member list (plan Phase 5c) under its "Members" heading, where every drilldown
// lands (`#members`): the URL's `show=` and `sort=` start the list (`filterFromUrl`), and the Joined / Left
// line gives the two member lists' read times as the page's clock writes them ("10:00", "Nov 14, 14:00").
// While the list sorts by kills, the URL's `kills_from=` and `kills_to=` pick two of the event's readings
// (Kills by time, 2026-11-28; `memberRange`).
import type { ReactNode } from "react";

import type { OwnList } from "@/lib/kills";
import { bothListsNote } from "@/lib/kills-shown";
import type { AllianceRow, MemberRow, Role } from "@/lib/queries";
import type { MemberGap } from "@/lib/queries/windows";

import { hhmmOn, onTwoDays, type Clock } from "./format";
import { InPlaceLink } from "./InPlace";
import { requestCopy } from "./locale";
import { memberRange } from "./member-range";
import {
  arrivalOf,
  canCompare,
  filterFromUrl,
  MEMBERS_ID,
  viewsOf,
  withKillsGains,
} from "./member-views";
import { MembersExplorer } from "./MembersExplorer";

interface Detail {
  before: AllianceRow | null;
  after: AllianceRow | null;
  membersBefore: MemberRow[];
  membersAfter: MemberRow[];
  rolesBefore: ReadonlyMap<number, Role>;
  rolesAfter: ReadonlyMap<number, Role>;
  gaps?: ReadonlyMap<number, MemberGap | null>;
  windows?: number;
}

/** When the Start and End member lists were read, for the Joined / Left line. */
function readTimes(before: AllianceRow | null, after: AllianceRow | null, clock: Clock) {
  const [from, to] = [before?.sourceUpdatedAt, after?.sourceUpdatedAt];
  return {
    from: from ? hhmmOn(clock, from, onTwoDays(clock, from, to)) : "—",
    to: to ? hhmmOn(clock, to, true) : "—",
  };
}

/** Where the address says the list was opened from. An event with several windows has no kill share (D83),
 * so one that says so gets no line. */
function arrivalIn({ windows = 1 }: Detail, raw: Parameters<typeof arrivalOf>[0]) {
  const from = arrivalOf(raw);
  return from === "kill_share" && windows > 1 ? null : from;
}

export async function EventMembers({
  detail,
  canDelta,
  search,
  clock,
  page,
  eventId,
  unionId,
  soFar = null,
  kills,
}: {
  /** D173's own list of the alliance (`ownMembers`) for ± Kills and its order; undefined keeps today's. */
  kills?: OwnList | undefined;
  /** The line over the list while the event has no End (`SoFarLine`): its latest reading is the End here. */
  soFar?: ReactNode;
  eventId: number;
  unionId: number;
  detail: Detail;
  canDelta: boolean;
  search: Promise<Record<string, string | string[] | undefined>>;
  clock: Clock;
  /** This alliance page's own address, without the query: the arrival line's × goes back to it. */
  page: string;
}) {
  const [copy, params] = await Promise.all([requestCopy(), search]);
  const range = await memberRange(eventId, unionId, params, page, clock, copy);
  const { before, after, membersBefore, membersAfter } = detail;
  const compared = canCompare(membersBefore, membersAfter);
  const members = withKillsGains(viewsOf(detail), kills);
  const initial = filterFromUrl(params, { canDelta, compared }, members);
  // A War turnout or Kill share row opened the list sorted by ± Kills: one line says why (D158 rule 7 (d)).
  const arrival = initial.sort === "killsDelta" ? arrivalIn(detail, params.from) : null;
  return (
    <section aria-labelledby={MEMBERS_ID}>
      <h2 id={MEMBERS_ID} className="mb-2 mt-8 scroll-mt-header font-subhead text-display-md">
        {copy.ledger.members}
      </h2>
      <MembersExplorer
        // Shown while the list keeps the sort it was opened with (± Kills, most first).
        arrival={
          arrival && (
            <p className="mb-2 flex items-center justify-between gap-2 border-l-2 border-yarn pl-3 text-sm">
              <span className="min-w-0">
                {arrival === "war_turnout"
                  ? copy.ledger.arrivedTurnout
                  : copy.ledger.arrivedKillShare}
              </span>
              <InPlaceLink
                href={`${page}#${MEMBERS_ID}`}
                label={copy.ledger.arrivedClear}
                className="tint-button flex min-h-11 min-w-11 shrink-0 items-center justify-center text-lg"
              >
                <span aria-hidden="true">×</span>
              </InPlaceLink>
            </p>
          )
        }
        members={members}
        killsNote={bothListsNote(kills?.covers, copy)}
        canDelta={canDelta}
        compared={compared}
        capacity={after?.capacity ?? before?.capacity ?? null}
        initial={initial}
        range={range}
        soFar={soFar}
        windows={(canDelta && detail.windows) || 1}
        reads={{ ...readTimes(before, after, clock), soFar: soFar !== null }}
      />
    </section>
  );
}
