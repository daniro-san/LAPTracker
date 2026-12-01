// The desk map's Now view in words (issue 1088; D163 amendment 2026-11-30g), made on the server so the client
// formats nothing: each member's newest last known place with its tracker time, their places over the last
// 14 days (the client cuts them to the chosen 3, 7 or 14), the members with no place, and the same scene
// and words as the KvK map, with the Now view's own note. A place is never called live: every label says it
// may be hours or days old, and a place the read before also had is "same place as the last read".
import { CASTLE } from "@/config/kvk-map";
import { mudWords } from "@/lib/kvk-mud";
import { deskTimeWords } from "@/lib/private/as-of";
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { compact, whole } from "@/lib/private/insights-format";
import { mudWordsOf, placeWords, whenIn, type PlaceItem } from "@/lib/private/kvk-map-words";
import {
  TRAIL_DAYS,
  TRAIL_DAYS_DEFAULT,
  type MapNow,
  type NowMember,
  type NowStop,
} from "@/lib/private/map-now";
import { trackerTime, trackerTimes } from "@/lib/tracker-time";
import { fill, plural } from "@/lib/words";

import { clustersOf, sceneWordsOf } from "./kvk-map-scene-data";
import type { SceneData } from "./kvk-map-view";
import type { MapModel } from "./KvkMapBody";

export const NOW_CARD = "insights-map-now";

interface Ctx {
  slug: string;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  zone: string;
}

/** The Now view: the shared map's model, the trail's ranges, each stop's tracker time to cut a trail by,
 * and the way to the KvK map in the debrief. */
export interface NowModel extends MapModel {
  based: string;
  days: { options: { days: number; label: string }[]; chosen: number; label: string };
  /** Per uid, each trail stop's tracker time (epoch ms), oldest first, in the order of its trail. */
  stops: Record<number, number[]>;
  /** When the view was read (epoch ms): the ranges count back from it. */
  at: number;
  kvk: { href: string; label: string };
}

/** "Nov 28, 14:07 ST": a place's tracker time, in the shared words (issue 1034). */
const stamp = (at: Date, { language, zone }: Ctx) =>
  trackerTime(at, deskTimeWords(language, zone)) ?? "";

/** "Nov 28, 14:07": a place's time on the plot and in its older place's line, which add "ST". */
const short = (at: Date, { language, zone }: Ctx) =>
  trackerTimes(at, deskTimeWords(language, zone), true) ?? "";

const newestOf = (m: NowMember): NowStop | undefined => m.trail.at(-1);

/** A stop in the member's list of places: the place, when the tracker saw it, its server. */
function itemOf(s: NowStop, ctx: Ctx): PlaceItem {
  const { t } = ctx;
  return [
    placeWords(s, t),
    fill(t["insights.now.seen"], { time: stamp(s.at, ctx) }),
    s.sid === null
      ? t["insights.map.mud.unknown"]
      : fill(t["insights.map.mud.server"], { sid: s.sid }),
    { x: s.x, y: s.y, time: short(s.at, ctx) },
  ];
}

/** The readout's line: the place, its time, its distance from the mud, and whether it repeats. */
function lineOf(m: NowMember, ctx: Ctx): string {
  const { t, language } = ctx;
  const s = newestOf(m);
  if (!s) {
    const why = fill(t["insights.now.why.noPlace"], { days: Math.max(...TRAIL_DAYS) });
    return m.undated ? `${why} · ${fill(t["insights.now.undated"], m.undated)}` : why;
  }
  return [
    fill(t["insights.map.lastPlace"], { x: s.x, y: s.y }),
    fill(t["insights.now.seen"], { time: stamp(s.at, ctx) }),
    mudWords(s, mudWordsOf(t, language)),
    s.reads > 1 ? t["insights.now.same"] : null,
  ]
    .filter((part) => part !== null)
    .join(" · ");
}

/** A member's sheet rows. */
function factsOf(m: NowMember, ctx: Ctx): [string, string][] {
  const { t, language } = ctx;
  const s = newestOf(m);
  const none = t["members.don.none"];
  const rows: [string, string | null][] = [
    [t["insights.map.sheet.place"], s ? placeWords(s, t) : null],
    [t["insights.now.sheet.seen"], s ? stamp(s.at, ctx) : null],
    [t["insights.map.sheet.might"], m.might === null ? none : compact(m.might, language)],
    [t["insights.map.sheet.seen"], m.lastSeen ? stamp(m.lastSeen, ctx) : none],
  ];
  return rows.flatMap(([label, value]) => (value === null ? [] : [[label, value]]));
}

/** The scene: every member, placed at their newest place or not, each one's trail, and the others. */
function sceneOf(now: MapNow, ctx: Ctx): SceneData {
  const { slug, t, language } = ctx;
  const member = (m: NowMember) => ({
    uid: m.uid,
    name: m.name,
    kills: null,
    facts: factsOf(m, ctx),
    href: `/w/${slug}/members?m=${m.uid}`,
  });
  const placed = now.members.filter((m) => m.trail.length > 0);
  return {
    dots: placed.map((m) => {
      const { x, y } = newestOf(m) as NowStop;
      return { ...member(m), x, y, band: "unknown", shield: "unknown", shieldText: null };
    }),
    absent: now.members
      .filter((m) => m.trail.length === 0)
      .map((m) => ({ ...member(m), why: lineOf(m, ctx) })),
    castle: CASTLE,
    clusters: clustersOf(now.clusters, t, language),
    hasGains: false,
    shields: false,
    reading: "now",
    // Every stop of a trail is drawn: none is after the view.
    readingIndex: Number.MAX_SAFE_INTEGER,
    timeline: { url: "", event: 0 },
    trails: Object.fromEntries(
      now.members.map((m) => [
        m.uid,
        {
          rows: [],
          places: m.trail.map((s) => itemOf(s, ctx)),
          trail: m.trail.map((s, i) => ({ i, x: s.x, y: s.y, time: short(s.at, ctx) })),
        },
      ]),
    ),
  };
}

/** The scene's words: the KvK map's, with the Now view's note, times and trail. */
function wordsOf({ t, language }: Ctx) {
  const words = sceneWordsOf({ median: null }, t, language);
  return {
    ...words,
    note: t["insights.now.note"],
    findNone: t["insights.now.findNone"],
    times: t["insights.now.times"],
    legend: { ...words.legend, trail: t["insights.now.legend.trail"] },
    timeline: {
      ...words.timeline,
      head: t["insights.now.timeline.head"],
      placesNote: t["insights.now.places.note"],
    },
    a2: {
      ...words.a2,
      noteShort: t["insights.now.noteShort"],
      plot: t["insights.now.plot"],
      frame: { ...words.a2.frame, inMap: t["insights.now.inMap"] },
    },
  };
}

/** Over the map: the places' range of tracker times, or that nobody has one. */
function aboveOf(now: MapNow, ctx: Ctx): string[] {
  const { t } = ctx;
  const times = now.members.flatMap((m) => newestOf(m)?.at.getTime() ?? []);
  if (times.length === 0)
    return [fill(t["insights.now.noPlaces"], { days: Math.max(...TRAIL_DAYS) })];
  const [from, to] = [Math.min(...times), Math.max(...times)].map((n) => new Date(n));
  return [
    fill(t["insights.now.range"], { from: stamp(from as Date, ctx), to: stamp(to as Date, ctx) }),
  ];
}

/** Under the map: the other alliances' line and how to use it. */
function belowOf(now: MapNow, ctx: Ctx): string[] {
  const { t, language, zone } = ctx;
  return [
    ...(now.clusters.length > 0 && now.clustersAt
      ? [fill(t["insights.map.clusters"], whenIn(zone, language, now.clustersAt))]
      : []),
    t["insights.map.tap"],
  ];
}

export function nowModel(now: MapNow, ctx: Ctx): NowModel {
  const { slug, t, language } = ctx;
  const placed = now.members.filter((m) => m.trail.length > 0).length;
  const unplaced = now.members.filter((m) => m.trail.length === 0);
  const days = Math.max(...TRAIL_DAYS);
  const based = { one: t["insights.map.based.one"], other: t["insights.map.based.other"] };
  return {
    event: 0,
    based: fill(plural(placed, based, language), { n: whole(placed, language) }),
    above: aboveOf(now, ctx),
    below: belowOf(now, ctx),
    items: [...now.members.filter((m) => m.trail.length > 0), ...unplaced].map((m) => ({
      id: m.uid,
      label: m.name,
      line: lineOf(m, ctx),
    })),
    scene: sceneOf(now, ctx),
    words: wordsOf(ctx),
    absent:
      unplaced.length === 0
        ? []
        : [
            {
              why: "noPlace",
              title: fill(t["insights.now.list.noPlace"], {
                days,
                n: whole(unplaced.length, language),
              }),
              members: unplaced.map(({ uid, name }) => ({ uid, name })),
            },
          ],
    legend: [],
    labels: {
      prompt: t["insights.map.prompt"],
      promptA2: t["insights.map.promptA2"],
      stepPrev: t["insights.map.prev"],
      stepNext: t["insights.map.next"],
    },
    days: {
      options: TRAIL_DAYS.map((n) => ({
        days: n,
        label: fill(t["insights.now.trail.days"], { n }),
      })),
      chosen: TRAIL_DAYS_DEFAULT,
      label: t["insights.now.trail.label"],
    },
    stops: Object.fromEntries(now.members.map((m) => [m.uid, m.trail.map((s) => s.at.getTime())])),
    at: now.at.getTime(),
    kvk: { href: `/w/${slug}/insights/debrief#insights-kvk-map`, label: t["insights.now.kvk"] },
  };
}
