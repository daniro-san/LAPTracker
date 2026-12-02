// A member's own page (issue 487, D142): their progress over 30 days (D68: the line in SVG, every label and
// number in HTML beside it), this week against their own last week (the member card's day bars), their
// squads (the member card's lineup, D136) and where they are needed this week. Their own data only. Issue 914:
// the public player page's head (photo, name, facts, as of) and its 7, 30 and 90 days chips, in its words.
import { AsOf } from "@/app/_ui/AsOf";
import { DossierHead } from "@/app/_ui/DossierHead";
import { GrowthRanges } from "@/app/_ui/GrowthCard";
import { PlayerAvatar } from "@/app/_ui/Pictures";
import { en, withEnglish, type Dictionary } from "@/lib/copy";
import type { GrowthRange } from "@/lib/growth-range";
import { TRANSLATIONS } from "@/lib/i18n";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import type { MeView } from "@/lib/private/me";
import type { Series } from "@/lib/private/me-parts";
import type { Photo } from "@/lib/queries";
import { fill } from "@/lib/words";

import { LineChart } from "../../_ui/charts/LineChart";
import { Ended } from "./Ended";
import { MemberLastDays } from "./MemberLastDays";
import { MemberSquads } from "./MemberSquads";
import { NoData } from "./NoData";

type Shown = Extract<MeView, { left: false }>;

const CARD = "drawn-card mt-4 px-4 py-4 first:mt-0";
const HEAD = "font-subhead text-display-sm";

/** The public pages' words for the chart's accessible name (D68's `ledger.chart`), the head's labels and the
 * range chips, so they read as on the player page. */
const chartCopy = (language: WorkspaceLanguage): Dictionary =>
  language === "en" ? en : withEnglish(TRANSLATIONS[language]);

function Chart(props: {
  id: string;
  series: Series;
  language: WorkspaceLanguage;
  f: ChartFormats;
}) {
  const { series, f } = props;
  return (
    <div className="mt-3">
      <p className="text-body-sm tabular-nums">{series.line}</p>
      <LineChart
        points={series.points.map((p) => ({ at: new Date(`${p.day}T12:00:00Z`), value: p.value }))}
        label={series.label}
        value={f.compact}
        date={f.date}
        time={() => ""}
        small
        copy={chartCopy(props.language)}
        readout={{ id: props.id }}
      />
    </div>
  );
}

interface ChartFormats {
  compact: (n: number) => string;
  date: (d: Date) => string;
}

/** The player page's head for the member's own player: the photo by their link's uid, their name and facts. */
export function MeHead({
  view,
  photo,
  t,
  language,
}: {
  view: Shown;
  photo: Photo;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
}) {
  const copy = chartCopy(language);
  const { head } = view;
  return (
    <div className="mb-4">
      <DossierHead
        level={2}
        picture={<PlayerAvatar uid={head.uid} photo={photo} size="lg" />}
        title={<bdi>{view.name}</bdi>}
        facts={[
          { key: "might", label: copy.ledger.might, value: head.might },
          { key: "kills", label: copy.ledger.kills, value: head.kills },
          { key: "quest", label: t["me.head.quests"], value: head.quests },
        ]}
      />
      <AsOf className="mt-1" text={head.asOf} />
    </div>
  );
}

export function MeProgress(props: {
  view: Shown;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  f: ChartFormats;
  range: GrowthRange;
  /** The chip's address for a range. */
  hrefOf: (r: GrowthRange) => string;
}) {
  const { view, t } = props;
  const { might, kills, kvk, last } = view.progress;
  return (
    <section aria-labelledby="me-progress" className={CARD}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="me-progress" className={HEAD}>
          {t["me.progress.head"]}
        </h2>
        <GrowthRanges range={props.range} hrefOf={props.hrefOf} copy={chartCopy(props.language)} />
      </div>
      {/* D75: thanks first, before the charts. Their own last KvK only, never beside anyone else's. */}
      {last && (
        <div id="me-last-kvk" className="mt-1">
          <p>
            {last.thanks && <span className="font-semibold">{last.thanks} </span>}
            <span className="tabular-nums">{last.line}</span>
          </p>
          <AsOf text={last.tracker} />
        </div>
      )}
      <p className="mt-1 text-body-sm text-ink/75">
        {fill(t["me.progress.lead"], { n: props.range })}
      </p>
      {kvk && <p className="mt-2 font-semibold">{kvk}</p>}
      {!might && !kills && <p className="mt-2 text-body-sm">{t["me.progress.early"]}</p>}
      {might && <Chart id="might" series={might} language={props.language} f={props.f} />}
      {kills && <Chart id="kills" series={kills} language={props.language} f={props.f} />}
    </section>
  );
}

export function MeWeek({ view, t }: { view: Shown; t: WorkspaceDictionary }) {
  return (
    <section aria-labelledby="me-week" className={CARD}>
      <h2 id="me-week" className={HEAD}>
        {t["me.week.head"]}
      </h2>
      <p className="mt-1 text-body-sm">{t["me.week.thanks"]}</p>
      <p className="mt-1 text-body-sm text-ink/75">{t["me.week.lead"]}</p>
      {view.week ? (
        <>
          {/* ph-no-capture: session replay records the bars as an empty box, so no bar height reaches
              analytics (the member's daily values are never sent to analytics). */}
          <div className="ph-no-capture">
            <MemberLastDays days={{ ...view.week, head: "" }} />
          </div>
          <ul className="mt-3 text-body-sm text-ink/70">
            <li>
              <span aria-hidden="true">
                <NoData label={view.week.noData} />
              </span>{" "}
              {t["me.week.legend"]}
            </li>
            <li>{t["me.week.legendNone"]}</li>
            <li>{t["me.week.legendZero"]}</li>
          </ul>
        </>
      ) : (
        <p className="mt-2 text-body-sm">{t["me.week.early"]}</p>
      )}
    </section>
  );
}

export function MeSquads({ view }: { view: Shown }) {
  return (
    <section aria-label={view.squads.head} className={CARD}>
      <MemberSquads squads={view.squads} mineFirst />
    </section>
  );
}

/** `since`: when the server rendered the page (epoch ms), for "Ended" until the browser's clock takes over. */
export function MeNeeded({
  view,
  t,
  since,
}: {
  view: Shown;
  t: WorkspaceDictionary;
  since: number;
}) {
  return view.needed.length === 0 ? (
    <p className="py-2 text-body-sm">{t["me.needed.none"]}</p>
  ) : (
    <ul>
      {view.needed.map(({ line, when, step }) => (
        <li key={line} className="border-t border-rule py-2 text-body-sm first:border-t-0">
          {when ? (
            <Ended
              {...when}
              words={{ started: t["calendar.started"], ended: t["calendar.ended"] }}
              since={since}
            >
              {line}
            </Ended>
          ) : (
            line
          )}
          {step && <span className="mt-1 block font-semibold">{step}</span>}
        </li>
      ))}
    </ul>
  );
}
