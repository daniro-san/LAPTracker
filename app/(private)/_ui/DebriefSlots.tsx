// The KvK debrief's "By 15 minutes" (issue 284), under "When the kills came": the same kills in the 15-minute
// slots of the alliance's readings (`kvkSlots`), drawn as the fight clock's strip (`PulseStrip`) with the KvK's
// hours shaded. The busiest 30 minutes come first, with the kills no slot holds beside them, so unread time never
// reads as calm; the key sits under the strip and a readout with 44 px steps under that (D158 rule 7 (a)).
// The chosen slot opens, in a native <details>, who gained kills in it, in name order with nothing beside a name
// (D75, D158 rule 7 (c)): never who did not. Names are ph-no-capture.
import { Readout, ReadoutChosen } from "@/app/_ui/charts/Readout";
import { makeClock } from "@/app/_ui/format";
import { PulseStrip } from "@/app/_ui/PulseStrip";
import { clockColumns } from "@/lib/fight-clock";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import type { KvkDebrief } from "@/lib/private/kvk-debrief";
import type { KvkSlotsWords } from "@/lib/private/kvk-debrief-slots";

import { Name } from "./DebriefMud";
import { Line } from "./DebriefThanks";
import { Sub } from "./InsightsBars";
import { Caret } from "./InsightsSets";

export function DebriefSlots(props: {
  w: KvkSlotsWords;
  d: KvkDebrief;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  everyMin: number;
  zone: string;
  pick: boolean;
}) {
  const { w, d, t, language, everyMin, pick } = props;
  const who = d.slots?.who ?? [];
  const peak = Math.max(0, ...w.clock.slots.map((s) => s.kills ?? 0));
  return (
    <>
      <Sub>{t["debrief.slots.head"]}</Sub>
      <Line>{w.lead}</Line>
      <p className="mt-1 text-body-sm text-ink/70">{w.rest}</p>
      <Readout
        id="debrief-slots"
        items={w.items}
        initial={w.initial}
        words={{ earlier: t["drill.earlier"], later: t["drill.later"] }}
        after={w.items.map((item, k) =>
          item.who ? (
            <ReadoutChosen key={item.label} at={k}>
              <details className="group/set">
                <summary className="tint-button flex min-h-11 cursor-pointer list-none items-center py-1.5 font-semibold [&::-webkit-details-marker]:hidden">
                  {item.who}
                  <Caret />
                </summary>
                <ul
                  aria-label={item.who}
                  className="ph-no-capture ms-1 mb-2 flex flex-wrap gap-x-4 border-s-2 border-plum/30 ps-3"
                >
                  {d.thanks
                    .filter((p) => (who[k] ?? []).includes(p.uid))
                    .map((p) => (
                      <li key={p.uid} className="flex min-h-11 min-w-0 items-center">
                        <Name uid={p.uid} name={p.name} pick={pick} />
                      </li>
                    ))}
                </ul>
              </details>
            </ReadoutChosen>
          ) : null,
        )}
      >
        <div className="mt-2">
          <PulseStrip
            columns={clockColumns([w.clock])}
            clock={w.clock}
            peak={peak}
            everyMin={everyMin}
            zone={makeClock(language, props.zone)}
            words={{
              kills: t["debrief.slots.kills"],
              noUpdate: t["debrief.slots.noUpdate"],
              noReading: t["debrief.slots.noReading"],
            }}
            locale={language}
            band={w.band}
          />
          <p className="mt-1 text-body-sm text-ink/70">{w.key}</p>
        </div>
      </Readout>
    </>
  );
}
