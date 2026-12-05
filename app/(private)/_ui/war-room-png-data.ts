// What the war room's PNG holds (issue 1029, D187 decision 7 and PR 5; D163 amendment 2026-12-05), made on the
// server from the room's view alone: the alliances' tags, each planned city with its tags, and the words. The
// room's map read (centres, sizes, the own members' places) is never an input, so no centre, place, name or
// count can reach the picture. Picks are "planned", never "held".
import type { WorkspaceDictionary } from "@/lib/private/dictionary";
import { allianceText, alliancesText, type RoomView } from "@/lib/private/war-room";
import { fill } from "@/lib/words";

import { tagText } from "./RoomCityLayer";

/** A planned city in the picture: where it is, its level, its alliances' tags and its two lines of text. */
export interface PngCity {
  x: number;
  y: number;
  tags: string[];
  /** Its tag on the map: "[TAG] · Lv6", "[TAG] / [TAG] · Lv6", or the first tag and "+N" with three or more. */
  label: string;
  /** "Lv6 · X 421, Y 485". */
  city: string;
  /** "Planned for [TAG]" or "Contested: planned for [TAG] and [TAG]". */
  line: string;
}

export interface RoomPng {
  title: string;
  cities: PngCity[];
  words: {
    /** "{date}, {time} ST", filled when the picture is made. */
    date: string;
    note: string;
    /** "Planned, not held", on the map and in the footer, so a cropped picture still says it. */
    stamp: string;
    axes: string;
    head: string;
    planned: string;
    contested: string;
    unplanned: string;
    mud: string;
  };
}

/** The picture's input for one room: tags and planned cities only. */
export function roomPngOf(room: RoomView, t: WorkspaceDictionary, language: string): RoomPng {
  return {
    title: fill(t["warRoom.png.title"], { tags: alliancesText(room.accepted, language) }),
    cities: room.cities.map((c) => ({
      x: c.x,
      y: c.y,
      tags: c.by.map(allianceText),
      label: fill(t["warRoom.png.tag"], { tags: tagText(c.by.map(allianceText)), level: c.level }),
      city: fill(t["warRoom.cities.city"], { level: c.level, x: c.x, y: c.y }),
      line: fill(t[c.contested ? "warRoom.cities.contested" : "warRoom.cities.for"], {
        tags: alliancesText(c.by, language),
      }),
    })),
    words: {
      date: t["warRoom.png.date"],
      note: t["warRoom.png.note"],
      stamp: t["warRoom.png.stamp"],
      axes: t["warRoom.png.axes"],
      head: t["warRoom.cities.head"],
      planned: t["warRoom.png.planned"],
      contested: t["warRoom.png.contested"],
      unplanned: t["warRoom.map.legend.city"],
      mud: t["insights.map.mud.label"],
    },
  };
}
