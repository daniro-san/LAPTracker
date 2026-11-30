// The KvK map's castle zone: game geometry, the same on every map and server (owner, issue 1005, 2026-11-29).
// Not player data. "Fighting in the mud" (D163 amendment 2026-11-29) counts a member whose city stands within
// MUD_TILES of any of these points at a reading.

/** The castle's point on the game's 1–1000 grid; the desk map's default when a workspace saved none (D163
 * amendment 2026-11-28f). */
export const CASTLE = { x: 500, y: 500 } as const;

/** The castle and its four turrets, on the game's 1–1000 grid. */
export const CASTLE_ZONE = [
  { name: "castle", ...CASTLE },
  { name: "south turret", x: 491, y: 491 },
  { name: "west turret", x: 491, y: 509 },
  { name: "north turret", x: 509, y: 509 },
  { name: "east turret", x: 509, y: 491 },
] as const;

/** The game's grid: tiles 1 to 1000 on both axes, on every server (owner's screenshots, issue 928, 2026-11-30). */
export const GRID = { first: 1, last: 1000 } as const;

/**
 * A sanctuary's footprint: 3 × 3 tiles centred on its coordinate (owner, issue 928, 2026-11-30). The turrets
 * are drawn the same size, which makes the castle with its turrets 21 × 21 tiles, as the 2026-11-29 estimate.
 */
export const PLACE_TILES = 3;

/**
 * The distance, in tiles, within which a city counts as fighting in the mud: the larger of |dx| and |dy|
 * to the nearest castle-zone point. 30 comes from the 2026-11-28 spike (event 354) and awaits confirmation
 * from the 2026-12-12 KvK's data.
 */
export const MUD_TILES = 30;

/**
 * How long a KvK event runs from its war time: 12:00 to 16:00 ST (game fact, owner, 2026-11-29). The fight
 * is usually decided in 30 minutes to an hour, but the event clock runs on to 16:00; once one server takes
 * the castle, the others' members slowly leave the mud. Not the End read's time, which can be later.
 */
export const KVK_EVENT_MIN = 240;
