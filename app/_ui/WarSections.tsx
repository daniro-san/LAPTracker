// The event page's last sections: War turnout and kill share vs might share.
import type { getEventPage } from "@/lib/queries/event-page";

import type { Clock } from "./format";
import { Basis } from "./SoFar";
import { WhoCarried } from "./WhoCarried";
import { WhoFought } from "./WhoFought";

type Page = Pick<
  NonNullable<Awaited<ReturnType<typeof getEventPage>>["page"]>,
  "detail" | "turnout" | "carried"
>;

/** By alliance, the time of a War turnout so far that is older than the newest reading. */
const turnoutTimes = (turnout: NonNullable<Page["turnout"]>, newest: Date | null, clock: Clock) =>
  Object.fromEntries(
    turnout.withKills.flatMap((t) =>
      t.at && newest && t.at < newest ? [[t.unionId, clock.hhmm(t.at)]] : [],
    ),
  );

/** War turnout and kill share vs might share, each while its flag is on (D91). */
export function WarSections({
  page: { detail, turnout, carried },
  basis,
  newest,
}: {
  page: Page;
  basis: Parameters<typeof Basis>[0];
  newest: Date | null;
}) {
  return (
    <>
      {turnout && (
        <WhoFought
          eventId={detail.id}
          lists={turnout}
          note={<Basis {...basis} />}
          times={turnoutTimes(turnout, newest, basis.clock)}
        />
      )}
      {carried && <WhoCarried eventId={detail.id} carried={carried} note={<Basis {...basis} />} />}
    </>
  );
}
