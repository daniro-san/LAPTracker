// The map planner's other alliances (issue 1093): each tracked alliance's centre as A2's dotted mark with its
// "TAG · n" (KvkMapEngraved.tsx's `Other`, kvk-map-others.ts's tags, the desk map's rule: a tag never covers a
// spot, falls back to the tag alone, then to the "Other alliances in view" line). Drawn under the plan's
// pieces, so no spot is ever hidden, and never a tap target: a centre is context only and never blocks a
// spot. Only centres and sizes, never one of their members (D163).
import { withOthers, type Tags } from "./kvk-map-others";
import { HALF, projectIn } from "./kvk-map-true-scale";
import type { SceneData } from "./kvk-map-view";
import { Other } from "./KvkMapEngraved";
import { scaled, shareOf } from "./KvkMapMarks";
import { Label } from "./KvkMapScene";
import { Others } from "./KvkMapTrueScale";
import type { Spot } from "./map-plan-edit";
import type { View } from "./useMapView";

type Shown = { view: View; clusters: SceneData["clusters"]; tags: Tags };

/** The other alliances while shown (`others.clusters` not null) at a measured view, with their tags kept off
 * every spot's footprint (a spot has no tag of its own); else null. */
export function othersAt(
  others: { clusters: SceneData["clusters"] | null } | null,
  spots: Spot[],
  view: View | null,
  castle: { x: number; y: number },
): Shown | null {
  const clusters = others?.clusters;
  if (!clusters || !view) return null;
  const to = projectIn(view.cam, view.size);
  // The circle round a spot's 3 × 3 footprint, in pixels.
  const r = HALF * view.cam.s * Math.SQRT2;
  const places = spots.map((s) => ({ ...to(s.x, s.y), body: r, reach: r }));
  const marks = { lines: spots.map(() => []), places, first: -1 };
  return { view, clusters, tags: withOthers(clusters, marks, view, castle) };
}

/** Under the map while shown: "Other alliances in view: …" for those with no room for a tag, and when the
 * centres were seen. */
export function OthersLines(props: { others: Shown | null; asOf: string; inView: string }) {
  if (!props.others) return null;
  return (
    <>
      <Others tags={props.others.tags} text={props.inView} />
      <p data-plan-others-as-of="" className="mt-1 text-body-sm text-ink/80">
        {props.asOf}
      </p>
    </>
  );
}

export function PlanOthers(props: Shown) {
  const { view, clusters, tags } = props;
  const to = projectIn(view.cam, view.size);
  return (
    <>
      <svg data-plan-others="" className="pointer-events-none absolute inset-0 size-full">
        {clusters.map((c) => (
          <g key={c.tag} transform={scaled(to(c.x, c.y))}>
            <Other />
          </g>
        ))}
      </svg>
      {tags.boxes.map(
        (box, n) =>
          box && (
            <Label
              key={n}
              box={{ ...box, ...shareOf(box, view.size) }}
              lines={tags.lines[n] ?? []}
              tag
            />
          ),
      )}
    </>
  );
}
