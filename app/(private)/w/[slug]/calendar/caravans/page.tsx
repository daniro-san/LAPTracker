// /w/[slug]/calendar/caravans (issues 300, 1059): the week's Alliance Caravans and their picks, one Coachman
// plus a VIP or a Guardian, and up to two standby, from the alliance's own newest roster (D71: only its own
// members). `?week=` as on Week. Issue 1130 (D179): the members who asked for a role, oldest ask first.
import { getEnv } from "@/lib/env";
import { calendarDays, pickableMembers } from "@/lib/private/calendar";
import { addDays } from "@/lib/private/calendar-time";
import { caravanAskList } from "@/lib/private/caravan-asks";
import { caravanSuggestions } from "@/lib/private/caravans";

import {
  agendaItem,
  askWords,
  calendarWords,
  caravanSuggestionWords,
} from "../../../../_ui/calendar-data";
import { openCalendar } from "../../../../_ui/calendar-page";
import { CalendarNav } from "../../../../_ui/CalendarNav";
import { CalendarWeekBar } from "../../../../_ui/CalendarWeekBar";
import { CaravanAsks } from "../../../../_ui/CaravanAsks";
import { CaravanBoard } from "../../../../_ui/CaravanBoard";
import { SignedInFrame } from "../../../../_ui/Frame";

export default async function CaravansPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const page = await openCalendar(
    params,
    searchParams,
    async (db, access, monday) => {
      const zone = getEnv().SERVER_TZ;
      const [days, roster, asks] = await Promise.all([
        calendarDays(db, access, monday, addDays(monday, 6)),
        pickableMembers(db, access),
        caravanAskList(db, access, zone),
      ]);
      const caravans = days.filter((p) => p.entry.kind === "caravan");
      return {
        caravans,
        roster,
        asks,
        suggested: await caravanSuggestions(db, access, caravans, zone, new Date(), asks),
      };
    },
    "calendar/caravans",
  );
  const { access, slug, monday, ctx } = page;
  const { t, language } = ctx;
  const caravans = page.data.caravans.map((p) => agendaItem(p, ctx));
  const suggested = Object.fromEntries(
    [...page.data.suggested].map(([key, picks]) => [key, caravanSuggestionWords(picks, ctx)]),
  );
  // Name order, not might order: the picker is not a ranking (D75).
  const roster = [...page.data.roster].sort((a, b) => a.name.localeCompare(b.name, language));
  return (
    <SignedInFrame
      access={access}
      language={language}
      t={t}
      current="caravans"
      waiting={page.waiting}
    >
      <h1 className="font-display text-display-lg">{t["tab.days"]}</h1>
      <CalendarNav
        slug={slug}
        current="caravans"
        t={t}
        on={access.features.on}
        query={`?week=${monday}`}
      />
      <CalendarWeekBar
        href={(w) => `/w/${slug}/calendar/caravans?week=${w}`}
        monday={monday}
        thisWeek={page.thisWeek}
        t={t}
        language={language}
        offset={page.offset}
      />
      <CaravanBoard
        items={caravans}
        roster={roster}
        suggested={suggested}
        words={calendarWords(t)}
        slug={slug}
      />
      <CaravanAsks asks={askWords(page.data.asks, ctx)} t={t} />
      {caravans.length === 0 && (
        <p className="mt-2">
          <a
            href={`/w/${slug}/calendar?week=${monday}`}
            className="inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4"
          >
            {t["calendar.caravans.add"]}
          </a>
        </p>
      )}
    </SignedInFrame>
  );
}
