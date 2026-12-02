// The map planner's other alliances (issue 1093): each tracked alliance's centre, spaced from the spots' marks
// by the desk map's rule (MapPlanMap.tsx's `layerOf`, issue 1081), as A2's dotted mark (KvkMapEngraved.tsx's
// `Other`). Their "TAG · n" tags are placed with the spots' name tags by the desk map's one rule
// (map-plan-marks.ts's `planTags`: a tag never covers a spot, falls back to the tag alone, then to the "Other
// alliances in view" line) and drawn with them (MapPlanPieces.tsx). Drawn under the plan's pieces, so no spot
// is ever hidden, and never a tap target: a centre is context only and never blocks a spot. Only centres and
// sizes, never one of their members (D163).
import type { Tags } from "./kvk-map-others";
import { projectIn } from "./kvk-map-true-scale";
import type { SceneData } from "./kvk-map-view";
import { Other } from "./KvkMapEngraved";
import { scaled } from "./KvkMapMarks";
import { Others } from "./KvkMapTrueScale";
import type { View } from "./useMapView";

/** Under the map while shown: "Other alliances in view: …" for those with no room for a tag, and when the
 * centres were seen. */
export function OthersLines(props: { tags: Tags; shown: boolean; asOf: string; inView: string }) {
  if (!props.shown) return null;
  return (
    <>
      <Others tags={props.tags} text={props.inView} />
      <p data-plan-others-as-of="" className="mt-1 text-body-sm text-ink/80">
        {props.asOf}
      </p>
    </>
  );
}

export function PlanOthers({ view, clusters }: { view: View; clusters: SceneData["clusters"] }) {
  const to = projectIn(view.cam, view.size);
  return (
    <svg data-plan-others="" className="pointer-events-none absolute inset-0 size-full">
      {clusters.map((c) => (
        <g key={c.tag} transform={scaled(to(c.x, c.y))}>
          <Other />
        </g>
      ))}
    </svg>
  );
}
