// /w/[slug]/plans (issue 1029, D176): the alliance's map plans, the last saved first, each with its type, its
// number of spots and who saved it last and when; then "New plan". Behind the `map-planner` flag (off: 404)
// and the Insights switch (D126); officers only (requireWorkspace, D71). After a delete, "Plan deleted." with
// Undo (`?deleted=&undo=`).
import { notFound } from "next/navigation";

import { PageHead } from "@/lib/brand/components/layout/PageHead";
import { dateWords } from "@/lib/date-words";
import { isOn } from "@/lib/flags";
import { TRAIL_DAYS } from "@/lib/private/map-now";
import { mapPlanList } from "@/lib/private/map-plan";
import { fill, plural } from "@/lib/words";

import { SignedInFrame } from "../../../_ui/Frame";
import { planWordsOf } from "../../../_ui/map-plan-words";
import { MapPlanDeleted, MapPlanNew } from "../../../_ui/MapPlanList";
import { openRollCall } from "../../../_ui/roll-call-page";

const LINK =
  "inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4";

export default async function MapPlansPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await isOn("map-planner"))) notFound();
  const search = await searchParams;
  const { access, slug, t, language, zone, data, waiting } = await openRollCall(
    params,
    "plans",
    (db, access) => mapPlanList(db, access),
    "insights",
  );
  const w = planWordsOf(t);
  const when = dateWords(language, zone);
  const deleted = Number(search.deleted);
  const undo = typeof search.undo === "string" ? search.undo : null;
  return (
    <SignedInFrame access={access} language={language} t={t} current="insights" waiting={waiting}>
      <PageHead title={w["mapPlan.title"]} />
      <p className="mt-2 text-body-sm">{w["mapPlan.lead"]}</p>
      {Number.isInteger(deleted) && deleted > 0 && undo && (
        <MapPlanDeleted slug={slug} id={deleted} requestId={undo} words={w} />
      )}
      {data.length === 0 ? (
        <p className="mt-4">{w["mapPlan.none"]}</p>
      ) : (
        <ul className="ph-no-capture mt-4">
          {data.map((p) => (
            <li key={p.id} className="border-t border-rule py-2 first:border-t-0">
              <a href={`/w/${slug}/plans/${p.id}`} className={LINK}>
                <bdi>{p.name}</bdi>
              </a>
              <p className="text-body-sm">
                {[
                  w[`mapPlan.kind.${p.kind}`],
                  fill(
                    plural(
                      p.spots,
                      { one: w["mapPlan.spots.one"], other: w["mapPlan.spots.other"] },
                      language,
                    ),
                    {
                      n: p.spots,
                    },
                  ),
                  p.updatedBy
                    ? fill(w["mapPlan.edited"], { who: p.updatedBy, when: when.at(p.updatedAt) })
                    : fill(w["mapPlan.editedNobody"], { when: when.at(p.updatedAt) }),
                ].join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      )}
      <MapPlanNew
        slug={slug}
        words={{
          ...w,
          "mapPlan.server.unnamed": fill(w["mapPlan.server.unnamed"], {
            days: Math.max(...TRAIL_DAYS),
          }),
        }}
      />
    </SignedInFrame>
  );
}
