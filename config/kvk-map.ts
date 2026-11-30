// The KvK map's castle zone: game geometry, the same on every map and server (owner, issue 1005, 2026-11-29).
// Not player data. "Fighting in the mud" (D163 amendment 2026-11-29) counts a member whose city stands within
// MUD_TILES of any of these points at a reading.

/** The castle and its four turrets, on the game's 1–1000 grid. */
export const CASTLE_ZONE = [
  { name: "castle", x: 500, y: 500 },
  { name: "south turret", x: 491, y: 491 },
  { name: "west turret", x: 491, y: 509 },
  { name: "north turret", x: 509, y: 509 },
  { name: "east turret", x: 509, y: 491 },
] as const;

/**
 * The distance, in tiles, within which a city counts as fighting in the mud: the larger of |dx| and |dy|
 * to the nearest castle-zone point. 30 comes from the 2026-11-28 spike (event 354) and awaits confirmation
 * from the 2026-12-12 KvK's data.
 */
export const MUD_TILES = 30;
