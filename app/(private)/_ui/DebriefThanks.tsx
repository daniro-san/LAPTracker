// The KvK debrief's Thanks (issues 872, 920, 960, 1005): the lead, the late-Start line, the top-5 share, then
// every member with kills gained in name order (D75: never a ranking), each with their gain, might change,
// Fighting in the mud line and place line, as real text. A list longer than THANKS_FIRST shows its first rows
// and the rest under "Show all (n)" (#975), still in name order; the place note and the support line stay
// outside the fold. Names are ph-no-capture.
import type { ReactNode } from "react";

import { AsOf } from "@/app/_ui/AsOf";
import { NEAR_TILES } from "@/config/kvk-map";
import { getEnv } from "@/lib/env";
import { deskLateStart } from "@/lib/private/as-of";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { percent, signed } from "@/lib/private/insights-format";
import type { KvkDebrief } from "@/lib/private/kvk-debrief";
import { thanksLine } from "@/lib/private/kvk-debrief-card";
import { mudLine, placeLine, type MudLine } from "@/lib/private/kvk-mud";
import { fill } from "@/lib/words";

import { Name } from "./DebriefMud";
import { FirstThenFold } from "./Fold";
import { Card } from "./InsightsBars";
import { Seen } from "./Seen";

/** Thanked members shown before "Show all (n)": about one and a half phone screens of rows. */
export const THANKS_FIRST = 8;

/** A debrief list row: its label and figure on one line, a hairline above. */
export const ROW = "flex items-baseline justify-between gap-x-3 border-t border-rule py-1.5";

/** A debrief card's line of text. */
export function Line({ children }: { children: ReactNode }) {
  return <p className="text-body-sm text-ink/80">{children}</p>;
}

/** Where a thanked member's city stood at the fight readings (issue 1005); nothing with no place seen. */
function PlaceLine({ line, t }: { line: MudLine | null; t: WorkspaceDictionary }) {
  const text = placeLine(line, t);
  return text && <span className="basis-full text-ink/70">{text}</span>;
}

export function DebriefThanks(props: {
  d: KvkDebrief;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  pick: boolean;
}) {
  const { d, t, language, pick } = props;
  const rows = d.thanks.map((p) => (
    <li key={p.uid} className={`${ROW} flex-wrap`}>
      <span className="min-w-0">
        <Name uid={p.uid} name={p.name} pick={pick} />
        {p.switched && <span className="ml-1 text-ink/70">({t["debrief.thanks.switched"]})</span>}
      </span>
      <span className="flex flex-col items-end whitespace-nowrap tabular-nums">
        <span>{signed(p.gain, language)}</span>
        {p.might !== null && (
          <span className="text-ink/70">
            {fill(t["debrief.thanks.might"], { change: signed(p.might, language) })}
          </span>
        )}
      </span>
      {d.mud && <span className="basis-full text-ink/70">{mudLine(p.mud, d.mud.fights, t)}</span>}
      {d.mud && <PlaceLine line={p.mud} t={t} />}
    </li>
  ));
  return (
    <Card id="debrief-thanks" title={t["debrief.thanks.head"]} based={[]}>
      <Line>{thanksLine(d, { t, language })}</Line>
      <AsOf text={deskLateStart(d.startAt, d.at, t, language, getEnv().SERVER_TZ)} />
      {d.top !== null && d.gained !== null && d.gained > 0 && (
        <Line>{fill(t["debrief.thanks.top"], { share: percent(d.top / d.gained, language) })}</Line>
      )}
      {d.thanks.some((p) => p.might !== null) && (
        <>
          <Line>{t["debrief.thanks.mightNote"]}</Line>
          <Seen
            target="debrief-thanks"
            event="ws_debrief_viewed"
            properties={{ card: "might_lost" }}
          />
        </>
      )}
      {rows.length > 0 && (
        <FirstThenFold
          rows={rows}
          first={THANKS_FIRST}
          className="ph-no-capture mt-1 text-body-sm"
          t={t}
        />
      )}
      {d.mud && d.thanks.some((p) => placeLine(p.mud, t)) && (
        <p className="mt-2 border-t border-rule pt-2 text-body-sm text-ink/80">
          {fill(t["debrief.place.note"], { near: NEAR_TILES })}
        </p>
      )}
      <p className="mt-2 border-t border-rule pt-2 text-body-sm">{t["debrief.thanks.support"]}</p>
    </Card>
  );
}
