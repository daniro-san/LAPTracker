// /w/[slug]/plans/[id] (issue 1029, D176): one map plan's editor on A2's true-scale map, with how it started
// (issue 1092) and the other tracked alliances' centres as context (issue 1093), worded here. Behind the
// `map-planner` flag (off: 404) and the Insights switch (D126); officers only (requireWorkspace, D71). Another
// workspace's plan, a deleted one or none is 404.
import { notFound } from "next/navigation";

import { PageHead } from "@/lib/brand/components/layout/PageHead";
import { dateWords } from "@/lib/date-words";
import { isOn } from "@/lib/flags";
import { deskTimeWords } from "@/lib/private/as-of";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { whenIn } from "@/lib/private/kvk-map-words";
import { TRAIL_DAYS } from "@/lib/private/map-now";
import { mapPlanView, type MapPlanView } from "@/lib/private/map-plan";
import type { PlanLeftWhy } from "@/lib/schema";
import { trackerSpan } from "@/lib/tracker-time";
import { fill } from "@/lib/words";

import { SignedInFrame } from "../../../../_ui/Frame";
import { clustersOf, expandWordsOf, frameWordsOf } from "../../../../_ui/kvk-map-scene-data";
import { planWordsOf } from "../../../../_ui/map-plan-words";
import { MapPlanEditor } from "../../../../_ui/MapPlanEditor";
import { openRollCall } from "../../../../_ui/roll-call-page";

const LINK =
  "inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4";

type Ctx = { t: WorkspaceDictionary; language: WorkspaceLanguage; zone: string };

/** How the plan started from members' places: the places' range of tracker times, the one server copied and
 * the rule that picked it (issue 1099; a plan from before then names none), and who got no spot. */
function startOf(start: MapPlanView["start"], { t, language, zone }: Ctx) {
  if (!start) return null;
  const days = Math.max(...TRAIL_DAYS);
  const { server, by } = start;
  const span = trackerSpan(start.oldest, start.newest, deskTimeWords(language, zone));
  const none = server === null ? t["mapPlan.start.none"] : t["mapPlan.start.noneOn"];
  const copied =
    by === null
      ? null
      : server === null
        ? t["mapPlan.start.server.unnamed"]
        : t[`mapPlan.start.server.${by}`];
  const line = [
    span ? fill(t["mapPlan.start.line"], span) : fill(none, { days, server: server ?? "" }),
    copied && fill(copied, { server: server ?? "" }),
  ]
    .filter(Boolean)
    .join(" ");
  const why = (w: PlanLeftWhy) =>
    w === "none" ? fill(t["mapPlan.left.none"], { days }) : t[`mapPlan.left.${w}`];
  return { line, left: start.left.map((l) => ({ uid: l.uid, name: l.name, why: why(l.why) })) };
}

/** The other alliances' centres with their "TAG · n", when; null when the desk map has none. */
function othersOf(plan: MapPlanView, { t, language, zone }: Ctx) {
  if (plan.clusters.length === 0 || !plan.clustersAt) return null;
  const when = whenIn(zone, language, plan.clustersAt);
  return {
    clusters: clustersOf(plan.clusters, t, language),
    asOf: fill(t["mapPlan.others.asOf"], when),
    png: fill(t["mapPlan.png.others"], { ...when, list: "{list}" }),
  };
}

/** The plan map's words (MapPlanMap.tsx). */
function mapWordsOf(t: WorkspaceDictionary, language: WorkspaceLanguage) {
  const w = planWordsOf(t);
  return {
    fit: t["insights.map.fit"],
    zoomIn: t["insights.map.zoomIn"],
    zoomOut: t["insights.map.zoomOut"],
    add: w["mapPlan.add"],
    axes: t["insights.map.axes"],
    frame: frameWordsOf(t, language),
    why: {
      spot: w["mapPlan.why.spot"],
      castle: w["mapPlan.why.castle"],
      city: w["mapPlan.why.city"],
      off: w["mapPlan.why.off"],
    },
    moveHere: w["mapPlan.moveHere"],
    dropHere: w["mapPlan.dropHere"],
    addMember: w["mapPlan.addMember"],
    addMemberHint: w["mapPlan.addMember.hint"],
    addMemberNone: w["mapPlan.addMember.none"],
    addMemberFind: w["mapPlan.addMember.find"],
    others: w["mapPlan.others"],
    inView: t["insights.map.others"],
  };
}

export default async function MapPlanPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!(await isOn("map-planner")) || !/^[1-9]\d{0,8}$/.test(raw)) notFound();
  const page = await openRollCall(
    params,
    `plans/${id}`,
    (db, access, today) => mapPlanView(db, access, id, today),
    "insights",
  );
  if (!page.data) notFound();
  const { access, slug, t, language, zone, waiting, data: plan } = page;
  const w = planWordsOf(t);
  const when = dateWords(language, zone).at(plan.updatedAt);
  return (
    <SignedInFrame
      access={access}
      language={language}
      t={t}
      current="insights"
      waiting={waiting}
      wide
    >
      <p>
        <a href={`/w/${slug}/plans`} className={LINK}>
          {`‹ ${w["mapPlan.back"]}`}
        </a>
      </p>
      <PageHead title={plan.name} />
      <p className="mt-1 text-body-sm text-ink/80">
        {plan.updatedBy
          ? fill(w["mapPlan.edited"], { who: plan.updatedBy, when })
          : fill(w["mapPlan.editedNobody"], { when })}
      </p>
      <MapPlanEditor
        slug={slug}
        plan={{
          id: plan.id,
          name: plan.name,
          rev: plan.rev,
          spots: plan.spots,
          top: plan.top,
          castle: plan.castle,
        }}
        members={plan.members}
        start={startOf(plan.start, { t, language, zone })}
        others={othersOf(plan, { t, language, zone })}
        words={{
          ...w,
          kind: w[`mapPlan.kind.${plan.kind}`],
          expand: expandWordsOf(t),
          map: mapWordsOf(t, language),
        }}
      />
    </SignedInFrame>
  );
}
