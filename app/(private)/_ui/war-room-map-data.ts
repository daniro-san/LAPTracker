// The war room's map in words (issue 1029, D187 PR 2; D163 amendment 2026-12-05), made on the server: the
// desk's Now view model (map-now-data.ts) over the room's read, with the room's own note, and under the map
// each accepted alliance's last known area as text, its centre and size, or that it has none. The viewer's
// own members are in it only when the room's read sent them (its officer asked, own alliance only).
import type { WorkspaceDictionary, WorkspaceLanguage } from "@/lib/private/dictionary";
import { whole } from "@/lib/private/insights-format";
import { whenIn } from "@/lib/private/kvk-map-words";
import type { MapNow } from "@/lib/private/map-now";
import { allianceText, type RoomAlliance } from "@/lib/private/war-room";
import { fill } from "@/lib/words";

import { nowModel, type NowModel } from "./map-now-data";

interface Ctx {
  slug: string;
  t: WorkspaceDictionary;
  language: WorkspaceLanguage;
  zone: string;
}

/** Each accepted alliance's line: its area with its centre and size, or that it has none; the viewer's own
 * says so. Then when the tracker data is from. */
function areasOf(map: MapNow, accepted: RoomAlliance[], ctx: Ctx): string[] {
  const { t, language, zone } = ctx;
  const byTag = new Map(map.clusters.map((c) => [c.tag, c]));
  const lines = accepted.map((a) => {
    const c = byTag.get(a.tag ?? "");
    const tag = a.own ? `${allianceText(a)} (${t["warRoom.you"]})` : allianceText(a);
    return c
      ? fill(t["warRoom.map.area"], {
          tag,
          x: Math.round(c.x),
          y: Math.round(c.y),
          n: whole(c.members, language),
        })
      : fill(t["warRoom.map.noArea"], { tag });
  });
  const at = map.clustersAt && fill(t["warRoom.map.at"], whenIn(zone, language, map.clustersAt));
  return at ? [...lines, at] : lines;
}

export function warRoomMapModel(map: MapNow, accepted: RoomAlliance[], ctx: Ctx): NowModel {
  const { t } = ctx;
  const model = nowModel(map, ctx);
  const { words } = model;
  const members = map.members.length > 0;
  return {
    ...model,
    based: members ? model.based : "",
    above: members ? model.above : [],
    below: areasOf(map, accepted, ctx),
    scene: { ...model.scene, cities: true },
    words: {
      ...words,
      note: t["warRoom.map.note"],
      a2: { ...words.a2, noteShort: t["warRoom.map.noteShort"], plot: t["warRoom.map.plot"] },
    },
  };
}
