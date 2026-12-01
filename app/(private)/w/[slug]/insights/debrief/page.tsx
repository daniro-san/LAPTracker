// /w/[slug]/insights/debrief (issue 872): Insights → KvK → Debrief, the meeting after a KvK on one screen.
// Officers only, own alliance (D71), under the Insights switch (D126); from data already stored (0 upstream
// calls). Thanks (each member's might change under their kills, issue 920), When the kills came (issue 924),
// Roll call, Recovery, Opponent, then the card to download for the leaders' channel. Under the lead, where
// we fought (D174), only once the owner set the side on /admin.
// People first (D75): names only in the thanks list (members who gained kills) and the roll call's ✓ lists,
// both in name order with no ranking word. Bars follow D68/D158 (labels and numbers in
// HTML). Names are ph-no-capture. An Origin of the Curse week has no debrief (#806). Fighting in the mud (issue
// 1005, D163 amendment 2026-11-29): one line under each thanked member's kills and a count per reading, never
// sorted, coloured or scored by; each reading opens its members by name (issue 1114, D163 amendment
// 2026-12-01b, `DebriefMud.tsx`), never a place. The might lines, When the kills
// came and the mud each count as `ws_debrief_viewed` when they come on screen (issue 1064). With the
// `kvk-map-a2` flag, the KvK map (its KvK picker, readings, trail and older places) is here, after the mud,
// opened at this debrief's KvK (`?mapEvent=&reading=`), and a tap on a member's name in any list chooses them
// on it (MapPick.tsx, issue 1088; D163 amendment 2026-11-30g). Last KvKs (issue 1031) opens the page: one row
// per KvK, alliance-level only, its side as the owner set it ("Side not set" when blank, never inferred), each
// figure with its tracker times; an unknown figure says so, never 0. Rows are in time order, never by a figure.
// A Start read after the KvK began says so under Thanks' lead and each Last KvKs row (issue 960).
import type { ReactNode } from "react";

import { AsOf } from "@/app/_ui/AsOf";
import { MUD, NEAR_TILES } from "@/config/kvk-map";
import { PageHead } from "@/lib/brand/components/layout/PageHead";
import { getEnv } from "@/lib/env";
import { isOn, killsGainsPaused } from "@/lib/flags";
import { deskLateStart } from "@/lib/private/as-of";
import { calendarDates } from "@/lib/private/calendar-words";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { levelsOf, type InsightsLevels } from "@/lib/private/insights-days-words";
import { compact, percent, signed } from "@/lib/private/insights-format";
import { kvkWords } from "@/lib/private/insights-more-words";
import { kvkDebriefView, type KvkDebrief } from "@/lib/private/kvk-debrief";
import { foughtLine, foughtRow, opponentWords, thanksLine } from "@/lib/private/kvk-debrief-card";
import { kvkWhenWords } from "@/lib/private/kvk-debrief-when";
import { askedOf, kvkMapView } from "@/lib/private/kvk-map";
import { mudLine, placeLine, type MudLine } from "@/lib/private/kvk-mud";
import { trackerLine } from "@/lib/private/last-kvks";
import { serverClock } from "@/lib/private/read-status";
import { fill } from "@/lib/words";

import { MudReadingRow, Name, namesAnyone } from "../../../../_ui/DebriefMud";
import { SignedInFrame } from "../../../../_ui/Frame";
import { Bars, Card, Sub } from "../../../../_ui/InsightsBars";
import { KvkMapCard } from "../../../../_ui/InsightsKvkMap";
import { RecoveryDays } from "../../../../_ui/InsightsMore";
import { MapPickName } from "../../../../_ui/MapPick";
import { openRollCall } from "../../../../_ui/roll-call-page";
import { Seen } from "../../../../_ui/Seen";

interface Props {
  d: KvkDebrief;
  slug: string;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  /** The KvK map is on the page; `pick` when it shows this debrief's KvK: a name then chooses its member on
   * it. */
  map?: ReactNode;
  pick?: boolean;
}

const ROW = "flex items-baseline justify-between gap-x-3 border-t border-rule py-1.5";

function Line({ children }: { children: ReactNode }) {
  return <p className="text-body-sm text-ink/80">{children}</p>;
}

/** Names in name order, wrapped, with nothing beside them. */
function Names(props: { names: { uid: number; name: string }[]; empty: string; pick: boolean }) {
  const { names, empty, pick } = props;
  if (names.length === 0) return <p className="text-body-sm text-ink/70">{empty}</p>;
  return (
    <ul className="ph-no-capture flex flex-wrap gap-x-3 gap-y-1 text-body-sm">
      {names.map((n) => (
        <li key={n.uid}>{pick ? <MapPickName {...n} /> : <bdi translate="no">{n.name}</bdi>}</li>
      ))}
    </ul>
  );
}

/** Where a thanked member's city stood at the fight readings (issue 1005); nothing with no place seen. */
function PlaceLine({ line, t }: { line: MudLine | null; t: WorkspaceDictionary }) {
  const text = placeLine(line, t);
  return text && <span className="basis-full text-ink/70">{text}</span>;
}

function Thanks({ d, t, language, pick = false }: Props) {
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
      {d.thanks.length > 0 && (
        <ul className="ph-no-capture mt-1 text-body-sm">
          {d.thanks.map((p) => (
            <li key={p.uid} className={`${ROW} flex-wrap`}>
              <span className="min-w-0">
                <Name uid={p.uid} name={p.name} pick={pick} />
                {p.switched && (
                  <span className="ml-1 text-ink/70">({t["debrief.thanks.switched"]})</span>
                )}
              </span>
              <span className="flex flex-col items-end whitespace-nowrap tabular-nums">
                <span>{signed(p.gain, language)}</span>
                {p.might !== null && (
                  <span className="text-ink/70">
                    {fill(t["debrief.thanks.might"], { change: signed(p.might, language) })}
                  </span>
                )}
              </span>
              {d.mud && (
                <span className="basis-full text-ink/70">{mudLine(p.mud, d.mud.fights, t)}</span>
              )}
              {d.mud && <PlaceLine line={p.mud} t={t} />}
            </li>
          ))}
        </ul>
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

function LastKvks({ d, t, language }: Props) {
  if (d.last.length === 0) return null;
  const date = calendarDates(language).short;
  const or = (n: number | null, as: (n: number) => string) =>
    n === null ? t["lastKvk.unknown"] : as(n);
  return (
    <Card id="debrief-last" title={t["debrief.last.head"]} based={[t["debrief.last.lead"]]}>
      <ul className="mt-1 text-body-sm">
        {d.last.map((k) => (
          <li key={k.eventId} className="border-t border-rule py-2">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-semibold">
                {k.eventId === d.eventId
                  ? `${t["debrief.last.this"]} · ${date(k.day)}`
                  : date(k.day)}
              </span>
              <span>{foughtRow(k, { t })}</span>
            </p>
            <p className="tabular-nums">
              {fill(t["debrief.last.kills"], { kills: or(k.kills, (n) => compact(n, language)) })}
            </p>
            <p className="tabular-nums">
              {fill(t["debrief.last.gainers"], {
                n:
                  k.gainers === null || k.members === null
                    ? t["lastKvk.unknown"]
                    : fill(t["debrief.last.of"], { n: k.gainers, m: k.members }),
              })}
            </p>
            <p className="tabular-nums">
              {fill(t["debrief.last.might"], { change: or(k.might, (n) => signed(n, language)) })}
            </p>
            <AsOf text={trackerLine(k.tracker, t, language, getEnv().SERVER_TZ)} />
            <AsOf text={deskLateStart(k.tracker?.from, k.at, t, language, getEnv().SERVER_TZ)} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function When({ d, t, language }: Props) {
  if (!d.when || d.thanks.length === 0) return null;
  const w = kvkWhenWords(d.when, d.gained ?? 0, { t, language }, getEnv().SERVER_TZ);
  return (
    <Card id="debrief-when" title={t["debrief.when.head"]} based={[w.lead]}>
      <Seen target="debrief-when" event="ws_debrief_viewed" properties={{ card: "kill_times" }} />
      {w.rows.length > 0 && <Bars rows={w.rows} noData={t["nodata.mark"]} tone="ink" />}
    </Card>
  );
}

function Mud({ d, t, pick = false }: Props) {
  const m = d.mud;
  if (!m) return null;
  const clock = (at: Date) => serverClock(getEnv().SERVER_TZ, at);
  const any = m.readings.some((r) => r.seen > 0);
  return (
    <Card id="debrief-mud" title={t["debrief.mud.head"]} based={[]}>
      <Seen target="debrief-mud" event="ws_debrief_viewed" properties={{ card: "mud" }} />
      <Line>{fill(t["debrief.mud.lead"], { from: clock(m.from), to: clock(m.to), ...MUD })}</Line>
      <Line>{t["debrief.mud.fighting.lead"]}</Line>
      {m.readings.some((r) => namesAnyone(r.who)) && <Line>{t["debrief.mud.open"]}</Line>}
      {any && m.fights === 0 && <Line>{t["debrief.mud.nofight"]}</Line>}
      {any ? (
        <ul className="mt-1 text-body-sm">
          {m.readings.map((r) => (
            <li key={r.at.getTime()} className="border-t border-rule">
              <MudReadingRow who={r.who} t={t} pick={pick}>
                <span className="tabular-nums">
                  {fill(t[r.fight ? "debrief.mud.atFight" : "debrief.mud.at"], {
                    time: clock(r.at),
                  })}
                </span>
                <span className="tabular-nums">
                  {fill(t["debrief.mud.row"], { n: r.inMud, seen: r.seen })}
                </span>
                <span className="tabular-nums">
                  {r.outside === null || r.unknownPlace === null
                    ? t["debrief.mud.fighting.unknown"]
                    : fill(t["debrief.mud.fighting"], { out: r.outside, unknown: r.unknownPlace })}
                </span>
              </MudReadingRow>
            </li>
          ))}
        </ul>
      ) : (
        <Line>{t["debrief.mud.none"]}</Line>
      )}
    </Card>
  );
}

function RollCall({ d, t, pick = false }: Props) {
  const kind = t["roll.kind.shield"];
  const r = d.rollCall;
  return (
    <Card id="debrief-roll" title={t["debrief.roll.head"]} based={[]}>
      {r ? (
        <>
          <Line>{fill(t["debrief.roll.lead"], { kind })}</Line>
          <Sub>{`${t["roll.yes.shield"]} (${r.shield.length})`}</Sub>
          <Names names={r.shield} empty={t["debrief.roll.empty"]} pick={pick} />
          <Sub>{`${t["roll.prep.wall"]} (${r.wall.length})`}</Sub>
          <Names names={r.wall} empty={t["debrief.roll.empty"]} pick={pick} />
        </>
      ) : (
        <Line>{fill(t["debrief.roll.none"], { kind })}</Line>
      )}
    </Card>
  );
}

function Recovery({ d, t, language }: Props) {
  const noData = t["nodata.mark"];
  const e =
    d.recovery &&
    kvkWords(
      { events: [d.recovery], waiting: null, readsFrom: null },
      d.recovery.nowDay,
      { t, language },
      getEnv().DAILY_ROSTER_AT,
    ).events[0];
  return (
    <Card id="debrief-recovery" title={t["debrief.recovery.head"]} based={e ? e.based : []}>
      {e ? (
        <>
          <Bars rows={e.might} noData={noData} tone="ink" />
          {e.days.length > 0 && (
            <>
              <Sub>{t["insights.kvk.days"]}</Sub>
              <RecoveryDays days={e.days} noData={noData} />
            </>
          )}
        </>
      ) : (
        <Line>{t["debrief.recovery.none"]}</Line>
      )}
    </Card>
  );
}

function Opponent({ d, t, language }: Props) {
  const o = opponentWords(d, { t, language });
  return (
    <Card id="debrief-opponent" title={t["debrief.opponent.head"]} based={[]}>
      {o ? (
        <>
          <Line>{o.lead}</Line>
          <ul className="mt-1 text-body-sm">
            {o.rows.map((r) => (
              <li key={r.label} className={`${ROW} flex-wrap`}>
                <span>{r.label}</span>
                <span className="tabular-nums">{r.value}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Line>{t["debrief.opponent.none"]}</Line>
      )}
    </Card>
  );
}

function Sections(props: Props) {
  const { d, slug, t, language } = props;
  const fought = foughtLine(d, { t });
  return (
    <>
      <p className="mt-2 text-body-sm text-ink/80">
        {fill(t["debrief.lead"], { date: calendarDates(language).short(d.day) })}
      </p>
      {fought && <p className="mt-1 text-body-sm font-semibold">{fought}</p>}
      <LastKvks {...props} />
      <Thanks {...props} />
      <When {...props} />
      <Mud {...props} />
      {props.map}
      <RollCall {...props} />
      <Recovery {...props} />
      <Opponent {...props} />
      <Card id="debrief-card" title={t["debrief.card.head"]} based={[t["debrief.card.lead"]]}>
        <a
          href={`/api/w/${slug}/insights/debrief/card`}
          download
          className="tint-button mt-2 inline-flex min-h-11 items-center px-4 font-semibold"
        >
          {t["debrief.card.download"]}
        </a>
      </Card>
    </>
  );
}

/** The debrief and, at true scale, the KvK map at the KvK the address names, else the debrief's own. */
async function openDebrief(params: Promise<{ slug: string }>, asked: InsightsLevels) {
  return openRollCall(
    params,
    "insights/debrief",
    async (db, access, _today, _language, zone) => {
      const now = new Date();
      const env = getEnv();
      const [debrief, trueScale] = await Promise.all([
        kvkDebriefView(db, access, now, {
          cfg: env,
          matchup: await isOn("kvk-matchup"),
          paused: await killsGainsPaused(),
        }),
        isOn("kvk-map-a2"),
      ]);
      if (!trueScale) return { debrief, map: null };
      const own = debrief?.eventId;
      const levels = { ...asked, mapEvent: asked.mapEvent ?? (own ? String(own) : null) };
      const cfg = { zone, windowMin: env.SNAPSHOT_WINDOW_MIN, everyMin: env.SAMPLE_EVERY_MIN };
      return {
        debrief,
        map: { levels, view: await kvkMapView(db, access, now, cfg, askedOf(levels)) },
      };
    },
    "insights",
  );
}

export default async function DebriefPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  /** The KvK map's KvK and reading (`mapEvent`, `reading`). */
  searchParams: Promise<Partial<Record<keyof InsightsLevels, string | string[]>>>;
}) {
  const asked = levelsOf(await searchParams);
  const opened = await openDebrief(params, asked);
  const { access, slug, t, language, waiting } = opened;
  const { debrief: data, map: m } = opened.data;
  const map = m && (
    <KvkMapCard view={m.view} levels={m.levels} trueScale {...{ slug, t, language }} />
  );
  return (
    <SignedInFrame
      access={access}
      language={language}
      t={t}
      current="insights"
      waiting={waiting}
      wide={Boolean(map)}
    >
      <a
        href={`/w/${slug}/insights#insights-kvk`}
        className="text-link inline-flex min-h-11 items-center font-semibold"
      >
        <span aria-hidden="true" className="mr-1">
          ‹
        </span>
        {t["debrief.back"]}
      </a>
      <PageHead title={t["debrief.head"]} />
      {data ? (
        <Sections
          d={data}
          slug={slug}
          t={t}
          language={language}
          map={map}
          pick={Boolean(m) && m?.view.map?.event.id === data.eventId}
        />
      ) : (
        <>
          <p className="mt-2">{t["debrief.none"]}</p>
          {map}
        </>
      )}
    </SignedInFrame>
  );
}
