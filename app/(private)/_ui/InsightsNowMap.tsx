// Insights → the desk map's Now view (issue 1088; D163 amendment 2026-11-30g), with the `kvk-map-a2` flag: each
// own member at their newest last known place, a tap for their trail over the last days, and the way to the
// KvK map, which lives in the debrief. Every word is made on the server (map-now-data.ts). The card coming on
// screen counts as `ws_kvk_map_used` `now_open`; never who, which or where.
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import type { MapNow } from "@/lib/private/map-now";

import { Card } from "./InsightsBars";
import { NOW_CARD, nowModel } from "./map-now-data";
import { NowMapBody } from "./NowMapBody";
import { Seen } from "./Seen";

export function NowMapCard(props: {
  now: MapNow;
  slug: string;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  zone: string;
}) {
  const { now, t } = props;
  const model = nowModel(now, props);
  return (
    <Card id={NOW_CARD} title={t["insights.now.head"]} based={[]}>
      <Seen target={NOW_CARD} event="ws_kvk_map_used" properties={{ action: "now_open" }} />
      <NowMapBody model={model} />
      <a
        href={model.kvk.href}
        className="mt-2 inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4"
      >
        {model.kvk.label}
      </a>
    </Card>
  );
}
