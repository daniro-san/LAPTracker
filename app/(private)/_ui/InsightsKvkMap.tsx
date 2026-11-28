// Insights → KvK's map (issues 791, 817; D163 amendment 2026-11-28f), server-rendered around a small client
// scene (KvkMapScene, D68): the own alliance's members at their last known places, at any stored reading of
// a running or past KvK. Every word and number is made here. The note that says what a place is and is not
// stays beside the plot; a reading's time is when the tracker was read, never the time of a place, and
// nothing is counted, filtered, ranked or labelled by distance from the castle. The KvK and the reading are
// in the address (`?mapEvent=&reading=`): with no reading it is the newest (the End once stored); one that
// cannot be opened says so and no other KvK takes its place. While the KvK runs the page refreshes when a
// reading is due (LiveRefresh: stored rows only); the readout and the scene follow a member by uid, so zoom,
// filters and the chosen member stay across readings. Members with no marker are listed with why: no place
// stored, or not read. Nobody
// is selected until someone is chosen (D75); the readout then names them, with ‹ › steps (D158 rule 7 (a)).
// On a phone the note, the controls and the plot come right under the choices; the rest is under the map. The plot is
// aria-hidden (the readout, the lists and the sheet say the same) and the figure is ph-no-capture.
import Link from "next/link";
import type { ReactNode } from "react";

import { Readout } from "@/app/_ui/charts/Readout";
import { LiveRefresh } from "@/app/_ui/LiveRefresh";
import { getEnv } from "@/lib/env";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { levelHref, type InsightsLevels } from "@/lib/private/insights-days-words";
import { compact, whole } from "@/lib/private/insights-format";
import type { KvkMapAbsent, KvkMapDot, KvkMapView } from "@/lib/private/kvk-map";
import type { Unplaced } from "@/lib/private/kvk-map-through";
import { readingLabel, whenIn } from "@/lib/private/kvk-map-words";
import { fill, plural } from "@/lib/words";

import { Card } from "./InsightsBars";
import { Caret } from "./InsightsSets";
import {
  markWords,
  sceneOf,
  sceneWordsOf,
  shieldLine,
  shownOf,
  sincePrevOf,
  type Ctx,
} from "./kvk-map-scene-data";
import { KvkCastleForm } from "./KvkCastleForm";
import { Castle, Group, House } from "./KvkMapArt";
import { KvkMapScene } from "./KvkMapScene";
import { KvkReadingSelect } from "./KvkReadingSelect";

const MAP_CARD = "insights-kvk-map";

type Nav = { base: string; levels: InsightsLevels };

/** The address of one KvK at one reading; null is its newest. */
const hrefOf = (nav: Nav, event: number | null, reading: string | null) =>
  levelHref(
    nav.base,
    nav.levels,
    { mapEvent: event === null ? null : String(event), reading },
    MAP_CARD,
  );

const LINK =
  "tint-button inline-flex min-h-11 items-center px-2 text-body-sm font-semibold underline";

/** A legend swatch: the mark drawn on its own, 16 px. */
function Swatch({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="-6 -6 12 12" aria-hidden="true" className="size-4 shrink-0">
      {children}
    </svg>
  );
}

/** The marks' words with their counts: kills bands once there are gains, shields before the war only. */
function Legend({ map, t, language }: Ctx) {
  const words = markWords(map, t, language);
  const row = "flex min-h-6 items-center gap-2 border-t border-rule py-1";
  const shields = (
    [
      ["on", t["insights.map.legend.shield"]],
      ["not_seen", t["insights.map.legend.notSeen"]],
      ["unknown", t["insights.map.legend.noReading"]],
    ] as const
  ).map(([s, label]) => ({
    key: s,
    label,
    n: map.shields ? map.dots.filter((d) => d.shield === s).length : 0,
    swatch: s === "on" && <House shield cx={0} cy={0} />,
  }));
  const bands = (["more", "fewer", "none", "unknown"] as const).map((b) => ({
    key: `band-${b}`,
    label: words[b],
    n: map.hasGains ? map.dots.filter((d) => (d.band ?? "unknown") === b).length : 0,
    swatch: false as const,
  }));
  return (
    <ul className="mt-2 text-body-sm">
      <li className={row}>
        <Swatch>
          <Castle cx={0} cy={0} size={11} />
        </Swatch>
        <span>{fill(t["insights.map.legend.castle"], { x: map.castle.x, y: map.castle.y })}</span>
      </li>
      <li className={row}>
        <Swatch>
          <Group cx={0} cy={0} />
        </Swatch>
        <span>{t["insights.map.legend.group"]}</span>
      </li>
      {[...shields, ...bands].map(
        ({ key, label, n, swatch }) =>
          n > 0 && (
            <li key={key} className={row}>
              {swatch ? <Swatch>{swatch}</Swatch> : <span className="size-4 shrink-0" />}
              <span className="min-w-0 flex-1">{label}</span>
              <span className="font-semibold tabular-nums">{whole(n, language)}</span>
            </li>
          ),
      )}
    </ul>
  );
}

/** A member's kills in words, "No kills gained" said once. */
function killsWords(m: KvkMapDot | KvkMapAbsent, { map, t, language }: Ctx): string[] {
  if (!map.hasGains) return [];
  const band = markWords(map, t, language)[m.band ?? "unknown"];
  const line = (n: number | null, key: "sinceStart" | "sincePrev") =>
    n === null ? [] : [fill(t[`insights.map.${key}`], { n: compact(n, language) })];
  const gain = m.gain === 0 ? null : m.gain;
  return [band, ...line(gain, "sinceStart"), ...line(sincePrevOf(m), "sincePrev")];
}

/** The readout's line per member, in name order, then those with no marker: place or why, kills, shield. */
export function itemsOf(ctx: Ctx) {
  const { map, t } = ctx;
  return [...map.dots, ...map.absent].map((m) => ({
    id: m.uid,
    label: m.name,
    line: [
      "why" in m
        ? t[`insights.map.why.${m.why}`]
        : fill(t["insights.map.lastPlace"], { x: m.x, y: m.y }),
      ...killsWords(m, ctx),
      "why" in m ? null : shieldLine(m, ctx),
    ]
      .filter((part) => part !== null)
      .join(" · "),
  }));
}

/** The KvKs the map can open, newest first. */
function EventPicker(props: {
  view: KvkMapView;
  nav: Nav;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  zone: string;
}) {
  const { view, nav, t, language, zone } = props;
  const shown = view.events.findIndex((e) => e.id === view.map?.event.id);
  if (shown < 0) return null;
  return (
    <div className="mt-1 flex">
      <KvkReadingSelect
        label={t["insights.map.event.label"]}
        chosen={shown}
        options={view.events.map((e) => {
          const { date } = whenIn(zone, language, e.at);
          return {
            href: hrefOf(nav, e.id, null),
            label: e.live ? fill(t["insights.map.event.running"], { date }) : date,
          };
        })}
      />
    </div>
  );
}

const STEP =
  "tint-button flex min-h-11 min-w-11 shrink-0 items-center justify-center text-lg font-semibold";

/** ‹ the select ›: the readings in time order. Each has its own address, with its KvK, so a shared link
 * keeps it; "Latest reading" is the KvK's address with no reading, which follows a running KvK. */
function ReadingPicker({ map, nav, t, zone }: Pick<Ctx, "map" | "t" | "zone"> & { nav: Nav }) {
  const step = (i: number, label: string, glyph: string) => {
    const r = map.readings[i];
    return r ? (
      <Link
        href={hrefOf(nav, map.event.id, r.key)}
        scroll={false}
        prefetch={false}
        aria-label={label}
        className={STEP}
      >
        <span aria-hidden="true">{glyph}</span>
      </Link>
    ) : (
      <span aria-hidden="true" className={`${STEP} opacity-40`}>
        {glyph}
      </span>
    );
  };
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {step(map.chosen - 1, t["insights.map.pick.prev"], "‹")}
      <KvkReadingSelect
        label={t["insights.map.pick.label"]}
        chosen={map.chosen}
        options={map.readings.map((r) => ({
          href: hrefOf(nav, map.event.id, r.key),
          label: readingLabel(r, t, zone),
        }))}
      />
      {step(map.chosen + 1, t["insights.map.pick.next"], "›")}
      {map.event.live && nav.levels.reading !== null && (
        <Link
          href={hrefOf(nav, map.event.id, null)}
          scroll={false}
          prefetch={false}
          className={LINK}
        >
          {t["insights.map.pick.latest"]}
        </Link>
      )}
    </div>
  );
}

/** Why nobody is on the map at this reading; null when someone is. */
function noPlacesLine({ map, t }: Pick<Ctx, "map" | "t">): string | null {
  if (map.dots.length > 0) return null;
  if (!map.anyPlace) return t["insights.map.noPlaces.event"];
  return map.absent.some((m) => m.why === "noPlace")
    ? t["insights.map.noPlaces.reading"]
    : t["insights.map.noPlaces.notRead"];
}

function Lines({ lines }: { lines: (string | null)[] }) {
  return (
    <div className="mt-1 text-body-sm leading-snug tabular-nums">
      {lines.map((line) => line !== null && <p key={line}>{line}</p>)}
    </div>
  );
}

/** Over the map: when the tracker was read, "so far", and what this reading does not have. */
function Above({ map, t, language, zone }: Ctx) {
  const when = (at: Date) => whenIn(zone, language, at);
  const newest = map.readings.at(-1) ?? shownOf(map);
  return (
    <Lines
      lines={[
        map.found ? null : t["insights.map.readingMissing"],
        map.noEnd ? fill(t["insights.map.noEnd"], when(newest.at)) : null,
        fill(t["insights.map.read"], when(shownOf(map).at)),
        map.event.live && map.chosen === map.readings.length - 1
          ? fill(t["insights.map.live"], when(newest.at))
          : null,
        noPlacesLine({ map, t }),
      ]}
    />
  );
}

/** Under the map: what kills are counted from, the shields' and other alliances' lines, and how to use it. */
function Below({ map, t, language, zone }: Ctx) {
  const when = (at: Date) => whenIn(zone, language, at);
  return (
    <Lines
      lines={[
        map.startAt
          ? fill(t["insights.map.baseline"], when(map.startAt))
          : t["insights.map.noBaseline"],
        map.shields ? null : t["insights.map.shield.after"],
        map.clusters.length > 0 && map.clustersAt
          ? fill(t["insights.map.clusters"], when(map.clustersAt))
          : null,
        t["insights.map.tap"],
      ]}
    />
  );
}

/** The members with no marker for one reason, by name behind a tap. */
function Absent({
  why,
  map,
  t,
  language,
}: Pick<Ctx, "map" | "t" | "language"> & { why: Unplaced }) {
  const members = map.absent.filter((m) => m.why === why);
  if (members.length === 0) return null;
  return (
    <details className="group/set ph-no-capture mt-2">
      <summary className="tint-button flex min-h-11 cursor-pointer list-none items-center font-semibold text-plum [&::-webkit-details-marker]:hidden">
        {fill(t[`insights.map.list.${why}`], { n: whole(members.length, language) })}
        <Caret />
      </summary>
      <ul className="ms-1 mb-2 grid grid-cols-2 gap-x-4 border-s-2 border-plum/30 ps-3 sm:grid-cols-3">
        {members.map(({ uid, name }) => (
          <li key={uid} className="flex min-h-11 min-w-0 items-center">
            <bdi translate="no" className="name-fit min-w-0">
              {name}
            </bdi>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The map of the KvK and reading shown. */
function MapBody({ ctx, nav, slug }: { ctx: Ctx; nav: Nav; slug: string }) {
  const { map, t, language } = ctx;
  return (
    <>
      {map.refresh && (
        <LiveRefresh
          at={map.refresh.at.toISOString()}
          renderedAt={map.refresh.renderedAt.toISOString()}
        />
      )}
      <ReadingPicker {...ctx} nav={nav} />
      <Above {...ctx} />
      <figure className="ph-no-capture mt-1">
        <Readout
          key={map.event.id}
          id="kvk-map"
          items={itemsOf(ctx)}
          initial={null}
          prompt={t["insights.map.prompt"]}
          words={{ earlier: t["insights.map.prev"], later: t["insights.map.next"] }}
        >
          <KvkMapScene data={sceneOf(ctx, slug)} words={sceneWordsOf(map, t, language)} />
        </Readout>
      </figure>
      <Below {...ctx} />
      <Absent why="noPlace" {...ctx} />
      <Absent why="notRead" {...ctx} />
      <Legend {...ctx} />
      <KvkCastleForm slug={slug} castle={map.castle.saved ? map.castle : null} t={t} />
    </>
  );
}

/** "96 members with a last known place." */
function basedOf({ map, t, language }: Ctx): string {
  const n = map.dots.length;
  const words = { one: t["insights.map.based.one"], other: t["insights.map.based.other"] };
  return fill(plural(n, words, language), { n: whole(n, language) });
}

export function KvkMapCard(props: {
  view: KvkMapView;
  nav: Nav;
  slug: string;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
}) {
  const { view, nav, slug, t, language } = props;
  const zone = getEnv().SERVER_TZ;
  const title = t["insights.map.head"];
  const { map } = view;
  if (!map) {
    const why = !view.found ? "event.missing" : view.events.length > 0 ? "event.empty" : "none";
    return (
      <Card id={MAP_CARD} title={title} based={[t[`insights.map.${why}`]]}>
        {view.events.length > 0 && (
          <Link href={hrefOf(nav, null, null)} scroll={false} prefetch={false} className={LINK}>
            {t["insights.map.event.newest"]}
          </Link>
        )}
      </Card>
    );
  }
  const ctx = { map, t, language, zone };
  return (
    <Card id={MAP_CARD} title={title} based={[basedOf(ctx)]}>
      <EventPicker {...{ view, nav, t, language, zone }} />
      <MapBody ctx={ctx} nav={nav} slug={slug} />
    </Card>
  );
}
