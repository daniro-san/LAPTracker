// The KvK map's castle zone: game geometry, the same on every map and server (owner, issue 1005, 2026-11-29).
// Not player data. "Fighting in the mud" (D163 amendment 2026-11-29, as amended 2026-11-30e) counts a member
// whose city stands inside MUD, the Royal City's square, at a reading.

/** The castle's point on the game's 1–1000 grid, the same on every server (owner, 2026-11-30): the only
 * castle point; officers can no longer type another (issue 928). */
export const CASTLE = { x: 500, y: 500 } as const;

/** The castle and its four turrets, on the game's 1–1000 grid. Confirmed in the game (owner, 2026-11-30): each
 * turret covers 3 × 3 tiles and sits in a corner of the castle's 21 × 21 square, tiles 490–510 on both axes,
 * as the game's no-placement zone shows. */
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
 * A sanctuary's footprint: 3 × 3 tiles centred on its coordinate (owner, issue 928, 2026-11-30). A turret is
 * the same size (confirmed in the game, owner, 2026-11-30), so the castle with its turrets is 21 × 21 tiles.
 */
export const PLACE_TILES = 3;

/**
 * The mud: the Royal City's square round the castle, the brown area the game draws, tiles 450–550 on both axes,
 * edges included. Measured by the owner in the game on 2026-11-30 (issue 1029, batch 2): a sanctuary's
 * relocation footprint centred at (449, 449), (551, 449), (551, 551) and (449, 551) sits at the square's four
 * outer corners, so its edges are at about 450 and 550, ±1 tile. It replaces the 30-tile rule of 2026-11-29
 * (D163 amendment 2026-11-30e).
 */
export const MUD = { lo: 450, hi: 550 } as const;

/**
 * "Near" a turret or the castle's wall on the KvK debrief (issue 1005, 2026-12-01): a city within this many
 * tiles (the larger of its X and Y distances) of the turret's 3 × 3 footprint or of the castle's 21 × 21
 * square. Chosen by the review panel (war lead, game designer, adversarial): the turrets' footprints are 15
 * free tiles apart along each side, so with 5 a city is never near two turrets, and a band along the middle of
 * each side is left for the castle's wall. It says where a city stood, never what anyone attacked.
 */
export const NEAR_TILES = 5;

/**
 * How long a KvK event runs from its war time: 12:00 to 16:00 ST (game fact, owner, 2026-11-29). The fight
 * is usually decided in 30 minutes to an hour, but the event clock runs on to 16:00; once one server takes
 * the castle, the others' members slowly leave the mud. Not the End read's time, which can be later.
 */
export const KVK_EVENT_MIN = 240;
