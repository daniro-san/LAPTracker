// The KvK map card in words (D163 amendment 2026-11-28f), made on the server so the client card formats
// nothing: `listModel` is the KvK and reading pickers and the next check (no member), `openModel` the whole
// card. The page renders the first one; the open card asks its route for either (KvkMapBody).
import { CASTLE } from "@/config/kvk-map";
import { mudWords } from "@/lib/kvk-mud";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { levelHref, type InsightsLevels } from "@/lib/private/insights-days-words";
import { compact, whole } from "@/lib/private/insights-format";
import type { KvkMapAbsent, KvkMapDot, KvkMapList, KvkMapView } from "@/lib/private/kvk-map";
import { stateOf, versionOf, type Unplaced } from "@/lib/private/kvk-map-through";
import { mudWordsOf, readingLabel, whenIn } from "@/lib/private/kvk-map-words";
import { fill, plural } from "@/lib/words";

import {
  markWords,
  sceneOf,
  sceneWordsOf,
  shieldLine,
  shownOf,
  sincePrevOf,
  type Ctx,
} from "./kvk-map-scene-data";
import type { Mark, SceneData } from "./kvk-map-view";
import type { SceneWords } from "./KvkMapControls";

export const MAP_CARD = "insights-kvk-map";

/** The page the KvK map is on: the debrief once the map is at true scale (the `kvk-map-a2` flag, issue 1088),
 * else Insights. Its pickers' addresses and the timeline's checks keep to it. */
export const mapPage = (slug: string, trueScale: boolean) =>
  `/w/${slug}/insights${trueScale ? "/debrief" : ""}`;

/** What every word and link of the card needs. `page` is `mapPage`'s. */
export interface CardContext {
  slug: string;
  page: string;
  levels: InsightsLevels;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  zone: string;
}

export interface Picker {
  options: { href: string; label: string }[];
  /** -1 when none of them is shown. */
  chosen: number;
}

/** The pickers, the readings' states and the next check, with no member. */
export interface ListModel {
  events: Picker | null;
  readings: Picker;
  /** The address that follows the running KvK while another reading is open, or the KvK's newest reading
   * when the one asked for is not there. */
  latest: string | null;
  /** The KvK's state, then each reading's (`stateOf`), in the pickers' order. */
  states: string[];
  /** One value for every reading's state: a timeline is asked for with it. */
  version: string;
  /** False when the address names a reading the KvK does not have. */
  found: boolean;
  /** While the KvK runs: how long to wait before the next check. */
  waitMs: number | null;
}

export interface LegendRow {
  /** From footprint on: the engraved true-scale plot's own rows (issues 928 and 1044, flag `kvk-map-a2`). */
  mark:
    | "castle"
    | "group"
    | "shield"
    | "footprint"
    | "beyond"
    | "trail"
    | "ghost"
    | "other"
    | "mud"
    | "dial"
    | "edge"
    | "callout"
    | "sheet"
    | "city"
    | "area"
    | "planned"
    | "contested"
    | null;
  label: string;
  count: string | null;
  /** A kills band's row: the engraved map draws its plate. */
  band?: Mark;
}

/** The pickers alone: what the card is while the reading it was opened at is not there. */
export interface MissingModel {
  kind: "missing";
  event: number;
  /** The route both parts are asked from, with the address's own query. */
  url: string;
  list: ListModel;
  labels: Record<
    | "event"
    | "reading"
    | "prev"
    | "next"
    | "latest"
    | "missing"
    | "prompt"
    | "promptA2"
    | "stepPrev"
    | "stepNext",
    string
  >;
}

/** The whole card. Everything in it but `list` is made from one read of the stored readings. */
export interface CardModel extends Omit<MissingModel, "kind"> {
  kind: "map";
  based: string;
  above: string[];
  below: string[];
  items: { id: number; label: string; line: string; mudLine?: string }[];
  scene: SceneData;
  words: SceneWords;
  /** `why` stays the same while its title's count changes. */
  absent: { why: Unplaced; title: string; members: { uid: number; name: string }[] }[];
  legend: LegendRow[];
}

export type OpenModel = CardModel | MissingModel;

/** The address of one KvK at one reading; null is its newest. */
export const hrefOf = (
  { page, levels }: Pick<CardContext, "page" | "levels">,
  event: number | null,
  reading: string | null,
) =>
  levelHref(page, levels, { mapEvent: event === null ? null : String(event), reading }, MAP_CARD);

/** The pickers of the KvK and reading shown, and when to look for a new one. */
export function listModel(list: KvkMapList, ctx: CardContext): ListModel {
  const { events, event, readings, chosen, found, refresh } = list;
  const { levels, t, language, zone } = ctx;
  const follows = levels.mapEvent === null || levels.reading === null;
  const shown = events.findIndex((e) => e.id === event.id);
  const label = (e: (typeof events)[number]) => {
    const { date } = whenIn(zone, language, e.at);
    return e.live ? fill(t["insights.map.event.running"], { date }) : date;
  };
  return {
    events:
      shown < 0
        ? null
        : {
            options: events.map((e) => ({ href: hrefOf(ctx, e.id, null), label: label(e) })),
            chosen: shown,
          },
    readings: {
      options: readings.map((r) => ({
        href: hrefOf(ctx, event.id, r.key),
        label: readingLabel(r, t, zone),
      })),
      chosen,
    },
    latest: (event.live || !found) && !follows ? hrefOf(ctx, event.id, null) : null,
    states: [JSON.stringify([event.id, event.live]), ...readings.map(stateOf)],
    version: versionOf(readings),
    found,
    waitMs: refresh && refresh.at.getTime() - refresh.renderedAt.getTime(),
  };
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

/** The readout's line per member, in name order, then those with no marker: place or why, kills, shield.
 * `mudLine` is the true-scale map's (issue 1044, flag `kvk-map-a2`): beside the place, its distance from the
 * mud and whether it repeats the reading before; null with no place. */
export function itemsOf(ctx: Ctx) {
  const { map, t, language } = ctx;
  const join = (parts: (string | null)[]) => parts.filter((part) => part !== null).join(" · ");
  return [...map.dots, ...map.absent].map((m) => {
    const rest = [...killsWords(m, ctx), "why" in m ? null : shieldLine(m, ctx)];
    if ("why" in m)
      return { id: m.uid, label: m.name, line: join([t[`insights.map.why.${m.why}`], ...rest]) };
    const place = fill(t["insights.map.lastPlace"], { x: m.x, y: m.y });
    const near = [
      mudWords(m, mudWordsOf(t, language)),
      m.repeated ? t["insights.map.samePlace"] : null,
    ];
    return {
      id: m.uid,
      label: m.name,
      line: join([place, ...rest]),
      mudLine: join([place, ...near, ...rest]),
    };
  });
}

const said = (lines: (string | null)[]) => lines.filter((line) => line !== null);

/** Why nobody is on the map at a reading with a usable row; null when someone is. */
function noPlacesLine({ map, t }: Ctx): string | null {
  if (map.dots.length > 0) return null;
  if (!map.anyPlace) return t["insights.map.noPlaces.event"];
  return shownOf(map).usable ? t["insights.map.noPlaces.reading"] : null;
}

/** The reading's own time, or what it has instead: it never says an alliance was read that was not. */
function timeLine({ map, t, language, zone }: Ctx): string {
  const { usable, readAt, dueAt } = shownOf(map);
  if (!usable) return fill(t["insights.map.noRow"], whenIn(zone, language, dueAt));
  if (!readAt) return t["insights.map.noTime"];
  return fill(t["insights.map.read"], whenIn(zone, language, readAt));
}

/** Over the map: the reading's time, "so far", and what this reading does not have. */
function aboveOf(ctx: Ctx): string[] {
  const { map, t, language, zone } = ctx;
  const { readAt } = shownOf(map);
  const newest = map.chosen === map.readings.length - 1;
  return said([
    map.noEnd ? t["insights.map.noEnd"] : null,
    timeLine(ctx),
    map.event.live && newest && readAt
      ? fill(t["insights.map.live"], whenIn(zone, language, readAt))
      : null,
    noPlacesLine(ctx),
  ]);
}

/** What kills are counted from. */
function baselineOf({ map, t, language, zone }: Ctx): string {
  if (!map.startRead) return t["insights.map.noBaseline"];
  return map.startAt
    ? fill(t["insights.map.baseline"], whenIn(zone, language, map.startAt))
    : t["insights.map.baselineNoTime"];
}

/** Under the map: the kills', shields' and other alliances' lines. How to use it is in its fold (issue 913). */
const belowOf = (ctx: Ctx): string[] => {
  const { map, t, language, zone } = ctx;
  return said([
    baselineOf(ctx),
    map.shieldNote && t[`insights.map.shield.${map.shieldNote}`],
    map.clusters.length > 0 && map.clustersAt
      ? fill(t["insights.map.clusters"], whenIn(zone, language, map.clustersAt))
      : null,
  ]);
};

/** The marks' words with their counts: kills bands once there are gains, shields before the war only. */
function legendOf({ map, t, language }: Ctx): LegendRow[] {
  const words = markWords(map, t, language);
  const counted = (mark: LegendRow["mark"], label: string, n: number): LegendRow[] =>
    n > 0 ? [{ mark, label, count: whole(n, language) }] : [];
  const shields = (s: KvkMapDot["shield"]) =>
    map.shields ? map.dots.filter((d) => d.shield === s).length : 0;
  const bands = (["more", "fewer", "none", "unknown"] as const).flatMap((b) =>
    counted(
      null,
      words[b],
      map.hasGains ? map.dots.filter((d) => (d.band ?? "unknown") === b).length : 0,
    ).map((row) => ({ ...row, band: b })),
  );
  const { x, y } = CASTLE;
  return [
    { mark: "castle", label: fill(t["insights.map.legend.castle"], { x, y }), count: null },
    { mark: "group", label: t["insights.map.legend.group"], count: null },
    ...counted("shield", t["insights.map.legend.shield"], shields("on")),
    ...counted(null, t["insights.map.legend.notSeen"], shields("not_seen")),
    ...counted(null, t["insights.map.legend.noReading"], shields("unknown")),
    ...bands,
  ];
}

/** The members with no marker, by why. */
const absentOf = ({ map, t, language }: Ctx): CardModel["absent"] =>
  (["noPlace", "notRead", "noRow"] as const).flatMap((why) => {
    const members = map.absent.filter((m) => m.why === why);
    if (members.length === 0) return [];
    const title = fill(t[`insights.map.list.${why}`], { n: whole(members.length, language) });
    return [{ why, title, members: members.map(({ uid, name }) => ({ uid, name })) }];
  });

/** "96 members with a last known place." */
function basedOf({ map, t, language }: Ctx): string {
  const n = map.dots.length;
  const words = { one: t["insights.map.based.one"], other: t["insights.map.based.other"] };
  return fill(plural(n, words, language), { n: whole(n, language) });
}

/** The card's route with the address's own query, so both give the same KvK, reading and links. */
function urlOf({ slug, levels }: CardContext): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(levels)) if (typeof v === "string") q.set(k, v);
  return `/api/w/${slug}/insights/kvk-map?${q}`;
}

/** What the card is with or without its map. */
function frameOf(list: KvkMapList, context: CardContext): Omit<MissingModel, "kind"> {
  const { t } = context;
  return {
    event: list.event.id,
    url: urlOf(context),
    list: listModel(list, context),
    labels: {
      event: t["insights.map.event.label"],
      reading: t["insights.map.pick.label"],
      prev: t["insights.map.pick.prev"],
      next: t["insights.map.pick.next"],
      latest: t["insights.map.pick.latest"],
      missing: t["insights.map.readingMissing"],
      prompt: t["insights.map.prompt"],
      promptA2: t["insights.map.promptA2"],
      stepPrev: t["insights.map.prev"],
      stepNext: t["insights.map.next"],
    },
  };
}

/** The whole card, or only its pickers when the reading asked for is not there; null with neither. */
export function openModel(view: KvkMapView, context: CardContext): OpenModel | null {
  const { events, map, missing } = view;
  if (missing) return { kind: "missing", ...frameOf(missing, context) };
  if (!map) return null;
  const { slug, t, language, zone } = context;
  const ctx: Ctx = { map, t, language, zone };
  return {
    kind: "map",
    ...frameOf({ ...map, events }, context),
    based: basedOf(ctx),
    above: aboveOf(ctx),
    below: belowOf(ctx),
    items: itemsOf(ctx),
    scene: sceneOf(ctx, slug),
    words: sceneWordsOf(map, t, language),
    absent: absentOf(ctx),
    legend: legendOf(ctx),
  };
}
