// /w/[slug]/insights (issue 489): the officers' analysis of their own alliance, a view of Members. The
// week's pulse, effort at every might level with "Quiet contributors", the membership flow, KvK cost and
// recovery, the map of last known places (issue 791: a KvK's readings; with the `kvk-map-a2` flag, the Now
// view of members' newest places, issue 1088, and the KvK map moves to the debrief), squads seen, the Raid Shield history and the
// members' time zones, all from data already stored (0 upstream calls). The access check runs before anything is read (D71); a page turned
// off for the alliance goes to Home (D126). Issue 912: in the days after a KvK, the lead to its debrief under
// the head (`DebriefLead`, as on Home), and the page's sections as jump links (`PageIndex`): folded first on a
// phone, in the margin from 1024.
// Nobody is ranked: names show in a thanks list, a help list, and behind a tap on a count, the members it
// counts in name order with nothing beside them (D75, D114, issue 678). Every section says what it rests on.
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { MarginNote } from "@/lib/brand/components/layout/MarginNote";
import { PageHead } from "@/lib/brand/components/layout/PageHead";
import { PageIndex, type PageIndexItem } from "@/lib/brand/components/layout/PageIndex";
import { Spread } from "@/lib/brand/components/layout/Spread";
import { getEnv } from "@/lib/env";
import { isOn, killsGainsPaused } from "@/lib/flags";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { channelNames } from "@/lib/private/discord-webhooks";
import { thanksSwitches } from "@/lib/private/features";
import { insightsView, type InsightsView } from "@/lib/private/insights";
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
import { kvkDebriefLead } from "@/lib/private/kvk-debrief";
import { askedOf, kvkMapView } from "@/lib/private/kvk-map";
import { mapNowView } from "@/lib/private/map-now";

import { DebriefLead } from "../../../_ui/DebriefLead";
import { Fold } from "../../../_ui/Fold";
import { SignedInFrame } from "../../../_ui/Frame";
import { FLOW_CARD, KVK_CARD, PULSE_CARD } from "../../../_ui/InsightsBars";
import { EffortCard } from "../../../_ui/InsightsEffort";
import { KvkMapCard } from "../../../_ui/InsightsKvkMap";
import { KvkCard, ShieldCard, SquadsCard } from "../../../_ui/InsightsMore";
import { NowMapCard } from "../../../_ui/InsightsNowMap";
import { FlowCard, PulseCard } from "../../../_ui/InsightsSections";
import { InsightsSetMemory } from "../../../_ui/InsightsSetMemory";
import { TimeCards } from "../../../_ui/InsightsUsual";
import { hrefOf, MAP_CARD, mapPage } from "../../../_ui/kvk-map-card-data";
import { NOW_CARD } from "../../../_ui/map-now-data";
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

/** Issue 912: the sections on the page, in their order, as jump links. */
function insightsIndex(
  view: InsightsView,
  words: ReturnType<typeof insightsWords>,
  trueScale: boolean,
  t: WorkspaceDictionary,
): PageIndexItem[] {
  const rows: [string, string, unknown][] = [
    [PULSE_CARD, t["insights.pulse.head"], words.pulse],
    ["insights-effort", t["insights.effort.head"], words.effort],
    [FLOW_CARD, t["insights.flow.head"], words.flow],
    [KVK_CARD, t["insights.kvk.head"], true],
    [MAP_CARD, t["insights.map.head"], !trueScale],
    ["insights-squads", t["insights.squads.head"], view.squads],
    ["insights-shield", t["insights.shield.head"], view.shield],
    ["insights-zones", t["insights.zones.head"], true],
    ["insights-usual", t["insights.usual.head"], true],
    [NOW_CARD, t["insights.now.head"], trueScale],
  ];
  return rows.filter(([, , shown]) => Boolean(shown)).map(([id, label]) => ({ id, label }));
}

/** The index in a margin note ("On this page", the words Alliance settings' index uses). */
const IndexNote = (props: { id: string; items: PageIndexItem[]; t: WorkspaceDictionary }) => (
  <MarginNote id={props.id} title={props.t["settings.index"]}>
    <PageIndex items={props.items} attentionWord={props.t["settings.index.attention"]} />
  </MarginNote>
);

/** Issue 1029: the map plans, behind the `map-planner` flag. */
const PlansLink = ({ slug, t }: { slug: string; t: WorkspaceDictionary }) => (
  <a
    href={`/w/${slug}/plans`}
    className="inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4"
  >
    {t["mapPlan.open"]}
  </a>
);

/** D187: the war room, behind the `war-room` flag. */
const WarRoomLink = ({ slug, t }: { slug: string; t: WorkspaceDictionary }) => (
  <a
    href={`/w/${slug}/war-room`}
    className="inline-flex min-h-11 items-center font-semibold text-plum underline underline-offset-4"
  >
    {t["warRoom.open"]}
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
      const [view, channels, planner, warRoom, lead] = await Promise.all([
        insightsView(db, access, now, zone, {
          pulseWeek: levels.pulse,
          pulseDay: levels.pulseDay,
          flowDay: levels.flowDay,
        }),
        channelNames(db, access, env),
        isOn("map-planner"),
        isOn("war-room"),
        kvkDebriefLead(db, access, now, { zone, paused: await killsGainsPaused() }),
      ]);
      return { view, channel: channels.members, now, map, trueScale, planner, warRoom, lead };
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

type Opened = Awaited<ReturnType<typeof openInsights>>;

/** The main column: the index on a phone, then the cards (the map's place depends on the scale). */
function InsightsMain(props: {
  opened: Opened;
  levels: InsightsLevels;
  words: ReturnType<typeof insightsWords>;
  index: PageIndexItem[];
  map: ReactNode;
}) {
  const { opened, levels, words, index, map } = props;
  const { access, slug, t, language, today, data } = opened;
  const f = { t, language };
  const noData = t["nodata.mark"];
  const nav = { base: `/w/${slug}/insights`, levels };
  const switches = { ...thanksSwitches(access), channel: data.channel };
  const share = quietShare({ slug, t, language, today, switches, roster: data.view.roster }, words);
  const newest = data.view.newest;
  if (!newest) return <p className="mt-2">{t["insights.early"]}</p>;
  return (
    <>
      <Fold summary={t["settings.index"]} className="border-b lg:hidden">
        <PageIndex items={index} attentionWord={t["settings.index.attention"]} />
      </Fold>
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
        kvk={kvkWords(data.view.kvk, newest, f, getEnv().DAILY_ROSTER_AT)}
        level={kvkLevelWords(data.view.kvk, newest, levels, f)}
        followUp={data.view.kvkFollowUp}
        {...{ slug, t, noData, nav }}
      />
      {!data.trueScale && map}
      {data.view.squads && (
        <SquadsCard squads={squadsWords(data.view.squads, { t, language })} t={t} noData={noData} />
      )}
      {data.view.shield && (
        <ShieldCard shield={shieldWords(data.view.shield, { t, language })} t={t} noData={noData} />
      )}
      <TimeCards view={data.view} now={data.now} {...{ slug, t, language }} />
    </>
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
  const opened = await openInsights(params, levels);
  const { access, slug, t, language, data, waiting } = opened;
  movedMap(data.trueScale, slug, levels);
  const words = insightsWords(data.view, t, language);
  // At true scale (issue 928, the `kvk-map-a2` flag) the map uses the page's whole content width, under the
  // spread; off, it stays in the main column.
  const { trueScale } = data;
  const map = <DeskMap map={data.map} {...{ levels, slug, t, language }} />;
  const index = insightsIndex(data.view, words, trueScale, t);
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
      {data.lead && <DebriefLead lead={data.lead} slug={slug} t={t} language={language} />}
      {data.planner && <PlansLink slug={slug} t={t} />}
      {data.warRoom && <WarRoomLink slug={slug} t={t} />}
      <div className="mt-4">
        <Spread
          main={<InsightsMain {...{ opened, levels, words, index, map }} />}
          margin={
            <>
              {data.view.newest && (
                <div className="mb-8 hidden lg:block">
                  <IndexNote id="insights-index" items={index} t={t} />
                </div>
              )}
              <Margin t={t} />
            </>
          }
        />
        {trueScale && data.view.newest && map}
      </div>
    </SignedInFrame>
  );
}
