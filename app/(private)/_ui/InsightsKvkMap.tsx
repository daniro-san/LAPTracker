// The KvK map (issues 791, 817; D163 amendment 2026-11-28f): on Insights, or with the `kvk-map-a2` flag on the
// KvK debrief, next to its mud cards (issue 1088; Insights then shows the Now view). The own alliance's members at their
// last known places, at any stored reading of a running or past KvK. Every word and number is made on the
// server (kvk-map-card-data.ts); KvkMapBody draws them round a small client scene (KvkMapScene, D68) and
// checks for new readings without reloading Insights. The note that says what a place is and is not stays
// beside the plot. A reading's time is the tracker's own, never the time of a place, and nothing is counted,
// filtered or ranked by distance from the castle; at true scale the readout says how far a member's own
// place is from the mud (issue 1044, D163 amendment 2026-11-30d). The KvK and the reading are in the address
// (`?mapEvent=&reading=`): a KvK or a reading that is not there says so and no other takes its place. Nobody is
// selected until someone is chosen (D75); the readout then names them, with ‹ › steps (D158 rule 7 (a)). On
// a phone the note, the controls and the plot come right under the choices; the rest is under the map. The
// card coming on screen counts as `ws_kvk_map_used` `open`, and `true_scale` with that map (issue 1064).
import Link from "next/link";

import { getEnv } from "@/lib/env";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import type { InsightsLevels } from "@/lib/private/insights-days-words";
import type { KvkMapView } from "@/lib/private/kvk-map";

import { Card } from "./InsightsBars";
import { hrefOf, MAP_CARD, mapPage, openModel } from "./kvk-map-card-data";
import { KvkMapBody } from "./KvkMapBody";
import { KvkMudPlaces } from "./KvkMudPlaces";
import { Seen } from "./Seen";

export function KvkMapCard(props: {
  view: KvkMapView;
  levels: InsightsLevels;
  slug: string;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  /** The map at true scale and full width (issue 928, the `kvk-map-a2` flag); off, today's map. */
  trueScale?: boolean;
}) {
  const { view, levels, slug, t, language, trueScale = false } = props;
  const title = t["insights.map.head"];
  const { events, found } = view;
  const page = mapPage(slug, trueScale);
  const model = openModel(view, { slug, page, levels, t, language, zone: getEnv().SERVER_TZ });
  if (!model) {
    const why = !found ? "event.missing" : events.length > 0 ? "event.empty" : "none";
    return (
      <Card id={MAP_CARD} title={title} based={[t[`insights.map.${why}`]]}>
        {events.length > 0 && (
          <Link
            href={hrefOf({ page, levels }, null, null)}
            scroll={false}
            prefetch={false}
            className="tint-button inline-flex min-h-11 items-center px-2 text-body-sm font-semibold underline"
          >
            {t["insights.map.event.newest"]}
          </Link>
        )}
      </Card>
    );
  }
  return (
    <Card id={MAP_CARD} title={title} based={[]}>
      <Seen target={MAP_CARD} event="ws_kvk_map_used" properties={{ action: "open" }} />
      {trueScale && (
        <Seen target={MAP_CARD} event="ws_kvk_map_used" properties={{ action: "true_scale" }} />
      )}
      <KvkMapBody model={model} trueScale={trueScale} />
      {view.mud && <KvkMudPlaces mud={view.mud} t={t} trueScale={trueScale} />}
    </Card>
  );
}
