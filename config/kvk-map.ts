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

/**
 * The distance, in tiles, within which a city counts as fighting in the mud: the larger of |dx| and |dy|
 * to the nearest castle-zone point. 30 comes from the 2026-11-28 spike (event 354) and awaits confirmation
 * from the 2026-12-12 KvK's data.
 */
export const MUD_TILES = 30;

/**
 * How long a KvK's war lasts from its war time (12:00 to 14:00 ST). Not the End read's time: an End can be
 * scheduled later (event 354's ran at 16:15 ST), and on 2026-11-28 the history rows showed members in the
 * castle zone until 13:45 ST, one at 14:00 and none after (issue 1005). Awaits the owner's confirmation.
 */
export const KVK_WAR_MIN = 120;
