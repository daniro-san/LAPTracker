// The game's cities on the KvK map: game geometry, the same on every map of server 325, and not player data.
// Source: the alliance's City List in the game (its Occupied and Occupiable tabs), from the owner's screenshots
// of 2026-11-30, issue 1029 (the comment "All 86 cities of server 325, with exact coordinates"). The per-level
// counts match the game wiki's: Lv1 38, Lv2 22, Lv3 12, Lv4 7, Lv5 4, Lv6 3. Holders are left out on purpose:
// they change and are never stored as a fact.

/** A city's footprint: 13 × 13 tiles centred on its coordinate (owner, issue 1029, 2026-11-30). */
export const CITY_TILES = 13;

/** The 86 cities: level and coordinate on the 1–1000 grid, in the City List's order. */
export const CITIES: readonly { level: number; x: number; y: number }[] = [
  { level: 6, x: 421, y: 485 },
  { level: 6, x: 559, y: 404 },
  { level: 6, x: 578, y: 570 },
  { level: 5, x: 383, y: 343 },
  { level: 5, x: 653, y: 670 },
  { level: 5, x: 687, y: 453 },
  { level: 5, x: 381, y: 603 },
  { level: 4, x: 487, y: 296 },
  { level: 4, x: 704, y: 370 },
  { level: 4, x: 716, y: 566 },
  { level: 4, x: 503, y: 682 },
  { level: 4, x: 580, y: 290 },
  { level: 4, x: 306, y: 415 },
  { level: 4, x: 293, y: 503 },
  { level: 3, x: 311, y: 244 },
  { level: 3, x: 402, y: 235 },
  { level: 3, x: 602, y: 756 },
  { level: 3, x: 731, y: 302 },
  { level: 3, x: 206, y: 411 },
  { level: 3, x: 846, y: 468 },
  { level: 3, x: 833, y: 549 },
  { level: 3, x: 219, y: 583 },
  { level: 3, x: 523, y: 204 },
  { level: 3, x: 295, y: 658 },
  { level: 3, x: 391, y: 691 },
  { level: 3, x: 758, y: 663 },
  { level: 2, x: 777, y: 887 },
  { level: 2, x: 863, y: 844 },
  { level: 2, x: 388, y: 928 },
  { level: 2, x: 829, y: 382 },
  { level: 2, x: 154, y: 659 },
  { level: 2, x: 871, y: 635 },
  { level: 2, x: 731, y: 777 },
  { level: 2, x: 409, y: 780 },
  { level: 2, x: 855, y: 296 },
  { level: 2, x: 745, y: 221 },
  { level: 2, x: 639, y: 221 },
  { level: 2, x: 140, y: 479 },
  { level: 2, x: 239, y: 306 },
  { level: 2, x: 370, y: 129 },
  { level: 2, x: 728, y: 134 },
  { level: 2, x: 831, y: 102 },
  { level: 2, x: 128, y: 106 },
  { level: 2, x: 109, y: 297 },
  { level: 2, x: 238, y: 190 },
  { level: 2, x: 196, y: 838 },
  { level: 2, x: 498, y: 817 },
  { level: 2, x: 598, y: 877 },
  { level: 1, x: 948, y: 783 },
  { level: 1, x: 955, y: 919 },
  { level: 1, x: 896, y: 962 },
  { level: 1, x: 752, y: 964 },
  { level: 1, x: 655, y: 938 },
  { level: 1, x: 256, y: 738 },
  { level: 1, x: 115, y: 745 },
  { level: 1, x: 65, y: 820 },
  { level: 1, x: 304, y: 833 },
  { level: 1, x: 104, y: 576 },
  { level: 1, x: 35, y: 643 },
  { level: 1, x: 963, y: 657 },
  { level: 1, x: 851, y: 718 },
  { level: 1, x: 501, y: 946 },
  { level: 1, x: 265, y: 947 },
  { level: 1, x: 135, y: 941 },
  { level: 1, x: 39, y: 935 },
  { level: 1, x: 931, y: 166 },
  { level: 1, x: 955, y: 271 },
  { level: 1, x: 845, y: 208 },
  { level: 1, x: 120, y: 370 },
  { level: 1, x: 33, y: 369 },
  { level: 1, x: 954, y: 64 },
  { level: 1, x: 849, y: 31 },
  { level: 1, x: 345, y: 40 },
  { level: 1, x: 212, y: 25 },
  { level: 1, x: 67, y: 39 },
  { level: 1, x: 247, y: 88 },
  { level: 1, x: 39, y: 192 },
  { level: 1, x: 132, y: 202 },
  { level: 1, x: 477, y: 136 },
  { level: 1, x: 599, y: 109 },
  { level: 1, x: 714, y: 34 },
  { level: 1, x: 583, y: 39 },
  { level: 1, x: 458, y: 36 },
  { level: 1, x: 41, y: 485 },
  { level: 1, x: 944, y: 399 },
  { level: 1, x: 951, y: 528 },
];

/** The most cities one alliance may hold: 6 on server 325, once the highest city level (Lv6) is unlocked
 * (owner, issue 1029, 2026-11-30). The war room's city split flags a plan over it, never blocks it (D187). */
export const CITY_LIMIT = 6;

/** The game's rule for an alliance's first city: its level (issue 1029, the game wiki's city rules). */
export const FIRST_CITY_LEVEL = 1;

const SKY = { x: 421, y: 485 };
const NIGHTFALL = { x: 559, y: 404 };
const LIONHEART = { x: 578, y: 570 };
const CHAOS = { x: 383, y: 343 };

/**
 * The cities whose whole region the owner traced in the game (issue 1029, region border batches 2–4,
 * 2026-11-30, ±2 tiles): Sky Fortress, Nightfall Fortress, Lionheart Fortress and the Temple of Chaos. Whether
 * two cities' regions share a border is known only when both are here; nothing is said about any other city.
 */
export const MEASURED_REGIONS: readonly { x: number; y: number }[] = [
  SKY,
  NIGHTFALL,
  LIONHEART,
  CHAOS,
];

/**
 * The measured regions that share a border, read from the traced corners: Sky and Nightfall (x ≈ 523.5),
 * Sky and Chaos (y ≈ 384.5 and x ≈ 402.5), Sky and Lionheart (x ≈ 473.5, y 554–580), and Nightfall and
 * Lionheart (x ≈ 592.5). Chaos borders neither Nightfall (23 tiles apart) nor Lionheart.
 */
export const MEASURED_BORDERS: readonly (readonly [
  { x: number; y: number },
  { x: number; y: number },
])[] = [
  [SKY, NIGHTFALL],
  [SKY, CHAOS],
  [SKY, LIONHEART],
  [NIGHTFALL, LIONHEART],
];
