// The sizes of the KvK map's drawing (KvkMapArt.tsx), in plot units (the plot is 100 wide and high). Every
// mark keeps its size at every zoom. The layout (kvk-map-view.ts) reads only these numbers: a new drawing
// that changes a size changes it here, and labels and their rules follow.

/** Glyph sizes: a house, the ring of a shield or a group, the castle. */
export const HOUSE = 5.6;
export const RING = 11.2;
export const CASTLE = 24;

/** How far a mark goes from its point. */
export interface Extent {
  /** To the edge of what reads as the mark: a label must be nearer this than any other mark. */
  body: number;
  /** To the end of everything drawn with it: all of it must be inside the plot for a label. */
  reach: number;
}

export const EXTENT = {
  /** `reach` holds the kills mark at the house's corner. */
  house: { body: HOUSE / 2, reach: 4.8 },
  shield: { body: RING / 2, reach: 5.8 },
  group: { body: RING / 2, reach: 6 },
  cluster: { body: 3.2, reach: 3.5 },
} satisfies Record<string, Extent>;

/** The selection rings' radii round any mark, and the radius they end at. */
export const SELECTED = { rings: [RING / 2 + 1, RING / 2 + 2.2], reach: 8.2 } as const;

/**
 * The engraved true-scale map's sizes (issue 928, map A2, the approved prototype of 2026-11-29), in the
 * square plot's units at 360 px (kvk-map-true-scale.ts's PX turns them into pixels). Only the castle, its
 * turrets and a base's ground grow with the zoom; every mark here keeps its size.
 */
export const ENGRAVED = {
  /** A building's height; it stands FOOT above its point, with its kills plate below. */
  house: 9.6,
  foot: 3,
  /** Zoomed out, the castle is a symbol this wide, and a turret one this wide; zoomed in, each covers its
   * footprint, growing from its symbol round the same point. */
  castleSymbol: 13,
  turretSymbol: 4,
  /** A turret's 3 × 3 tiles span this share of its picture's width (the castle's scale), and its point, the
   * middle of its shaft, is here in its picture. */
  turretFoot: 0.3254,
  turretPoint: { x: 0.5, y: 0.6478 },
  /** The castle's drawing spans this share of its picture's width: it is drawn across its 21 × 21 tiles. */
  castleSpan: 0.911,
  /** Its point in its picture, as shares of the picture's side. */
  castlePoint: { x: 0.5, y: 0.5167 },
  /** A group's rings' radius. */
  ring: 4.35,
  extent: {
    /** `reach` holds the belfry's corner; the kills plate under the building is nearer. */
    house: { body: 5.6, reach: 7.6 },
    shield: { body: 6.2, reach: 7.7 },
    group: { body: 5.2, reach: 5.6 },
    cluster: { body: 2.4, reach: 2.7 },
  } satisfies Record<string, Extent>,
  /** The selection's ring: its middle, its width and where it ends. */
  selected: { ring: 7.9, width: 0.95, reach: 8.4 },
} as const;
