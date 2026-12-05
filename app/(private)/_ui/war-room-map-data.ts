// The war room's map in words (issue 1029, D187 PR 2; D163 amendment 2026-12-05), made on the server: the
// desk's Now view model (map-now-data.ts) over the room's read, with the room's own note, legend and words
// (every alliance on it is one of the room's, the viewer's own included), and each accepted alliance's last
// known area as text, its centre and size, or that it has none. The viewer's own members are in it only when
// the room's read sent them (its officer asked, own alliance only), at their newest place only. The planned
// cities (PR 3) go to the scene with their alliances' tags; the legend names a planned or contested city only
// while one is drawn.
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { whole } from "@/lib/private/insights-format";
import { whenIn } from "@/lib/private/kvk-map-words";
import type { MapNow } from "@/lib/private/map-now";
import { allianceText, type RoomAlliance } from "@/lib/private/war-room";
import type { PlannedCity } from "@/lib/private/war-room-cities";
import { fill } from "@/lib/words";

import type { LegendRow } from "./kvk-map-card-data";
import { nowModel, type NowModel } from "./map-now-data";

interface Ctx {
  slug: string;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  zone: string;
}

/** One accepted alliance under the map: its tag, whether it is the viewer's, and its area in words. */
export interface RoomArea {
  unionId: number;
  tag: string;
  own: boolean;
  line: string;
}

export interface RoomMapModel {
  map: NowModel;
  areas: RoomArea[];
  /** When the rosters behind the areas are from; null with no area. */
  at: string | null;
}

function areasOf(map: MapNow, accepted: RoomAlliance[], { t, language }: Ctx): RoomArea[] {
  // By the alliance's id: a tag can be missing, changed or shared by two alliances.
  const byId = new Map(map.clusters.map((c) => [c.unionId, c]));
  return accepted.map((a) => {
    const c = byId.get(a.unionId);
    const line = c
      ? fill(t["warRoom.map.area"], {
          x: Math.round(c.x),
          y: Math.round(c.y),
          n: whole(c.members, language),
        })
      : t["warRoom.map.noArea"];
    return { unionId: a.unionId, tag: allianceText(a), own: a.own, line };
  });
}

/** The legend of what the room draws: its areas, the sheet's landmarks and cities, and the own members'
 * marks only while they are shown (no trail, no older place: the room has no history). */
function legendOf(
  words: NowModel["words"],
  members: boolean,
  cities: PlannedCity[],
  t: WorkspaceDictionary,
) {
  const { legend } = words;
  const row = (mark: LegendRow["mark"], label: string): LegendRow => ({ mark, label, count: null });
  const own = (rows: LegendRow[]) => (members ? rows : []);
  const when = (on: boolean, r: LegendRow) => (on ? [r] : []);
  return [
    row("other", t["warRoom.map.legend.area"]),
    ...own([row("group", legend.group), row("callout", legend.callout)]),
    row("castle", legend.castle),
    row("mud", legend.mud),
    row("city", t["warRoom.map.legend.city"]),
    ...when(cities.length > 0, row("planned", t["warRoom.map.legend.planned"])),
    ...when(
      cities.some((c) => c.contested),
      row("contested", t["warRoom.map.legend.contested"]),
    ),
    row("dial", legend.dial),
    ...own([row("edge", legend.edge), row(null, legend.hidden)]),
  ];
}

export function warRoomMapModel(
  map: MapNow,
  room: { accepted: RoomAlliance[]; cities: PlannedCity[] },
  ctx: Ctx,
): RoomMapModel {
  const { t, language, zone } = ctx;
  const model = nowModel(map, ctx);
  const { words } = model;
  const members = map.members.length > 0;
  return {
    map: {
      ...model,
      based: members ? model.based : "",
      // One newest place per member: no range of times above the map.
      above: [],
      below: [],
      scene: {
        ...model.scene,
        room: {
          cities: room.cities.map((c) => ({
            x: c.x,
            y: c.y,
            tags: c.by.map(allianceText),
            own: c.mine,
          })),
        },
      },
      marks: legendOf(words, members, room.cities, t),
      words: {
        ...words,
        note: t["warRoom.map.note"],
        legend: { ...words.legend, other: t["warRoom.map.legend.area"] },
        a2: {
          ...words.a2,
          noteShort: t["warRoom.map.noteShort"],
          plot: t["warRoom.map.plot"],
          others: t["warRoom.map.inView"],
        },
      },
    },
    areas: areasOf(map, room.accepted, ctx),
    at: map.clustersAt && fill(t["warRoom.map.at"], whenIn(zone, language, map.clustersAt)),
  };
}
