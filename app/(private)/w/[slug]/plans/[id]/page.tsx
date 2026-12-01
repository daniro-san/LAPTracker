// /w/[slug]/plans/[id] (issue 1029, D176): one map plan's editor on A2's true-scale map. Behind the
// `map-planner` flag (off: 404) and the Insights switch (D126); officers only (requireWorkspace, D71). Another
// workspace's plan, a deleted one or none is 404.
import { notFound } from "next/navigation";

import { PageHead } from "@/lib/brand/components/layout/PageHead";
import { dateWords } from "@/lib/date-words";
import { isOn } from "@/lib/flags";
import { mapPlanView } from "@/lib/private/map-plan";
import { fill } from "@/lib/words";

import { SignedInFrame } from "../../../../_ui/Frame";
import { expandWordsOf, frameWordsOf } from "../../../../_ui/kvk-map-scene-data";
import { planWordsOf } from "../../../../_ui/map-plan-words";
import { MapPlanEditor } from "../../../../_ui/MapPlanEditor";
import { openRollCall } from "../../../../_ui/roll-call-page";

const LINK =
  "inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4";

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
    (db, access) => mapPlanView(db, access, id),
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
        plan={plan}
        members={plan.members}
        words={{
          ...w,
          kind: w[`mapPlan.kind.${plan.kind}`],
          expand: expandWordsOf(t),
          map: {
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
          },
        }}
      />
    </SignedInFrame>
  );
}
