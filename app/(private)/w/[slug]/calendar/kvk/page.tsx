// /w/[slug]/calendar/kvk?entry=&week= (issue 790, D161): a KvK entry's plan, from its Calendar entry's week.
// Roles with their people, a note, then "Make the message", which makes a notice draft the notice flow
// translates, copies and posts. Officers only (requireWorkspace, D71); under the Notices switch (D126).
// Issue 1030: the Opponent card first. Issue 1032: each name in the picker carries its top squad and usual
// hours lines; "not known" when there is no reading, never 0 (D75). Issue 1053: the Teams section, its leads
// proposed from the rally role as any desk language names it.
import { notFound } from "next/navigation";

import { getEnv } from "@/lib/env";
import { hhmm } from "@/lib/private/calendar-time";
import { calendarDates, stOf, titleOf } from "@/lib/private/calendar-words";
import {
  WORKSPACE_DICTIONARIES,
  type WorkspaceDictionary,
  type WorkspaceLanguage,
} from "@/lib/private/dictionary";
import { kvkPlanEn, type KvkPlanWords } from "@/lib/private/dictionary.kvk-plan";
import { compact } from "@/lib/private/insights-format";
import { kvkPlanView, type KvkPlanView } from "@/lib/private/kvk-plan";
import { DEFAULT_ROLES } from "@/lib/private/kvk-plan-message";
import { fill } from "@/lib/words";

import { SignedInFrame } from "../../../../_ui/Frame";
import { KvkOpponent } from "../../../../_ui/KvkOpponent";
import { KvkPlanEditor } from "../../../../_ui/KvkPlanEditor";
import { occasionOf, openRollCall } from "../../../../_ui/roll-call-page";
import { sheetWords } from "../../../../_ui/sheet-words";

/** The rally role's name in every desk language: its people are the teams' proposed leads (issue 1053). */
const RALLY_NAMES = Object.values(WORKSPACE_DICTIONARIES).map((d) => d["kvkPlan.role.rally"]);

const LINK =
  "inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4";

/** Issue 1032: the lines under a member's name in the picker. */
function pickLines(
  m: KvkPlanView["members"][number],
  view: Pick<KvkPlanView, "squadsOn" | "placed">,
  t: WorkspaceDictionary,
  language: WorkspaceLanguage,
): string[] {
  const time = hhmm(Math.floor((view.placed.minute ?? 0) / 60) * 60);
  const usual =
    m.usual === null
      ? "kvkPlan.pick.usualUnknown"
      : m.usual
        ? "kvkPlan.pick.usualYes"
        : "kvkPlan.pick.usualNo";
  const squad =
    m.squad === null
      ? t["kvkPlan.pick.squadUnknown"]
      : fill(t["kvkPlan.pick.squad"], { power: compact(m.squad, language) });
  return [...(view.squadsOn ? [squad] : []), fill(t[usual], { time })];
}

export default async function KvkPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const occasion = occasionOf(await searchParams);
  if (!occasion || !("entry" in occasion)) notFound();
  const page = await openRollCall(
    params,
    `calendar/kvk?entry=${occasion.entry}&week=${occasion.week}`,
    (db, access, _today, _language, zone) =>
      kvkPlanView(db, access, occasion.entry, occasion.week, zone, new Date()),
    "notices",
  );
  if (!page.data) notFound();
  const view = page.data;
  const { access, slug, t, language } = page;
  const words = Object.fromEntries(
    Object.keys(kvkPlanEn).map((k) => [k, t[k as keyof KvkPlanWords]]),
  ) as KvkPlanWords;
  const { placed } = view;
  return (
    <SignedInFrame access={access} language={language} t={t} current="days" waiting={page.waiting}>
      <p>
        <a href={`/w/${slug}/calendar?week=${placed.week}#d-${placed.day}`} className={LINK}>
          {`‹ ${t["kvkPlan.back"]}`}
        </a>
      </p>
      <h1 className="font-display text-display-lg">{t["kvkPlan.title"]}</h1>
      <p className="text-body-sm">
        {[
          titleOf(placed.entry, t),
          calendarDates(language).long(placed.day),
          stOf("kvk", placed.minute ?? 0, t),
        ].join(" · ")}
      </p>
      <p className="mt-2 text-body-sm">{t["kvkPlan.intro"]}</p>
      <KvkOpponent view={view.opponent} t={t} language={language} serverZone={getEnv().SERVER_TZ} />
      {/* A Confirm (issue 831) saves a new rev: the editor starts again from the saved plan. */}
      <KvkPlanEditor
        key={view.rev}
        slug={slug}
        entry={placed.entry.id}
        week={placed.week}
        roles={view.roles ?? DEFAULT_ROLES.map((k) => ({ name: t[k], uids: [] }))}
        suggested={view.roles === null}
        note={view.note}
        teams={view.teams}
        rallyNames={RALLY_NAMES}
        rally={t["kvkPlan.role.rally"]}
        squadsOn={view.squadsOn}
        time={hhmm(Math.floor((placed.minute ?? 0) / 60) * 60)}
        rev={view.rev}
        members={view.members.map((m) => ({
          uid: m.uid,
          name: m.name,
          away: m.away,
          lines: pickLines(m, view, t, language),
          squad: m.squad,
          usual: m.usual,
        }))}
        noticeId={view.noticeId}
        asks={view.asks}
        words={words}
        sheet={sheetWords(t)}
      />
    </SignedInFrame>
  );
}
