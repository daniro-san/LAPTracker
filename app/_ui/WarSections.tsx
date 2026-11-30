// The event page's last sections: War turnout and kill share vs might share, or why there is no kill share.
import type { Dictionary } from "@/lib/copy";
import { isOn } from "@/lib/flags";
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

/** Kill share's place for an event with several windows, while its flag is on: why there is none (D83). */
export async function NoKillShare({
  detail,
  ended,
  copy,
}: {
  detail: Page["detail"];
  ended: boolean;
  copy: Dictionary;
}) {
  if (!detail.several || !ended || !(await isOn("kill-vs-might"))) return null;
  return (
    <section aria-labelledby="who-carried-h" className="mt-8">
      <h2 id="who-carried-h" className="font-subhead text-display-md">
        {copy.ledger.carried}
      </h2>
      <p className="text-body-sm text-ink/70">{copy.ledger.carriedWindows}</p>
    </section>
  );
}

/** War turnout and kill share vs might share, each while its flag is on (D91). `ended`: the End is shown. */
export function WarSections({
  page: { detail, turnout, carried },
  basis,
  newest,
  ended,
}: {
  page: Page;
  basis: Parameters<typeof Basis>[0];
  newest: Date | null;
  ended: boolean;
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
      <NoKillShare detail={detail} ended={ended} copy={basis.copy} />
    </>
  );
}
