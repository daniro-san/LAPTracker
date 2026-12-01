// The KvK map's scene in words (issue 817; D163 amendment 2026-11-28f), made on the server so the client
// scene formats nothing: each own member's marks, label texts and sheet facts (last known place, the
// tracker's data time, might, kills, the shield scan before the war, last seen in game) and card link, the
// other alliances' "TAG · n" labels, and the scene's own words. Other alliances carry their tag, member count
// and centre only. A member's timeline is not here: the sheet asks for it.
import { CASTLE } from "@/config/kvk-map";
import { deskTimeWords } from "@/lib/private/as-of";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { compact, whole } from "@/lib/private/insights-format";
import type { KvkMap, KvkMapAbsent, KvkMapDot } from "@/lib/private/kvk-map";
import type { KvkThrough } from "@/lib/private/kvk-map-through";
import { mudWordsOf, placeWords, whenIn } from "@/lib/private/kvk-map-words";
import { trackerTime } from "@/lib/tracker-time";
import { fill } from "@/lib/words";

import type { Mark, SceneData, SceneMember, Shield } from "./kvk-map-view";
import type { A2Words } from "./KvkMapControls";
import type { FrameWords } from "./KvkMapFrame";
import type { SceneWords } from "./KvkMapScene";
import type { ExpandWords } from "./MapExpand";
import { sheetWords } from "./sheet-words";

/** Each kills band's words, as the legend, the readout and the filters write them. */
export function markWords(
  map: Pick<KvkMap, "median">,
  t: WorkspaceDictionary,
  language: string,
): Record<Mark, string> {
  const median = compact(map.median ?? 0, language);
  return {
    more: fill(t["insights.map.legend.more"], { median }),
    fewer: fill(t["insights.map.legend.fewer"], { median }),
    none: t["insights.map.legend.none"],
    unknown: t["insights.map.legend.unknown"],
  };
}

const shieldWordsOf = (t: WorkspaceDictionary): Record<Shield, string> => ({
  on: t["insights.map.shield.on"],
  not_seen: t["insights.map.shield.notSeen"],
  unknown: t["insights.map.shield.none"],
});

export type Ctx = {
  map: KvkMap;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  zone: string;
};

type Member = KvkMapDot | KvkMapAbsent;

/** The reading the map shows. */
export const shownOf = (map: KvkMap) => map.readings[map.chosen] as KvkThrough["readings"][number];

/** What the shield scan says with its time, or "no reading"; null from the war's start on. */
export function shieldLine(m: Member, { map, t, language, zone }: Ctx): string | null {
  if (!map.shields) return null;
  const shield = shieldWordsOf(t)[m.shield];
  return m.scanAt
    ? fill(t["insights.map.shield.scan"], { shield, ...whenIn(zone, language, m.scanAt) })
    : shield;
}

/** "+1.2K", or "0" for none; null at Start, before anyone gained kills, or when not known. */
const killsText = (m: Member, { map, language }: Ctx) =>
  !map.hasGains || m.gain === null ? null : `${m.gain > 0 ? "+" : ""}${compact(m.gain, language)}`;

/** "Shield: Fri 23:40" for a shield seen: the scan's own time, never the place's. */
function shieldText(d: KvkMapDot, { map, t, language, zone }: Ctx): string | null {
  if (!map.shields || d.shield !== "on" || !d.scanAt) return null;
  const day = new Intl.DateTimeFormat(language, { weekday: "short", timeZone: zone });
  return fill(t["insights.map.shield.short"], {
    day: day.format(d.scanAt),
    time: whenIn(zone, language, d.scanAt).time,
  });
}

/** Kills since the previous reading, when that says something: not without one, nor a second zero. */
export const sincePrevOf = (m: Member): number | null =>
  m.sincePrev !== null && (m.sincePrev > 0 || (m.gain ?? 0) > 0) ? m.sincePrev : null;

/** A member's sheet rows. */
function factsOf(m: Member, ctx: Ctx): [string, string][] {
  const { map, t, language, zone } = ctx;
  const none = t["members.don.none"];
  const when = (at: Date) => trackerTime(at, deskTimeWords(language, zone)) ?? none;
  const known = (n: number | null) =>
    n === null ? t["insights.map.sheet.notKnown"] : whole(n, language);
  const shield = shieldLine(m, ctx);
  const { readAt } = shownOf(map);
  const rows: [string, string | null][] = [
    [t["insights.map.sheet.place"], placeWords("why" in m ? m.why : { x: m.x, y: m.y }, t)],
    [
      t["insights.map.sheet.read"],
      readAt && fill(t["insights.map.sheet.readAt"], whenIn(zone, language, readAt)),
    ],
    [t["insights.map.sheet.might"], m.might === null ? none : compact(m.might, language)],
    [t["insights.map.sheet.gained"], shownOf(map).kind === "start" ? null : known(m.gain)],
    [t["insights.map.sheet.sincePrev"], sincePrevOf(m) === null ? null : known(m.sincePrev)],
    [t["insights.map.sheet.shield"], shield],
    [t["insights.map.sheet.seen"], m.lastSeen ? when(m.lastSeen) : none],
  ];
  return rows.flatMap(([label, value]) => (value === null ? [] : [[label, value]]));
}

/** The other alliances' centres with their "TAG · n" labels, on every true-scale map (the KvK map, Now). */
export const clustersOf = (
  clusters: KvkMap["clusters"],
  t: WorkspaceDictionary,
  language: WorkspaceLanguage,
): SceneData["clusters"] =>
  clusters.map((c) => ({
    label: fill(t["insights.map.cluster"], { tag: c.tag, n: whole(c.members, language) }),
    tag: c.tag,
    count: whole(c.members, language),
    x: c.x,
    y: c.y,
  }));

/** The scene's data: every own member, placed or not, and the other alliances' centres. */
export function sceneOf(ctx: Ctx, slug: string): SceneData {
  const { map, t, language } = ctx;
  const memberOf = (m: Member): SceneMember => ({
    uid: m.uid,
    name: m.name,
    kills: killsText(m, ctx),
    facts: factsOf(m, ctx),
    href: `/w/${slug}/members?m=${m.uid}`,
  });
  return {
    dots: map.dots.map((d) => ({
      ...memberOf(d),
      x: d.x,
      y: d.y,
      band: d.band ?? "unknown",
      shield: d.shield,
      shieldText: shieldText(d, ctx),
    })),
    absent: map.absent.map((m) => ({ ...memberOf(m), why: t[`insights.map.why.${m.why}`] })),
    castle: CASTLE,
    clusters: clustersOf(map.clusters, t, language),
    hasGains: map.hasGains,
    shields: map.shields,
    reading: `${map.event.id} ${shownOf(map).key}`,
    readingIndex: map.chosen,
    timeline: {
      url: `/api/w/${slug}/insights/kvk-map`,
      event: map.event.id,
    },
  };
}

/** The engraved frame's words (KvkMapFrame.tsx), the same on every true-scale map: its scale bar and the
 * mud's label. */
export const frameWordsOf = (t: WorkspaceDictionary, language: WorkspaceLanguage): FrameWords => ({
  scale: { one: t["insights.map.scale.one"], other: t["insights.map.scale.other"] },
  locale: language,
  mud: t["insights.map.mud.label"],
});

/** Expand's words (MapExpand.tsx), the same on every true-scale map: the desk KvK map and the map planner. */
export const expandWordsOf = (t: WorkspaceDictionary): ExpandWords => ({
  expand: t["insights.map.expand"],
  close: t["sheet.close"],
  hint: t["insights.map.expand.hint"],
});

/** The true-scale map's own legend rows (issues 928 and 1044). */
const legendWordsOf = (t: WorkspaceDictionary): SceneWords["legend"] => ({
  footprint: t["insights.map.legend.footprint"],
  beyond: t["insights.map.legend.beyond"],
  castle: fill(t["insights.map.legend.castleA2"], CASTLE),
  group: t["insights.map.legend.rings"],
  other: t["insights.map.legend.other"],
  mud: t["insights.map.legend.mud"],
  dial: t["insights.map.legend.dial"],
  edge: t["insights.map.legend.edge"],
  sheet: t["insights.map.legend.sheet"],
  hidden: t["insights.map.legend.hidden"],
  sheetHead: t["insights.map.legend.sheetHead"],
  callout: t["insights.map.legend.callout"],
  trail: t["insights.map.legend.trail"],
  ghost: t["insights.map.legend.ghost"],
});

/** The engraved true-scale map's own words (issue 928). */
const a2WordsOf = (t: WorkspaceDictionary, language: WorkspaceLanguage): A2Words => ({
  frame: { ...frameWordsOf(t, language), inMap: t["insights.map.inMap"] },
  noteShort: t["insights.map.noteShort"],
  plot: t["insights.map.plot"],
  details: t["insights.map.details"],
  others: t["insights.map.others"],
  back: t["insights.map.back"],
  view: { one: t["insights.map.view.one"], other: t["insights.map.view.other"] },
  viewGroup: t["insights.map.view.group"],
  viewZoom: t["insights.map.view.zoom"],
  viewList: t["insights.map.view.list"],
  fitMost: t["insights.map.fit.most"],
  fitAll: t["insights.map.fit.all"],
  turrets: {
    north: t["insights.map.turret.north"],
    south: t["insights.map.turret.south"],
    east: t["insights.map.turret.east"],
    west: t["insights.map.turret.west"],
  },
});

/** The scene's own words: the note, controls, layers, filters and the sheet's frame. */
export function sceneWordsOf(
  map: Pick<KvkMap, "median">,
  t: WorkspaceDictionary,
  language: WorkspaceLanguage,
): SceneWords {
  return {
    note: t["insights.map.note"],
    times: t["insights.map.times"],
    notices: {
      changed: t["insights.map.changed"],
      notNewest: `${t["insights.map.changed"]} ${t["insights.map.changed.notNewest"]}`,
      othersGone: `${t["insights.map.changed"]} ${t["insights.map.changed.othersGone"]}`,
    },
    fit: t["insights.map.fit"],
    zoomIn: t["insights.map.zoomIn"],
    zoomOut: t["insights.map.zoomOut"],
    find: t["insights.map.find"],
    findLabel: t["insights.map.findLabel"],
    findNone: t["insights.map.findNone"],
    axes: t["insights.map.axes"],
    castle: t["insights.map.castle.arrow"],
    castleViews: {
      one: t["insights.map.castle.views.one"],
      other: t["insights.map.castle.views.other"],
    },
    zoomHint: t["insights.map.zoomHint"],
    legend: legendWordsOf(t),
    ghost: {
      label: t["insights.map.ghost.label"],
      tag: t["insights.map.ghost.tag"],
      hide: t["insights.map.ghost.hide"],
      place: t["insights.map.place"],
      tap: t["insights.map.places.tap"],
    },
    mud: mudWordsOf(t, language),
    locale: language,
    layers: {
      shields: t["insights.map.layer.shields"],
      kills: t["insights.map.layer.kills"],
      names: t["insights.map.layer.names"],
    },
    filters: t["insights.map.filters"],
    filterNone: t["insights.map.filter.none"],
    filterClear: t["insights.map.filter.clear"],
    bandHead: t["insights.map.filter.band"],
    shieldHead: t["insights.map.filter.shield"],
    bands: markWords(map, t, language),
    shields: shieldWordsOf(t),
    group: t["insights.map.group"],
    card: t["insights.map.sheet.card"],
    timeline: {
      head: t["insights.map.timeline.head"],
      reading: t["insights.map.timeline.reading"],
      places: t["insights.map.places.head"],
      placesNote: t["insights.map.places.note"],
      kills: t["insights.map.timeline.kills"],
      might: t["insights.map.timeline.might"],
      note: t["insights.map.timeline.note"],
      loading: t["insights.map.timeline.loading"],
      failed: t["insights.map.timeline.failed"],
      retry: t["insights.map.timeline.retry"],
    },
    sheet: sheetWords(t),
    expand: expandWordsOf(t),
    a2: a2WordsOf(t, language),
  };
}
