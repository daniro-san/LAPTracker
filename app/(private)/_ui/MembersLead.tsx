// The lines above the Members list (issue 1150), in one closed fold so the list starts on a phone's first
// screen: its summary is the week and the read's "as of" time, so how fresh the list is stays in view; inside
// are the read's source, the alliance week line, the check-in line and what the labels mean. Before the first
// end-of-day read the source sentence stays above the fold: it says the list is not from one yet.
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { fill } from "@/lib/words";

import { AllianceWeekLine } from "./AllianceWeekLine";
import { CheckInLine, type checkInLink } from "./CheckInLine";
import { Fold } from "./Fold";
import { MembersSource } from "./MembersSource";
import { NoData } from "./NoData";

export function MembersLead(props: {
  t: WorkspaceDictionary;
  early: boolean;
  /** The week's first and last day, as "Nov 30". */
  week: { from: string; to: string };
  /** When the rows were read, as "Mon 16 Nov 14:07". */
  readAt: string;
  /** "As of Dec 3, 23:31 ST", or null. */
  asOf: string | null;
  readHour: string;
  allianceWeek: string[];
  check: ReturnType<typeof checkInLink>;
}) {
  const { t, early } = props;
  const source = (
    <MembersSource
      t={t}
      early={early}
      readAt={props.readAt}
      asOf={null}
      readHour={props.readHour}
    />
  );
  const summary = [fill(t["members.week"], props.week), props.asOf].filter(Boolean).join(" · ");
  return (
    <>
      {early && source}
      <Fold summary={summary} wide className="mt-3">
        <div className="space-y-3 pb-3 text-body-sm">
          {!early && source}
          <AllianceWeekLine parts={props.allianceWeek} className="max-w-(--measure)" />
          {/* Before the first end-of-day read nothing is computed, so nothing is said about check-ins. */}
          {!early && (
            <CheckInLine check={props.check} none={t["members.checkinNone"]} className="" />
          )}
          <div className="space-y-1 text-ink/80">
            <p className="font-semibold text-ink">{t["members.more"]}</p>
            <p>{t["members.checkinHelp"]}</p>
            <p>{t["list.askHelp"]}</p>
            <p>
              <NoData label={t["nodata.mark"]} /> {t["members.nodataHelp"]}
            </p>
          </div>
        </div>
      </Fold>
    </>
  );
}
