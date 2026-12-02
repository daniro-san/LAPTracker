// The lead to the KvK debrief (issue 912), on Home and under Insights' head in the days after a KvK
// (`kvkDebriefLead`, `LEAD_DAYS`): the KvK's day, the debrief's own Thanks line (D173; an unknown or paused
// figure says so, never 0) and one tap to the debrief. Alliance-level only: nobody is named or ranked (D75).
import { calendarDates } from "@/lib/private/calendar-words";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import type { DebriefLead as Lead } from "@/lib/private/kvk-debrief";
import { thanksLine } from "@/lib/private/kvk-debrief-card";
import { fill } from "@/lib/words";

export function DebriefLead(props: {
  lead: Lead;
  slug: string;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
}) {
  const { lead, slug, t, language } = props;
  return (
    <section aria-labelledby="debrief-lead" className="drawn-card mt-4 px-4 py-3 first:mt-0">
      <h2 id="debrief-lead" className="font-subhead text-display-sm">
        {fill(t["debrief.lead.head"], { date: calendarDates(language).short(lead.day) })}
      </h2>
      <p className="text-body-sm">{thanksLine(lead, { t, language })}</p>
      <a
        href={`/w/${slug}/insights/debrief`}
        className="inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4"
      >
        {t["debrief.link"]}
        <span aria-hidden="true" className="ml-1">
          ›
        </span>
      </a>
    </section>
  );
}
