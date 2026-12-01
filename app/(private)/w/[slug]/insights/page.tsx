// /w/[slug]/insights (issue 489): the officers' analysis of their own alliance, a view of Members. The
// week's pulse, effort at every might level with "Quiet contributors", the membership flow, KvK cost and
// recovery, the map of last known places (issue 791: a KvK's readings; with the `kvk-map-a2` flag, the Now
// view of members' newest places, issue 1088, and the KvK map moves to the debrief), squads seen, the Raid Shield history and the
// members' time zones, all from data already stored (0 upstream calls). The access check runs before anything is read (D71); a page turned
// off for the alliance goes to Home (D126).
// Nobody is ranked: names show in a thanks list, a help list, and behind a tap on a count, the members it
// counts in name order with nothing beside them (D75, D114, issue 678). Every section says what it rests on.
import { redirect } from "next/navigation";

import { MarginNote } from "@/lib/brand/components/layout/MarginNote";
import { PageHead } from "@/lib/brand/components/layout/PageHead";
import { Spread } from "@/lib/brand/components/layout/Spread";
import { getEnv } from "@/lib/env";
import { isOn } from "@/lib/flags";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { channelNames } from "@/lib/private/discord-webhooks";
import { thanksSwitches } from "@/lib/private/features";
import { insightsView } from "@/lib/private/insights";
import {
  flowDaysWords,
  flowDayWords,
  levelsOf,
  pulseDaysWords,
  pulseDayWords,
  type InsightsLevels,
} from "@/lib/private/insights-days-words";
import {
  kvkLevelWords,
  kvkWords,
  shieldWords,
  squadsWords,
} from "@/lib/private/insights-more-words";
import { insightsWords } from "@/lib/private/insights-words";
import { askedOf, kvkMapView } from "@/lib/private/kvk-map";
import { mapNowView } from "@/lib/private/map-now";

import { SignedInFrame } from "../../../_ui/Frame";
import { EffortCard } from "../../../_ui/InsightsEffort";
import { KvkMapCard } from "../../../_ui/InsightsKvkMap";
import { KvkCard, ShieldCard, SquadsCard } from "../../../_ui/InsightsMore";
import { NowMapCard } from "../../../_ui/InsightsNowMap";
import { FlowCard, PulseCard } from "../../../_ui/InsightsSections";
import { InsightsSetMemory } from "../../../_ui/InsightsSetMemory";
import { TimeCards } from "../../../_ui/InsightsUsual";
import { hrefOf, mapPage } from "../../../_ui/kvk-map-card-data";
import { ViewSwitch } from "../../../_ui/MembersHead";
import { openRollCall } from "../../../_ui/roll-call-page";
import { PANE_ID } from "../../../_ui/SetSheet";
import { sharePropsFor } from "../../../_ui/share-thanks-data";

/** The margin: the side pane a set of 13 to 60 opens in from 1024 px (SetSheet, D158), then the rules. */
function Margin({ t }: { t: WorkspaceDictionary }) {
  return (
    <>
      <div id={PANE_ID} className="lg:sticky lg:top-2 lg:mb-6 lg:empty:hidden" />
      <MarginNote title={t["insights.rules.head"]}>
        {(["read", "none", "left", "private"] as const).map((k) => (
          <p key={k} className="border-t border-rule py-2 text-body-sm first:border-t-0">
            {t[`insights.rules.${k}`]}
          </p>
        ))}
      </MarginNote>
    </>
  );
}

/** Issue 1029: the map plans, behind the `map-planner` flag. */
const PlansLink = ({ slug, t }: { slug: string; t: WorkspaceDictionary }) => (
  <a
    href={`/w/${slug}/plans`}
    className="inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4"
  >
    {t["mapPlan.open"]}
  </a>
);

/** The thanks sheet of "Quiet contributors". Its help names this list, not the week's growth list (D114's
 * words stay on Members and Home). */
function quietShare(
  input: Omit<Parameters<typeof sharePropsFor>[0], "people">,
  words: ReturnType<typeof insightsWords>,
) {
  const { t } = input;
  const quiet = words.effort?.quiet ?? [];
  const share = sharePropsFor({
    ...input,
    people: quiet.map((q) => ({ ...q, did: ["steady"], line: t["insights.quiet.deed"] })),
  });
  share.words["share.pick.help"] = t["insights.quiet.pickHelp"];
  return share;
}

/** The page's read, after the access check (D71): the view, with the levels the address asks for. */
const openInsights = (params: Promise<{ slug: string }>, levels: InsightsLevels) =>
  openRollCall(
    params,
    "insights",
    async (db, access, _today, _language, zone) => {
      const now = new Date();
      const env = getEnv();
      const trueScale = await isOn("kvk-map-a2");
      // At true scale the desk map is the Now view; the KvK map is on the debrief (issue 1088).
      const map = trueScale
        ? { kind: "now" as const, now: await mapNowView(db, access, now, zone) }
        : {
            kind: "kvk" as const,
            view: await kvkMapView(
              db,
              access,
              now,
              { zone, windowMin: env.SNAPSHOT_WINDOW_MIN, everyMin: env.SAMPLE_EVERY_MIN },
              askedOf(levels),
            ),
          };
      const [view, channels, planner] = await Promise.all([
        insightsView(db, access, now, zone, {
          pulseWeek: levels.pulse,
          pulseDay: levels.pulseDay,
          flowDay: levels.flowDay,
        }),
        channelNames(db, access, env),
        isOn("map-planner"),
      ]);
      return { view, channel: channels.members, now, map, trueScale, planner };
    },
    "insights",
  );

/** An old address of the KvK map (`?mapEvent=`) goes to where the map is now, the debrief (issue 1088). */
function movedMap(trueScale: boolean, slug: string, levels: InsightsLevels) {
  if (trueScale && levels.mapEvent !== null)
    redirect(
      hrefOf({ page: mapPage(slug, true), levels }, Number(levels.mapEvent), levels.reading),
    );
}

/** The desk map: the Now view at true scale (issue 1088), else the KvK map. */
function DeskMap(props: {
  map: Awaited<ReturnType<typeof openInsights>>["data"]["map"];
  levels: InsightsLevels;
  slug: string;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
}) {
  const { map, levels, ...words } = props;
  return map.kind === "now" ? (
    <NowMapCard now={map.now} zone={getEnv().SERVER_TZ} {...words} />
  ) : (
    <KvkMapCard view={map.view} levels={levels} {...words} />
  );
}

export default async function InsightsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  /** A chart's next level (D158 rule 7): a week or a day of the pulse or the flow, a KvK and its day. */
  searchParams: Promise<Partial<Record<keyof InsightsLevels, string | string[]>>>;
}) {
  const levels = levelsOf(await searchParams);
  const { access, slug, t, language, today, data, waiting } = await openInsights(params, levels);
  movedMap(data.trueScale, slug, levels);
  const f = { t, language };
  const words = insightsWords(data.view, t, language);
  const noData = t["nodata.mark"];
  const nav = { base: `/w/${slug}/insights`, levels };
  const switches = { ...thanksSwitches(access), channel: data.channel };
  const share = quietShare({ slug, t, language, today, switches, roster: data.view.roster }, words);
  // At true scale (issue 928, the `kvk-map-a2` flag) the map uses the page's whole content width, under the
  // spread; off, it stays in the main column.
  const { trueScale } = data;
  const map = <DeskMap map={data.map} {...{ levels, slug, t, language }} />;
  const main = !data.view.newest ? (
    <p className="mt-2">{t["insights.early"]}</p>
  ) : (
    <>
      {words.pulse && (
        <PulseCard
          pulse={words.pulse}
          level={pulseDaysWords(data.view, f)}
          day={pulseDayWords(data.view, f)}
          {...{ nav, t, noData, slug }}
        />
      )}
      <InsightsSetMemory />
      {words.effort && <EffortCard effort={words.effort} {...{ t, noData, share, slug }} />}
      {words.flow && (
        <FlowCard
          flow={words.flow}
          level={flowDaysWords(data.view, levels.flow, f)}
          day={flowDayWords(data.view, f)}
          {...{ nav, t, noData, slug }}
        />
      )}
      <KvkCard
        kvk={kvkWords(data.view.kvk, data.view.newest, f, getEnv().DAILY_ROSTER_AT)}
        level={kvkLevelWords(data.view.kvk, data.view.newest, levels, f)}
        followUp={data.view.kvkFollowUp}
        {...{ slug, t, noData, nav }}
      />
      {!trueScale && map}
      {data.view.squads && (
        <SquadsCard squads={squadsWords(data.view.squads, { t, language })} t={t} noData={noData} />
      )}
      {data.view.shield && (
        <ShieldCard shield={shieldWords(data.view.shield, { t, language })} t={t} noData={noData} />
      )}
      <TimeCards view={data.view} now={data.now} {...{ slug, t, language }} />
    </>
  );
  return (
    <SignedInFrame
      access={access}
      language={language}
      t={t}
      current="insights"
      waiting={waiting}
      wide
    >
      <PageHead title={t["members.view.insights"]} />
      <ViewSwitch slug={slug} open="insights" on={access.features.on} t={t} />
      <p className="mt-2 text-body-sm text-ink/80">{t["insights.lead"]}</p>
      {data.planner && <PlansLink slug={slug} t={t} />}
      <div className="mt-4">
        <Spread main={main} margin={<Margin t={t} />} />
        {trueScale && data.view.newest && map}
      </div>
    </SignedInFrame>
  );
}
