// The war room's city split (issue 1029, D187 decision 6, PR 3) in one place: which alliance plans each city,
// "contested" when two or more do, and the game's rules flagged in neutral words, never enforced: more than
// CITY_LIMIT cities, no Lv1 city (an alliance's first city is Lv1), and a city that borders none of the
// alliance's other picks, said only where both regions' borders are measured (MEASURED_BORDERS) and never
// guessed elsewhere. A pick is always "planned", never "held". Cities are listed contested first, then in the
// game's City List order (by level), never by alliance: there is no count, table or ranking of alliances by cities (D75).
import {
  CITIES,
  CITY_LIMIT,
  FIRST_CITY_LEVEL,
  MEASURED_BORDERS,
  MEASURED_REGIONS,
} from "@/config/kvk-cities";

import type { CityPick } from "../repo/war-room-picks";
import { allianceText, type RoomAlliance } from "./war-room";

type Point = { x: number; y: number };

export interface City extends Point {
  level: number;
}

/** A city some alliance of the room plans to take: who (by tag), whether two or more do, and whether the
 * viewer's alliance is one of them. */
export interface PlannedCity extends City {
  by: RoomAlliance[];
  contested: boolean;
  mine: boolean;
}

/** The game's rules a plan does not meet, flagged (D187), for one alliance's picks. */
export interface CityFlags {
  /** More than CITY_LIMIT cities. */
  over: boolean;
  /** No Lv1 city among them. */
  noFirst: boolean;
  /** Picks whose measured region borders none of the alliance's other picks, all measured. */
  apart: City[];
}

const key = (p: Point) => `${p.x},${p.y}`;
const LEVEL = new Map(CITIES.map((c) => [key(c), c.level]));
const MEASURED = new Set(MEASURED_REGIONS.map(key));
const BORDERS = new Set(
  MEASURED_BORDERS.flatMap(([a, b]) => [`${key(a)}|${key(b)}`, `${key(b)}|${key(a)}`]),
);

/** Whether (x, y) is one of the game's 86 cities. */
export const isCity = (p: Point): boolean => LEVEL.has(key(p));

/** Known not to border: both regions measured, and no measured border between them. */
const apartFrom = (p: Point, q: Point) =>
  MEASURED.has(key(p)) && MEASURED.has(key(q)) && !BORDERS.has(`${key(p)}|${key(q)}`);

/** The flags for one alliance's picks; none for no pick. */
export function cityFlags(picks: Point[]): CityFlags {
  const cities = picks.flatMap((p) => {
    const level = LEVEL.get(key(p));
    return level === undefined ? [] : [{ x: p.x, y: p.y, level }];
  });
  return {
    over: cities.length > CITY_LIMIT,
    noFirst: cities.length > 0 && !cities.some((c) => c.level === FIRST_CITY_LEVEL),
    apart:
      cities.length < 2
        ? []
        : cities.filter((c) => cities.every((o) => o === c || apartFrom(c, o))),
  };
}

/** The planned cities, contested first (what the pact has to agree), then in the City List's order, each with
 * its accepted alliances by tag. */
export function citySplit(picks: CityPick[], accepted: RoomAlliance[]): PlannedCity[] {
  const byId = new Map(accepted.map((a) => [a.unionId, a]));
  return CITIES.flatMap((c) => {
    const by = picks
      .filter((p) => p.x === c.x && p.y === c.y)
      .flatMap((p) => byId.get(p.unionId) ?? [])
      .sort((a, b) => allianceText(a).localeCompare(allianceText(b), "en"));
    if (by.length === 0) return [];
    return [{ ...c, by, contested: by.length > 1, mine: by.some((a) => a.own) }];
  }).sort((a, b) => Number(b.contested) - Number(a.contested));
}
